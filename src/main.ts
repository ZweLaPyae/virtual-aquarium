import { fit, paint } from "./render/canvas";
import { decorate, drawFish, drawPellets, spriteSize, water } from "./render/compose";
import { DAY, type Fish, MAX_FISH, SPECIES, type Species, addFish, feed, health, removeDead, stage } from "./sim/fish";
import { type Body, COLS, NARROW, NARROW_BELOW_PX, type Pellet, ROWS, WIDE, newBody, setTankSize, sinkPellets, swim } from "./sim/motion";
import { darkness } from "./sim/night";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>("tank");
const ctx = canvas.getContext("2d")!;
const narrow = window.matchMedia(`(max-width: ${NARROW_BELOW_PX - 1}px)`);
function resize(): void {
  setTankSize(narrow.matches ? NARROW : WIDE);
  fit(canvas, ctx);
}
narrow.addEventListener("change", resize);
resize();

// Simulated time can run faster than real time, for testing only (?debug in the address).
let now = Date.now();
// How far simulated time has run ahead of the real clock.
let offset = 0;
let speed = 1;

const seed = Math.floor(Math.random() * 2 ** 32);
const rand = Math.random;
const bodies = new Map<number, Body>();
let pellets: Pellet[] = [];

// Three starter fish, one of each size.
let fish: Fish[] = [
  { id: 1, name: "Mango", species: "goldfish", bornAt: now - 8 * DAY, lastFedAt: now },
  { id: 2, name: "Blue", species: "neon", bornAt: now - 3 * DAY, lastFedAt: now },
  { id: 3, name: "Pip", species: "betta", bornAt: now, lastFedAt: now },
];

const speciesSelect = $<HTMLSelectElement>("species");
for (const [key, { label }] of Object.entries(SPECIES)) speciesSelect.add(new Option(label, key));

const say = (text: string) => ($("message").textContent = text);

function drop(x: number, y = 0): void {
  if (pellets.length < MAX_FISH * 2) pellets.push({ x, y, rest: 0 });
}

$("feed").addEventListener("click", () => {
  const alive = fish.filter((f) => health(f, now) !== "dead").length;
  for (let i = 0; i < alive; i++) drop(2 + rand() * (COLS - 4));
  say(alive ? "Food is in the water." : "There is no one to feed.");
});

canvas.addEventListener("click", (event) => {
  const box = canvas.getBoundingClientRect();
  drop(((event.clientX - box.left) / box.width) * (COLS - 1), ((event.clientY - box.top) / box.height) * (ROWS - 1));
});

$("add").addEventListener("submit", (event) => {
  event.preventDefault();
  const name = $<HTMLInputElement>("name");
  const next = addFish(fish, speciesSelect.value as Species, name.value, now);
  if (!next) return say(`The tank is full (${MAX_FISH} fish).`);
  fish = next;
  name.value = "";
  say("Welcome to the tank.");
});

if (new URLSearchParams(location.search).has("debug")) $("speed-box").hidden = false;
$<HTMLSelectElement>("speed").addEventListener("change", (event) => {
  speed = Number((event.target as HTMLSelectElement).value);
});

let listed = "";
function renderList(): void {
  // Rebuild only on change, so buttons do not vanish while being clicked.
  const signature = fish.map((f) => `${f.id}:${stage(f, now)}:${health(f, now)}`).join();
  if (signature === listed) return;
  listed = signature;
  $("fish-list").replaceChildren(
    ...fish.map((f) => {
      const item = document.createElement("li");
      const swatch = document.createElement("span");
      swatch.className = "swatch";
      swatch.style.background = `hsl(${SPECIES[f.species].hue} 75% 45%)`;
      const text = document.createElement("span");
      text.textContent = `${f.name} · ${SPECIES[f.species].label} · ${stage(f, now)} · ${health(f, now)}`;
      item.append(swatch, text);
      if (health(f, now) === "dead") {
        const remove = document.createElement("button");
        remove.textContent = "Remove";
        remove.addEventListener("click", () => {
          fish = removeDead(fish, f.id, now);
          bodies.delete(f.id);
        });
        item.append(remove);
      }
      return item;
    }),
  );
}

let last = performance.now();
function frame(time: number): void {
  const dt = Math.min(0.1, Math.max(0, (time - last) / 1000));
  last = time;
  now = speed === 1 ? Date.now() + offset : now + dt * 1000 * speed;
  if (speed !== 1) offset = now - Date.now();

  pellets = sinkPellets(pellets, dt);
  const clock = new Date(now);
  const dark = darkness(clock.getHours() + clock.getMinutes() / 60);
  const seconds = time / 1000;
  const grid = water(dark, seconds);
  decorate(grid, seed, seconds);

  fish = fish.map((f) => {
    const body = bodies.get(f.id) ?? newBody(rand);
    bodies.set(f.id, body);
    const { width, height } = spriteSize(f, now);
    const eaten = swim(body, f, width, height, pellets, now, dt, rand);
    if (eaten < 0) return f;
    pellets.splice(eaten, 1);
    return feed(f, now);
  });

  drawPellets(grid, pellets);
  for (const f of fish) drawFish(grid, f, bodies.get(f.id)!, now, seconds);
  paint(ctx, grid, dark);
  renderList();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
