function firstNonEmpty(
  ...values: Array<string | undefined>
): string | undefined {
  return values.find((value) => Boolean(value && value.length > 0));
}

export function resolvePrismaDatasourceUrl(
  env: Record<string, string | undefined> = process.env,
): string | undefined {
  return firstNonEmpty(
    env.TEST_DATABASE_URL,
    env.MIGRATION_DATABASE_URL,
    env.DATABASE_URL,
  );
}
