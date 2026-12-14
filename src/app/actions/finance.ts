"use server";

import { revalidatePath } from "next/cache";
import { getSessionUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { canEdit } from "@/lib/roles";
import type { FormState } from "@/lib/types";
import { readId, readNumber, readText } from "@/lib/validation";

function denied(): FormState {
  return {
    ok: false,
    message: "Your role is not authorized to record finance entries.",
  };
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TYPES = ["income", "expense"];

function readEntry(formData: FormData) {
  const entryDate = String(formData.get("entryDate") ?? "").trim();
  const entryType = String(formData.get("entryType") ?? "");
  const category = readText(formData, "category", "Category", {
    required: false,
    max: 60,
  });
  const description = readText(formData, "description", "Description", {
    max: 200,
  });
  const amount = readNumber(formData, "amount", "Amount", { min: 0.01 });

  const errors: Record<string, string> = {};
  if (!DATE_RE.test(entryDate)) errors.entryDate = "Select a valid date.";
  if (!TYPES.includes(entryType)) errors.entryType = "Select income or expense.";
  if (category.error) errors.category = category.error;
  if (description.error) errors.description = description.error;
  if (amount.error) errors.amount = amount.error;

  return {
    data: {
      entryDate,
      entryType,
      category: category.value,
      description: description.value,
      amount: amount.value,
    },
    errors,
  };
}

export async function createFinanceEntryAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: "Please sign in again." };
  if (!canEdit(user.role, "finance")) return denied();

  const { data, errors } = readEntry(formData);
  if (Object.keys(errors).length > 0) {
    return { ok: false, message: "Please correct the highlighted fields.", errors };
  }

  const db = getDb();
  await db`
    insert into finance_entries
      (entry_date, entry_type, category, description, amount, status, created_by)
    values (${data.entryDate}, ${data.entryType}, ${data.category}, ${data.description},
            ${data.amount}, 'posted', ${user.user_id})
  `;

  revalidatePath("/finance");
  return {
    ok: true,
    message: `${data.entryType === "income" ? "Income" : "Expense"} entry was recorded.`,
  };
}

export async function updateFinanceEntryAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: "Please sign in again." };
  if (!canEdit(user.role, "finance")) return denied();

  const entryId = readId(formData, "entryId", "Entry");
  if (entryId.error) return { ok: false, message: entryId.error };

  const { data, errors } = readEntry(formData);
  if (Object.keys(errors).length > 0) {
    return { ok: false, message: "Please correct the highlighted fields.", errors };
  }

  const db = getDb();
  const [entry] = await db<[{ entry_id: number; status: string }?]>`
    select entry_id, status from finance_entries where entry_id = ${entryId.value}
  `;
  if (!entry) return { ok: false, message: "That entry no longer exists." };
  if (entry.status === "void") {
    return { ok: false, message: "A void entry cannot be edited." };
  }

  await db`
    update finance_entries
    set entry_date = ${data.entryDate}, entry_type = ${data.entryType},
        category = ${data.category}, description = ${data.description},
        amount = ${data.amount}, updated_at = now()
    where entry_id = ${entryId.value}
  `;

  revalidatePath("/finance");
  return { ok: true, message: "Entry was updated." };
}

export async function setFinanceEntryStatusAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: "Please sign in again." };
  if (!canEdit(user.role, "finance")) return denied();

  const entryId = readId(formData, "entryId", "Entry");
  const status = String(formData.get("status") ?? "");
  if (entryId.error) return { ok: false, message: entryId.error };
  if (!["posted", "void"].includes(status)) {
    return { ok: false, message: "Select a valid entry status." };
  }

  const db = getDb();
  const [entry] = await db<[{ entry_id: number }?]>`
    select entry_id from finance_entries where entry_id = ${entryId.value}
  `;
  if (!entry) return { ok: false, message: "That entry no longer exists." };

  await db`
    update finance_entries set status = ${status}, updated_at = now()
    where entry_id = ${entryId.value}
  `;

  revalidatePath("/finance");
  return {
    ok: true,
    message: status === "void" ? "Entry was voided." : "Entry was restored.",
  };
}
