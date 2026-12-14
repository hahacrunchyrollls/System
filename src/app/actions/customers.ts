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
    message: "Your role is not authorized to manage customer profiles.",
  };
}

const TYPES = ["individual", "retailer", "corporate", "hotel", "developer", "government"];

function readCustomer(formData: FormData) {
  const name = readText(formData, "customerName", "Customer name", { max: 120 });
  const type = String(formData.get("customerType") ?? "individual");
  const contact = readText(formData, "contactDetails", "Contact details", {
    required: false,
    max: 120,
  });
  const email = readText(formData, "email", "E-mail", { required: false, max: 120 });
  const address = readText(formData, "address", "Address", {
    required: false,
    max: 200,
  });

  const errors: Record<string, string> = {};
  if (name.error) errors.customerName = name.error;
  if (!TYPES.includes(type)) errors.customerType = "Select a valid customer type.";
  if (contact.error) errors.contactDetails = contact.error;
  if (email.error) errors.email = email.error;
  if (email.value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value)) {
    errors.email = "Enter a valid e-mail address.";
  }
  if (address.error) errors.address = address.error;

  return {
    data: {
      name: name.value,
      type,
      contact: contact.value,
      email: email.value,
      address: address.value,
    },
    errors,
  };
}

export async function createCustomerAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: "Please sign in again." };
  if (!canEdit(user.role, "customers")) return denied();

  const { data, errors } = readCustomer(formData);
  if (Object.keys(errors).length > 0) {
    return { ok: false, message: "Please correct the highlighted fields.", errors };
  }

  const db = getDb();
  const [duplicate] = await db<[{ customer_id: number }?]>`
    select customer_id from customers
    where lower(customer_name) = lower(${data.name})
  `;
  if (duplicate) {
    return {
      ok: false,
      message: "A customer with that name already exists.",
      errors: { customerName: "Customer name must be unique." },
    };
  }

  await db`
    insert into customers
      (customer_name, customer_type, contact_details, email, address, status)
    values (${data.name}, ${data.type}, ${data.contact}, ${data.email}, ${data.address}, 'active')
  `;

  revalidatePath("/customers");
  revalidatePath("/orders");
  return { ok: true, message: `Customer ${data.name} was added.` };
}

export async function updateCustomerAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: "Please sign in again." };
  if (!canEdit(user.role, "customers")) return denied();

  const customerId = readId(formData, "customerId", "Customer");
  if (customerId.error) return { ok: false, message: customerId.error };

  const { data, errors } = readCustomer(formData);
  if (Object.keys(errors).length > 0) {
    return { ok: false, message: "Please correct the highlighted fields.", errors };
  }

  const db = getDb();
  const [existing] = await db<[{ customer_id: number }?]>`
    select customer_id from customers where customer_id = ${customerId.value}
  `;
  if (!existing) return { ok: false, message: "That customer no longer exists." };

  await db`
    update customers
    set customer_name = ${data.name}, customer_type = ${data.type},
        contact_details = ${data.contact}, email = ${data.email}, address = ${data.address}
    where customer_id = ${customerId.value}
  `;

  revalidatePath("/customers");
  return { ok: true, message: `Customer ${data.name} was updated.` };
}

export async function setCustomerStatusAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: "Please sign in again." };
  if (!canEdit(user.role, "customers")) return denied();

  const customerId = readId(formData, "customerId", "Customer");
  const status = String(formData.get("status") ?? "");
  if (customerId.error) return { ok: false, message: customerId.error };
  if (!["active", "inactive"].includes(status)) {
    return { ok: false, message: "Select a valid customer status." };
  }

  const db = getDb();
  const [customer] = await db<[{ customer_name: string }?]>`
    select customer_name from customers where customer_id = ${customerId.value}
  `;
  if (!customer) return { ok: false, message: "That customer no longer exists." };

  await db`
    update customers set status = ${status} where customer_id = ${customerId.value}
  `;

  revalidatePath("/customers");
  return {
    ok: true,
    message: `${customer.customer_name} is now ${status}.`,
  };
}
