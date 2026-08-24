export function profilePictureUrl(userId: string, version?: number): string {
  const normalizedUserId = userId.trim();
  if (!normalizedUserId) return "";

  const query = new URLSearchParams({ userId: normalizedUserId });
  if (version != null) query.set("v", String(version));
  return `/api/profile-picture?${query.toString()}`;
}
