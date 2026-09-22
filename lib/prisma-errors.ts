export function isPrismaUniqueViolation(error: unknown): error is {
  code: "P2002";
  meta?: unknown;
} {
  return typeof error === "object" && error !== null &&
    "code" in error && error.code === "P2002";
}

export function isUniqueConstraintViolation(error: unknown, field: string): boolean {
  if (!isPrismaUniqueViolation(error)) return false;

  const meta = error.meta;
  if (typeof meta !== "object" || meta === null) return false;

  const target = "target" in meta ? meta.target : null;
  if (Array.isArray(target) && target.includes(field)) return true;

  // Prisma 7.10's PostgreSQL driver adapter supplies the index name instead
  // of meta.target. Check the complete field suffix to avoid mapping another
  // unique constraint to the wrong form error.
  const adapterError = "driverAdapterError" in meta ? meta.driverAdapterError : null;
  const cause = typeof adapterError === "object" && adapterError !== null &&
    "cause" in adapterError ? adapterError.cause : null;
  const constraint = typeof cause === "object" && cause !== null &&
    "constraint" in cause ? cause.constraint : null;
  const index = typeof constraint === "object" && constraint !== null &&
    "index" in constraint ? constraint.index : null;
  return typeof index === "string" && index.endsWith(`_${field}_key`);
}
