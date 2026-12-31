import { randomUUID } from "node:crypto";

export function buildTenantSafeOrganizationName(inputName: string | undefined, email: string) {
  // Invalid-character runs collapse to a single hyphen. Trim by index
  // rather than searching for a trailing regex match in untrusted input.
  let normalized = (inputName ?? email.split("@")[0] ?? "tenant")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-");
  if (normalized.startsWith("-")) normalized = normalized.slice(1);
  if (normalized.endsWith("-")) normalized = normalized.slice(0, -1);
  const base = normalized.slice(0, 32) || "tenant";
  return `${base}-${randomUUID().slice(0, 8)}`;
}

export function registrationResponse() {
  return {
    registered: true,
    emailVerificationRequired: true,
    message: "Registration received. Verify email ownership before signing in.",
  };
}
