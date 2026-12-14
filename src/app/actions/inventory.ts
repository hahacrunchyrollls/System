"use server";

import { revalidatePath } from "next/cache";
import { getSessionUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { canEdit } from "@/lib/roles";
import type { FormState } from "@/lib/types";
import {
  collapseErrors,
  hasErrors,
  readId,
  readNumber,
  readText,
} from "@/lib/validation";

function denied(): FormState {
  return {
    ok: false,
    message: "Your role is not authorized to manage inventory records.",
  };
}

type ParsedMaterial = {
  itemCode: string;
  description: string;
  category: string;
  unit: string;
  quantity: number;
  reorderLevel: number;
  locationId: number;
};

function parseMaterial(formData: FormData): {
  data?: ParsedMaterial;
  errors: Record<string, string>;
  message: string;
} {
  const itemCode = readText(formData, "itemCode", "Item code", { max: 40 });
  const description = readText(formData, "description", "Item description", {
    max: 120,
  });
  const category = readText(formData, "category", "Category", {
    required: false,
    max: 60,
  });
  const unit = readText(formData, "unit", "Unit of measure", { max: 30 });
  const quantity = readNumber(formData, "quantity", "Quantity", { min: 0 });
  const reorderLevel = readNumber(formData, "reorderLevel", "Reorder level", {
    min: 0,
  });
  const locationId = readId(formData, "locationId", "Storage location");

  const errors = collapseErrors({
    itemCode: itemCode.error,
    description: description.error,
    category: category.error,
    unit: unit.error,
    quantity: quantity.error,
    reorderLevel: reorderLevel.error,
    locationId: locationId.error,
  });

  if (hasErrors(errors)) {
    return { errors, message: "Please correct the highlighted fields." };
  }

  return {
    errors,
    message: "",
    data: {
      itemCode: itemCode.value,
      description: description.value,
      category: category.value,
      unit: unit.value,
      quantity: quantity.value,
      reorderLevel: reorderLevel.value,
      locationId: locationId.value,
    },
  };
}

export async function createMaterialAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: "Please sign in again." };
  if (!canEdit(user.role, "inventory")) return denied();

  const parsed = parseMaterial(formData);
  if (!parsed.data) {
    return { ok: false, message: parsed.message, errors: parsed.errors };
  }
  const data = parsed.data;

  const db = getDb();
  const [duplicate] = await db<[{ material_id: number }?]>`
    select material_id from materials where lower(item_code) = lower(${data.itemCode})
  `;
  if (duplicate) {
    return {
      ok: false,
      message: "An inventory record with that item code already exists.",
      errors: { itemCode: "Item code must be unique." },
    };
  }

  const [location] = await db<[{ location_id: number }?]>`
    select location_id from locations where location_id = ${data.locationId}
  `;
  if (!location) {
    return {
      ok: false,
      message: "Please call again.",
      errors: { locationId: "Select a valid storage location." },
    };
  }

  await db`
    insert into materials
      (item_code, description, category, unit, quantity, reorder_level, location_id, status)
    values (${data.itemCode}, ${data.description}, ${data.category}, ${data.unit},
            ${data.quantity}, ${data.reorderLevel}, ${data.locationId}, 'active')
  `;

  revalidatePath("/inventory");
  revalidatePath("/dashboard");
  return { ok: true, message: `Material ${data.itemCode} was saved.` };
}

export async function updateMaterialAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: "Please sign in again." };
  if (!canEdit(user.role, "inventory")) return denied();

  const materialId = readId(formData, "materialId", "Material");
  if (materialId.error) {
    return { ok: false, message: materialId.error };
  }

  const parsed = parseMaterial(formData);
  if (!parsed.data) {
    return { ok: false, message: parsed.message, errors: parsed.errors };
  }
  const data = parsed.data;

  const statusRaw = String(formData.get("status") ?? "active");
  const status = statusRaw === "inactive" ? "inactive" : "active";

  const db = getDb();
  const [existing] = await db<[{ material_id: number }?]>`
    select material_id from materials where material_id = ${materialId.value}
  `;
  if (!existing) {
    return { ok: false, message: "That inventory record no longer exists." };
  }

  const [duplicate] = await db<[{ material_id: number }?]>`
    select material_id from materials
    where lower(item_code) = lower(${data.itemCode}) and material_id <> ${materialId.value}
  `;
  if (duplicate) {
    return {
      ok: false,
      message: "Another inventory record already uses that item code.",
      errors: { itemCode: "Item code must be unique." },
    };
  }

  await db`
    update materials
    set item_code = ${data.itemCode}, description = ${data.description},
        category = ${data.category}, unit = ${data.unit},
        quantity = ${data.quantity}, reorder_level = ${data.reorderLevel},
        location_id = ${data.locationId}, status = ${status},
        updated_at = now()
    where material_id = ${materialId.value}
  `;

  revalidatePath("/inventory");
  revalidatePath("/dashboard");
  return { ok: true, message: `Material ${data.itemCode} was updated.` };
}

export async function deleteMaterialAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: "Please sign in again." };
  if (!canEdit(user.role, "inventory")) return denied();

  const materialId = readId(formData, "materialId", "Material");
  if (materialId.error) return { ok: false, message: materialId.error };

  const db = getDb();
  const [material] = await db<
    [{ material_id: number; item_code: string; status: string }?]
  >`
    select material_id, item_code, status from materials
    where material_id = ${materialId.value}
  `;
  if (!material) {
    return { ok: false, message: "That inventory record no longer exists." };
  }

  const [{ count: referencedCount }] = await db<[{ count: number }]>`
    select count(*)::int as count from order_items
    where material_id = ${materialId.value}
  `;

  if (referencedCount > 0) {
    await db`
      update materials set status = 'inactive', updated_at = now()
      where material_id = ${materialId.value}
    `;
    revalidatePath("/inventory");
    return {
      ok: true,
      message: `${material.item_code} is referenced by existing orders and was deactivated instead of deleted.`,
    };
  }

  await db`delete from materials where material_id = ${materialId.value}`;
  revalidatePath("/inventory");
  revalidatePath("/dashboard");
  return { ok: true, message: `${material.item_code} was deleted.` };
}
