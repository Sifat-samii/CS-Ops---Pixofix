import { describe, expect, it } from "vitest";

import {
  getSquareCrop,
  getSquareCropPreview,
} from "../../lib/profile/domain/square-crop";

describe("profile picture square crop", () => {
  it("centers a landscape image in a square crop", () => {
    expect(getSquareCrop(1200, 800, 1, 50, 50)).toEqual({
      size: 800,
      x: 200,
      y: 0,
    });
  });

  it("moves a portrait crop from top to bottom", () => {
    expect(getSquareCrop(800, 1200, 1, 50, 0).y).toBe(0);
    expect(getSquareCrop(800, 1200, 1, 50, 100).y).toBe(400);
  });

  it("zooms while keeping the preview aligned with the exported crop", () => {
    expect(getSquareCropPreview(1200, 800, 240, 2, 50, 50)).toEqual({
      width: 720,
      height: 480,
      left: -240,
      top: -120,
    });
  });

  it("clamps controls to their supported ranges", () => {
    expect(getSquareCrop(800, 800, 8, -10, 110)).toEqual({
      size: 800 / 3,
      x: 0,
      y: 800 - 800 / 3,
    });
  });
});
