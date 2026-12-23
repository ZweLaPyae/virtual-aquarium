/** How dark the water is for a local hour (0-24): 0 is full day, 1 is full night. */
export function darkness(hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  if (h >= 7 && h < 17) return 0;
  if (h >= 17 && h < 19) return (h - 17) / 2; // dusk
  if (h >= 5 && h < 7) return (7 - h) / 2; // dawn
  return 1;
}
