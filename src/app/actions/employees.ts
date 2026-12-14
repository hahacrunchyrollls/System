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
    message: "Your role is not authorized to manage employee records.",
  };
}

const AVAILABILITY = ["available", "on_leave"];

export async function createEmployeeAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: "Please sign in again." };
  if (!canEdit(user.role, "employees")) return denied();

  const employeeCode = readText(formData, "employeeCode", "Employee code", {
    max: 30,
  });
  const name = readText(formData, "name", "Employee name", { max: 120 });
  const qualification = readText(formData, "qualification", "Qualification", {
    max: 120,
  });
  const availability = String(formData.get("availabilityStatus") ?? "available");

  const errors: Record<string, string> = {};
  if (employeeCode.error) errors.employeeCode = employeeCode.error;
  if (name.error) errors.name = name.error;
  if (qualification.error) errors.qualification = qualification.error;
  if (!AVAILABILITY.includes(availability)) {
    errors.availabilityStatus = "Select a valid availability status.";
  }
  if (Object.keys(errors).length > 0) {
    return { ok: false, message: "Please correct the highlighted fields.", errors };
  }

  const db = getDb();
  const [duplicate] = await db<[{ employee_id: number }?]>`
    select employee_id from employees where lower(employee_code) = lower(${employeeCode.value})
  `;
  if (duplicate) {
    return {
      ok: false,
      message: "An employee with that code already exists.",
      errors: { employeeCode: "Employee code must be unique." },
    };
  }

  await db`
    insert into employees (employee_code, name, qualification, availability_status)
    values (${employeeCode.value}, ${name.value}, ${qualification.value}, ${availability})
  `;

  revalidatePath("/employees");
  revalidatePath("/rental");
  return { ok: true, message: `Employee ${name.value} was added.` };
}

export async function updateEmployeeAvailabilityAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: "Please sign in again." };
  if (!canEdit(user.role, "employees")) return denied();

  const employeeId = readId(formData, "employeeId", "Employee");
  const availability = String(formData.get("availabilityStatus") ?? "");
  if (employeeId.error) return { ok: false, message: employeeId.error };
  if (!AVAILABILITY.includes(availability)) {
    return { ok: false, message: "Select a valid availability status." };
  }

  const db = getDb();
  const [employee] = await db<[{ name: string }?]>`
    select name from employees where employee_id = ${employeeId.value}
  `;
  if (!employee) return { ok: false, message: "That employee record no longer exists." };

  await db`
    update employees set availability_status = ${availability}
    where employee_id = ${employeeId.value}
  `;

  revalidatePath("/employees");
  revalidatePath("/rental");
  return {
    ok: true,
    message: `${employee.name} is now ${availability.replaceAll("_", " ")}.`,
  };
}
