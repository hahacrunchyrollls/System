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
  const [equipment] = await db<[{ equipment_code: string }?]>`
    select equipment_code from equipment where equipment_id = ${equipmentId.value}
  `;
  if (!equipment) {
    return {
      ok: false,
      message: "Select a valid equipment unit.",
      errors: { equipmentId: "Invalid equipment." },
    };
  }

  await db.begin(async (tx) => {
    await tx`
      insert into maintenance (equipment_id, due_date, status, remarks)
      values (${equipmentId.value}, ${dueDate.value}, 'scheduled', ${remarks.value})
    `;
    await tx`
      update equipment set availability_status = 'under_maintenance'
      where equipment_id = ${equipmentId.value} and availability_status = 'available'
    `;
  });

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
  const [record] = await db<
    [
      {
        maintenance_id: number;
        equipment_id: number;
        status: string;
        equipment_code: string;
      }?,
    ]
  >`
    select m.maintenance_id, m.equipment_id, m.status, e.equipment_code
    from maintenance m
    join equipment e on e.equipment_id = m.equipment_id
    where m.maintenance_id = ${maintenanceId.value}
  `;
  if (!record) return { ok: false, message: "That maintenance record no longer exists." };
  if (record.status === "completed") {
    return { ok: false, message: "That maintenance activity is already completed." };
  }

  const [{ count: remaining }] = await db<[{ count: number }]>`
    select count(*)::int as count from maintenance
    where equipment_id = ${record.equipment_id}
      and status <> 'completed' and maintenance_id <> ${record.maintenance_id}
  `;

  await db.begin(async (tx) => {
    await tx`
      update maintenance set status = 'completed', work_date = current_date
      where maintenance_id = ${record.maintenance_id}
    `;

    if (remaining === 0) {
      await tx`
        update equipment
        set availability_status = case
              when availability_status = 'under_maintenance' then 'awaiting_inspection'
              else availability_status
            end,
            condition_status = 'inspection_pending'
        where equipment_id = ${record.equipment_id}
      `;
    }
  });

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
  const [equipment] = await db<
    [{ equipment_id: number; equipment_code: string; availability_status: string }?]
  >`
    select equipment_id, equipment_code, availability_status from equipment
    where equipment_id = ${equipmentId.value}
  `;
  if (!equipment) {
    return { ok: false, message: "That equipment unit no longer exists." };
  }

  const [{ count: open }] = await db<[{ count: number }]>`
    select count(*)::int as count from maintenance
    where equipment_id = ${equipmentId.value} and status <> 'completed'
  `;
  if (open > 0) {
    return {
      ok: false,
      message: `${equipment.equipment_code} still has open maintenance activities and cannot be cleared for rental.`,
    };
  }

  await db`
    update equipment set availability_status = 'available', condition_status = 'good'
    where equipment_id = ${equipmentId.value}
  `;

  revalidatePath("/maintenance");
  revalidatePath("/rental");
  revalidatePath("/dashboard");
  return {
    ok: true,
    message: `${equipment.equipment_code} was inspected and cleared for rental.`,
  };
}
