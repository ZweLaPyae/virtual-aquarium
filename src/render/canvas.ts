import { COLS, ROWS } from "../sim/motion";
import type { Cell, Grid } from "./compose";

export const FONT = "'DM Mono', ui-monospace, Consolas, monospace";

/** Cell size in device pixels, set by `fit`. */
let cellW = 7;
let cellH = 9;
let fontSize = 9;
/** One small picture per digit and colour, so each is only drawn as text once. */
const tiles = new Map<number, HTMLCanvasElement>();
/** What each cell currently shows, so unchanged cells are left alone. */
let shown = new Int32Array(0);
let shade = -1;

/** Stretches the current tank over the given area, sharp on high-density screens. */
export function fit(canvas: HTMLCanvasElement, width: number, height: number): void {
  const scale = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  cellW = canvas.width / COLS;
  cellH = canvas.height / ROWS;
  fontSize = Math.min(cellW * 1.6, cellH * 1.05);
  forget();
}

/** Redraws everything next time, for example once the font has loaded. */
export function forget(): void {
  tiles.clear();
  shown = new Int32Array(COLS * ROWS).fill(-1);
}

const mix = (day: number, night: number, dark: number) => day + (night - day) * dark;

/** Higher digits are always darker than lower ones, by day and by night. */
export function lightness(cell: Cell, dark: number): number {
  const day = 90 - cell.d * 7.5;
  // Against a dark backdrop, water stays dim and everything else stays bright enough to see.
  const night = cell.water ? 34 - cell.d * 3 : 90 - cell.d * 5;
  return mix(day, night, dark);
}

function tile(cell: Cell, dark: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(cellW);
  canvas.height = Math.ceil(cellH);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = `hsl(205 ${mix(45, 55, dark)}% ${mix(96, 7, dark)}%)`;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.font = `500 ${fontSize}px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = `hsl(${cell.hue} ${cell.sat}% ${lightness(cell, dark)}%)`;
  ctx.fillText(String(cell.d), canvas.width / 2, canvas.height / 2);
  return canvas;
}

export function paint(ctx: CanvasRenderingContext2D, grid: Grid, dark: number): void {
  // Dusk and dawn move in small steps, which keeps the tile cache useful.
  const step = Math.round(dark * 40) / 40;
  if (step !== shade) {
    shade = step;
    forget();
  }
  grid.forEach((row, y) => {
    const top = Math.round(y * cellH);
    const height = Math.round((y + 1) * cellH) - top;
    row.forEach((cell, x) => {
      const key = ((cell.hue * 101 + cell.sat) * 10 + cell.d) * 2 + (cell.water ? 1 : 0);
      const at = y * row.length + x;
      if (shown[at] === key) return;
      shown[at] = key;
      let image = tiles.get(key);
      if (!image) tiles.set(key, (image = tile(cell, step)));
      const left = Math.round(x * cellW);
      ctx.drawImage(image, left, top, Math.round((x + 1) * cellW) - left, height);
    });
  });
}
