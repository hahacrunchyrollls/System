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
    errors.operatorId = "Select a valid workshop operator or leave the field blank.";
  }
  if (Object.keys(errors).length > 0) {
    return { ok: false, message: "Please correct the highlighted fields.", errors };
  }

  const db = getDb();
  const [customer] = await db<[{ customer_id: number }?]>`
    select customer_id from customers where customer_id = ${customerId.value}
  `;
  if (!customer) {
    return { ok: false, message: "Select a valid customer.", errors: { customerId: "Invalid customer." } };
  }

  const [equipment] = await db<
    [{ equipment_id: number; equipment_code: string; availability_status: string }?]
  >`
    select equipment_id, equipment_code, availability_status
    from equipment where equipment_id = ${equipmentId.value}
  `;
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

  const [overlap] = await db<[{ reservation_code: string }?]>`
    select reservation_code from reservations
    where equipment_id = ${equipmentId.value}
      and status in ('confirmed', 'rented')
      and start_date <= ${endDate.value} and end_date >= ${startDate.value}
    limit 1
  `;
  if (overlap) {
    return {
      ok: false,
      message: `The equipment is already reserved for an overlapping period (${overlap.reservation_code}).`,
      errors: { startDate: "Select a period that does not overlap." },
    };
  }

  if (operatorId !== null) {
    const [operator] = await db<
      [
        {
          employee_id: number;
          name: string;
          qualification: string;
          availability_status: string;
        }?,
      ]
    >`
      select employee_id, name, qualification, availability_status
      from employees where employee_id = ${operatorId}
    `;
    if (!operator) {
      return { ok: false, message: "Select a valid workshop operator.", errors: { operatorId: "Invalid workshop operator." } };
    }
    if (operator.availability_status !== "available") {
      return {
        ok: false,
        message: `${operator.name} is not available for assignment (status: ${operator.availability_status.replaceAll("_", " ")}).`,
        errors: { operatorId: "The selected workshop operator is not available." },
      };
    }
    // A reservation needs someone certified to run production equipment.
    if (!/machinist|operator|finishing|specialist|upholster/i.test(operator.qualification)) {
      return {
        ok: false,
        message: `${operator.name} does not hold a workshop qualification.`,
        errors: { operatorId: "Select a qualified workshop operator." },
      };
    }
  }

  const [{ next }] = await db<[{ next: number }]>`
    select coalesce(max(reservation_id), 0) + 1 as next from reservations
  `;
  const reservationCode = `RES-${4000 + next}`;

  await db.begin(async (tx) => {
    await tx`
      insert into reservations
        (reservation_code, customer_id, equipment_id, operator_id, start_date, end_date, status, created_by)
      values (${reservationCode}, ${customerId.value}, ${equipmentId.value}, ${operatorId},
              ${startDate.value}, ${endDate.value}, 'confirmed', ${user.user_id})
    `;
    await tx`
      update equipment set availability_status = 'reserved'
      where equipment_id = ${equipmentId.value}
    `;
  });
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
  const [reservation] = await db<
    [
      {
        reservation_id: number;
        reservation_code: string;
        equipment_id: number;
        status: string;
      }?,
    ]
  >`
    select reservation_id, reservation_code, equipment_id, status
    from reservations where reservation_id = ${reservationId.value}
  `;
  if (!reservation) {
    return { ok: false, message: "That reservation no longer exists." };
  }
  if (reservation.status === "returned") {
    return { ok: false, message: "That reservation was already marked as returned." };
  }

  await db.begin(async (tx) => {
    await tx`
      update reservations set status = 'returned'
      where reservation_id = ${reservationId.value}
    `;
    await tx`
      update equipment set availability_status = 'available'
      where equipment_id = ${reservation.equipment_id}
    `;
  });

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
  const [reservation] = await db<
    [
      {
        reservation_id: number;
        reservation_code: string;
        equipment_id: number;
        status: string;
      }?,
    ]
  >`
    select reservation_id, reservation_code, equipment_id, status
    from reservations where reservation_id = ${reservationId.value}
  `;
  if (!reservation) {
    return { ok: false, message: "That reservation no longer exists." };
  }
  if (reservation.status === "returned") {
    return { ok: false, message: "Returned reservations cannot be rescheduled." };
  }

  await db.begin(async (tx) => {
    await tx`
      update reservations set status = 'rescheduled'
      where reservation_id = ${reservationId.value}
    `;
    await tx`
      update equipment set availability_status = 'available'
      where equipment_id = ${reservation.equipment_id}
        and availability_status = 'reserved'
    `;
  });

  revalidatePath("/rental");
  revalidatePath("/maintenance");
  revalidatePath("/dashboard");
  return {
    ok: true,
    message: `${reservation.reservation_code} was rescheduled and the equipment was released back to availability.`,
  };
}
