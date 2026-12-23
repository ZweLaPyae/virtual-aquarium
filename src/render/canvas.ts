import { COLS, ROWS } from "../sim/motion";
import type { Grid } from "./compose";

export const CELL_W = 12;
export const CELL_H = 15;

/** Sizes the canvas for the current tank, sharp on high-density screens. */
export function fit(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D): void {
  const scale = window.devicePixelRatio || 1;
  canvas.width = COLS * CELL_W * scale;
  canvas.height = ROWS * CELL_H * scale;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
}

export function paint(ctx: CanvasRenderingContext2D, grid: Grid, dark: number): void {
  // The backdrop stays close to the lightest water shade.
  ctx.fillStyle = `hsl(200 45% ${97 - dark * 18}%)`;
  ctx.fillRect(0, 0, COLS * CELL_W, ROWS * CELL_H);
  ctx.font = `bold ${CELL_H - 1}px ui-monospace, Consolas, monospace`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  grid.forEach((row, y) => {
    row.forEach((cell, x) => {
      ctx.fillStyle = `hsl(${cell.hue} ${cell.sat}% ${90 - cell.d * 7.5}%)`;
      ctx.fillText(String(cell.d), x * CELL_W + CELL_W / 2, y * CELL_H + CELL_H / 2);
    });
  });
}
