export function reconcileCustomViewOrder(input: {
  currentOrder: readonly string[];
  serverIds: readonly string[];
}): string[] {
  const serverSet = new Set(input.serverIds);
  const surviving = input.currentOrder.filter((id) => serverSet.has(id));
  const survivingSet = new Set(surviving);
  const appended = input.serverIds.filter((id) => !survivingSet.has(id));
  return [...surviving, ...appended];
}
