"use server";

import { revalidatePath } from "next/cache";
import { getSessionUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { canEdit } from "@/lib/roles";
import type { FormState } from "@/lib/types";
import { readId, readText } from "@/lib/validation";

function denied(): FormState {
  return {
    ok: false,
    message: "Your role is not authorized to manage rental reservations.",
  };
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export async function createReservationAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: "Please sign in again." };
  if (!canEdit(user.role, "rental")) return denied();

  const customerId = readId(formData, "customerId", "Customer");
  const equipmentId = readId(formData, "equipmentId", "Equipment");
  const startDate = readText(formData, "startDate", "Rental start date");
  const endDate = readText(formData, "endDate", "Rental end date");
  const operatorRaw = String(formData.get("operatorId") ?? "").trim();
  const operatorId = operatorRaw === "" ? null : Number(operatorRaw);

  const errors: Record<string, string> = {};
  if (customerId.error) errors.customerId = customerId.error;
  if (equipmentId.error) errors.equipmentId = equipmentId.error;
  if (!DATE_RE.test(startDate.value)) errors.startDate = "Select a valid start date.";
  if (!DATE_RE.test(endDate.value)) errors.endDate = "Select a valid end date.";
  if (!errors.startDate && !errors.endDate && startDate.value > endDate.value) {
    errors.endDate = "The end date cannot be earlier than the start date.";
  }
  if (operatorId !== null && (!Number.isInteger(operatorId) || operatorId < 1)) {
    errors.operatorId = "Select a valid operator or leave the field blank.";
  }
  if (Object.keys(errors).length > 0) {
    return { ok: false, message: "Please correct the highlighted fields.", errors };
  }

  const db = getDb();
  const customer = db
    .prepare("SELECT customer_id FROM customers WHERE customer_id = ?")
    .get(customerId.value);
  if (!customer) {
    return { ok: false, message: "Select a valid customer.", errors: { customerId: "Invalid customer." } };
  }

  const equipment = db
    .prepare(
      "SELECT equipment_id, equipment_code, availability_status FROM equipment WHERE equipment_id = ?",
    )
    .get(equipmentId.value) as
    | { equipment_id: number; equipment_code: string; availability_status: string }
    | undefined;
  if (!equipment) {
    return { ok: false, message: "Select a valid equipment unit.", errors: { equipmentId: "Invalid equipment." } };
  }
  if (
    ["under_maintenance", "awaiting_inspection", "unavailable"].includes(
      equipment.availability_status,
    )
  ) {
    return {
      ok: false,
      message: `${equipment.equipment_code} is not available for rental (status: ${equipment.availability_status.replaceAll("_", " ")}). Equipment under maintenance or awaiting inspection cannot be released.`,
      errors: {
        equipmentId:
          "Maintenance and inspection-pending equipment cannot be reserved.",
      },
    };
  }

  const overlap = db
    .prepare(
      `SELECT reservation_code FROM reservations
       WHERE equipment_id = ?
         AND status IN ('confirmed','rented')
         AND start_date <= ? AND end_date >= ?
       LIMIT 1`,
    )
    .get(equipmentId.value, endDate.value, startDate.value) as
    | { reservation_code: string }
    | undefined;
  if (overlap) {
    return {
      ok: false,
      message: `The equipment is already reserved for an overlapping period (${overlap.reservation_code}).`,
      errors: { startDate: "Select a period that does not overlap." },
    };
  }

  if (operatorId !== null) {
    const operator = db
      .prepare(
        "SELECT employee_id, name, qualification, availability_status FROM employees WHERE employee_id = ?",
      )
      .get(operatorId) as
      | {
          employee_id: number;
          name: string;
          qualification: string;
          availability_status: string;
        }
      | undefined;
    if (!operator) {
      return { ok: false, message: "Select a valid operator.", errors: { operatorId: "Invalid operator." } };
    }
    if (operator.availability_status !== "available") {
      return {
        ok: false,
        message: `${operator.name} is not available for assignment (status: ${operator.availability_status.replaceAll("_", " ")}).`,
        errors: { operatorId: "The selected operator is not available." },
      };
    }
    if (!/operator/i.test(operator.qualification)) {
      return {
        ok: false,
        message: `${operator.name} does not hold an operator qualification.`,
        errors: { operatorId: "Select a qualified operator." },
      };
    }
  }

  const nextId = (
    db.prepare("SELECT COALESCE(MAX(reservation_id), 0) + 1 AS next FROM reservations").get() as {
      next: number;
    }
  ).next;
  const reservationCode = `RES-${4000 + nextId}`;

  const save = db.transaction(() => {
    db.prepare(
      `INSERT INTO reservations
         (reservation_code, customer_id, equipment_id, operator_id, start_date, end_date, status, created_by)
       VALUES (?, ?, ?, ?, ?, ?, 'confirmed', ?)`,
    ).run(
      reservationCode,
      customerId.value,
      equipmentId.value,
      operatorId,
      startDate.value,
      endDate.value,
      user.user_id,
    );
    db.prepare(
      "UPDATE equipment SET availability_status = 'reserved' WHERE equipment_id = ?",
    ).run(equipmentId.value);
  });

  save();
  revalidatePath("/rental");
  revalidatePath("/maintenance");
  revalidatePath("/dashboard");
  return {
    ok: true,
    message: `Reservation ${reservationCode} confirmed for ${equipment.equipment_code}.`,
  };
}

