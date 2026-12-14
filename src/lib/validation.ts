export type Field<T> = { value: T; error?: string };

export function readText(
  formData: FormData,
  name: string,
  label: string,
  opts: { required?: boolean; max?: number; min?: number } = {},
): Field<string> {
  const value = String(formData.get(name) ?? "").trim();
  if (opts.required !== false && value === "") {
    return { value, error: `${label} is required.` };
  }
  if (value !== "" && opts.max !== undefined && value.length > opts.max) {
    return { value, error: `${label} must be at most ${opts.max} characters.` };
  }
  if (value !== "" && opts.min !== undefined && value.length < opts.min) {
    return { value, error: `${label} must be at least ${opts.min} characters.` };
  }
  return { value };
}

export function readNumber(
  formData: FormData,
  name: string,
  label: string,
  opts: { min?: number; integer?: boolean } = {},
): Field<number> {
  const raw = String(formData.get(name) ?? "").trim();
  if (raw === "") {
    return { value: Number.NaN, error: `${label} is required.` };
  }
  const value = Number(raw);
  if (!Number.isFinite(value)) {
    return { value: Number.NaN, error: `${label} must be a valid number.` };
  }
  if (opts.integer && !Number.isInteger(value)) {
    return { value, error: `${label} must be a whole number.` };
  }
  if (opts.min !== undefined && value < opts.min) {
    return { value, error: `${label} cannot be less than ${opts.min}.` };
  }
  return { value };
}

export function readId(formData: FormData, name: string, label: string): Field<number> {
  return readNumber(formData, name, label, { min: 1, integer: true });
}

export function hasErrors(errors: Record<string, string | undefined>): boolean {
  return Object.values(errors).some((value) => Boolean(value));
}

export function collapseErrors(
  errors: Record<string, string | undefined>,
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(errors)) {
    if (value) result[key] = value;
  }
  return result;
}
