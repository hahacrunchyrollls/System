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
    message: "Your role is not authorized to manage equipment maintenance.",
  };
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export async function createMaintenanceAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: "Please sign in again." };
  if (!canEdit(user.role, "maintenance")) return denied();

  const equipmentId = readId(formData, "equipmentId", "Equipment");
  const dueDate = readText(formData, "dueDate", "Due date");
  const remarks = readText(formData, "remarks", "Remarks", {
    required: false,
    max: 300,
  });

  const errors: Record<string, string> = {};
  if (equipmentId.error) errors.equipmentId = equipmentId.error;
  if (!DATE_RE.test(dueDate.value)) errors.dueDate = "Select a valid due date.";
  if (remarks.error) errors.remarks = remarks.error;
  if (Object.keys(errors).length > 0) {
    return { ok: false, message: "Please correct the highlighted fields.", errors };
  }

  const db = getDb();
  const equipment = db
    .prepare("SELECT equipment_code FROM equipment WHERE equipment_id = ?")
    .get(equipmentId.value) as { equipment_code: string } | undefined;
  if (!equipment) {
    return {
      ok: false,
      message: "Select a valid equipment unit.",
      errors: { equipmentId: "Invalid equipment." },
    };
  }

  db.transaction(() => {
    db.prepare(
      "INSERT INTO maintenance (equipment_id, due_date, status, remarks) VALUES (?, ?, 'scheduled', ?)",
    ).run(equipmentId.value, dueDate.value, remarks.value);
    db.prepare(
      "UPDATE equipment SET availability_status = 'under_maintenance' WHERE equipment_id = ? AND availability_status = 'available'",
    ).run(equipmentId.value);
  })();

  revalidatePath("/maintenance");
  revalidatePath("/rental");
  revalidatePath("/dashboard");
  return {
    ok: true,
    message: `Maintenance scheduled for ${equipment.equipment_code}. The unit is now marked under maintenance and cannot be rented.`,
  };
}

export async function completeMaintenanceAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: "Please sign in again." };
  if (!canEdit(user.role, "maintenance")) return denied();

  const maintenanceId = readId(formData, "maintenanceId", "Maintenance record");
  if (maintenanceId.error) return { ok: false, message: maintenanceId.error };

  const db = getDb();
  const record = db
    .prepare(
      `SELECT m.maintenance_id, m.equipment_id, m.status, e.equipment_code
       FROM maintenance m
       JOIN equipment e ON e.equipment_id = m.equipment_id
       WHERE m.maintenance_id = ?`,
    )
    .get(maintenanceId.value) as
    | {
        maintenance_id: number;
        equipment_id: number;
        status: string;
        equipment_code: string;
      }
    | undefined;
  if (!record) return { ok: false, message: "That maintenance record no longer exists." };
  if (record.status === "completed") {
    return { ok: false, message: "That maintenance activity is already completed." };
  }

  const remaining = db
    .prepare(
      "SELECT COUNT(*) AS count FROM maintenance WHERE equipment_id = ? AND status != 'completed' AND maintenance_id != ?",
    )
    .get(record.equipment_id, record.maintenance_id) as { count: number };

  db.transaction(() => {
    db.prepare(
      "UPDATE maintenance SET status = 'completed', work_date = date('now','localtime') WHERE maintenance_id = ?",
    ).run(record.maintenance_id);

    if (remaining.count === 0) {
      db.prepare(
        `UPDATE equipment
         SET availability_status = CASE
               WHEN availability_status = 'under_maintenance' THEN 'awaiting_inspection'
               ELSE availability_status
             END,
             condition_status = 'inspection_pending'
         WHERE equipment_id = ?`,
      ).run(record.equipment_id);
    }
  })();

  revalidatePath("/maintenance");
  revalidatePath("/rental");
  revalidatePath("/dashboard");
  return {
    ok: true,
    message: `Maintenance for ${record.equipment_code} was completed. The unit now awaits condition inspection before it can be cleared for rental.`,
  };
}

export async function clearEquipmentAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: "Please sign in again." };
  if (!canEdit(user.role, "maintenance")) return denied();

  const equipmentId = readId(formData, "equipmentId", "Equipment");
  if (equipmentId.error) return { ok: false, message: equipmentId.error };

  const db = getDb();
  const equipment = db
    .prepare(
      "SELECT equipment_id, equipment_code, availability_status FROM equipment WHERE equipment_id = ?",
    )
    .get(equipmentId.value) as
    | { equipment_id: number; equipment_code: string; availability_status: string }
    | undefined;
  if (!equipment) {
    return { ok: false, message: "That equipment unit no longer exists." };
  }

  const open = db
    .prepare(
      "SELECT COUNT(*) AS count FROM maintenance WHERE equipment_id = ? AND status != 'completed'",
    )
    .get(equipmentId.value) as { count: number };
  if (open.count > 0) {
    return {
      ok: false,
      message: `${equipment.equipment_code} still has open maintenance activities and cannot be cleared for rental.`,
    };
  }

  db.prepare(
    "UPDATE equipment SET availability_status = 'available', condition_status = 'good' WHERE equipment_id = ?",
  ).run(equipmentId.value);

  revalidatePath("/maintenance");
  revalidatePath("/rental");
  revalidatePath("/dashboard");
  return {
    ok: true,
    message: `${equipment.equipment_code} was inspected and cleared for rental.`,
  };
}