export async function markReturnedAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: "Please sign in again." };
  if (!canEdit(user.role, "rental")) return denied();

  const reservationId = readId(formData, "reservationId", "Reservation");
  if (reservationId.error) return { ok: false, message: reservationId.error };

  const db = getDb();
  const reservation = db
    .prepare(
      `SELECT reservation_id, reservation_code, equipment_id, status
       FROM reservations WHERE reservation_id = ?`,
    )
    .get(reservationId.value) as
    | {
        reservation_id: number;
        reservation_code: string;
        equipment_id: number;
        status: string;
      }
    | undefined;
  if (!reservation) {
    return { ok: false, message: "That reservation no longer exists." };
  }
  if (reservation.status === "returned") {
    return { ok: false, message: "That reservation was already marked as returned." };
  }

  db.transaction(() => {
    db.prepare(
      "UPDATE reservations SET status = 'returned' WHERE reservation_id = ?",
    ).run(reservationId.value);
    db.prepare(
      "UPDATE equipment SET availability_status = 'available' WHERE equipment_id = ?",
    ).run(reservation.equipment_id);
  })();

  revalidatePath("/rental");
  revalidatePath("/maintenance");
  revalidatePath("/dashboard");
  return {
    ok: true,
    message: `${reservation.reservation_code} marked as returned. The equipment is available again.`,
  };
}

export async function rescheduleReservationAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: "Please sign in again." };
  if (!canEdit(user.role, "rental")) return denied();

  const reservationId = readId(formData, "reservationId", "Reservation");
  if (reservationId.error) return { ok: false, message: reservationId.error };

  const db = getDb();
  const reservation = db
    .prepare(
      `SELECT reservation_id, reservation_code, equipment_id, status
       FROM reservations WHERE reservation_id = ?`,
    )
    .get(reservationId.value) as
    | {
        reservation_id: number;
        reservation_code: string;
        equipment_id: number;
        status: string;
      }
    | undefined;
  if (!reservation) {
    return { ok: false, message: "That reservation no longer exists." };
  }
  if (reservation.status === "returned") {
    return { ok: false, message: "Returned reservations cannot be rescheduled." };
  }

  db.transaction(() => {
    db.prepare(
      "UPDATE reservations SET status = 'rescheduled' WHERE reservation_id = ?",
    ).run(reservationId.value);
    db.prepare(
      "UPDATE equipment SET availability_status = 'available' WHERE equipment_id = ? AND availability_status = 'reserved'",
    ).run(reservation.equipment_id);
  })();

  revalidatePath("/rental");
  revalidatePath("/maintenance");
  revalidatePath("/dashboard");
  return {
    ok: true,
    message: `${reservation.reservation_code} was rescheduled and the equipment was released back to availability.`,
  };
}
