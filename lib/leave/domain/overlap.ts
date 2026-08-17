export function rangesOverlap(
  leftStart: Date,
  leftEnd: Date,
  rightStart: Date,
  rightEnd: Date,
): boolean {
  return leftStart.getTime() <= rightEnd.getTime() &&
    rightStart.getTime() <= leftEnd.getTime();
}
