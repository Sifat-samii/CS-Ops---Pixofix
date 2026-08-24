export type SquareCrop = {
  size: number;
  x: number;
  y: number;
};

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

export function getSquareCrop(
  width: number,
  height: number,
  zoom: number,
  positionX: number,
  positionY: number,
): SquareCrop {
  const safeZoom = clamp(zoom, 1, 3);
  const size = Math.min(width, height) / safeZoom;

  return {
    size,
    x: ((width - size) * clamp(positionX, 0, 100)) / 100,
    y: ((height - size) * clamp(positionY, 0, 100)) / 100,
  };
}

export function getSquareCropPreview(
  width: number,
  height: number,
  frameSize: number,
  zoom: number,
  positionX: number,
  positionY: number,
): { height: number; left: number; top: number; width: number } {
  const crop = getSquareCrop(width, height, zoom, positionX, positionY);
  const scale = frameSize / crop.size;

  return {
    height: height * scale,
    left: -crop.x * scale,
    top: -crop.y * scale,
    width: width * scale,
  };
}
