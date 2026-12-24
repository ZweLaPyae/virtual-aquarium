import "@fontsource/shippori-mincho/latin-500.css";
import "@fontsource/shippori-mincho/latin-700.css";
import "@fontsource/courier-prime/latin-700.css";
import "@fontsource/cormorant-garamond/700.css";
import "@fontsource/manrope/500.css";
import "@fontsource/manrope/700.css";
import "@fontsource/jetbrains-mono/600.css";
import { type Ripple, RIPPLE_SECONDS, caustics, distantSchool, drawRipples, reef, sparkles } from "./render/deluxe";
import { inkScene, inkWater } from "./render/ink";
import { fit, font, forget, paint, setLook } from "./render/canvas";
import { type Grid, drawBubbles, drawFish, drawPellets, spriteSize, water } from "./render/compose";
import { DAY, type Fish, MAX_FISH, SPECIES, type Species, addFish, feed, health, removeDead, stage } from "./sim/fish";
import { type Body, COLS, type Pellet, ROWS, newBody, setTankSize, tankFor, sinkPellets, swim } from "./sim/motion";
import { type ThemeMode, type Version, darkFor, readTheme, readVersion } from "./sim/settings";

// The water drifts slowly, so it is worked out a few times a second rather than every frame.
let still: Grid = [];
let stillAt = -1;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>("tank");
const ctx = canvas.getContext("2d")!;
function resize(): void {
  const { width, height } = canvas.getBoundingClientRect();
  setTankSize(tankFor(width, height));
  fit(canvas, width, height);
}
window.addEventListener("resize", resize);
resize();

// The choices are remembered in this browser. Storage can be blocked, so failures are ignored.
const load = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const save = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // The choice then lasts until the page is closed.
  }
};

let theme: ThemeMode = readTheme(load("theme"));
const themeSwitch = $("theme");
function showTheme(): void {
  themeSwitch.dataset.mode = theme;
  themeSwitch.querySelector<HTMLInputElement>(`input[value="${theme}"]`)!.checked = true;
}
themeSwitch.addEventListener("change", (event) => {
  theme = readTheme((event.target as HTMLInputElement).value);
  save("theme", theme);
  showTheme();
});
showTheme();

let version: Version = readVersion(load("design"));
function showVersion(): void {
  const other = version === 1 ? 2 : 1;
  document.documentElement.dataset.version = String(version);
  $("version").textContent = `Version ${version}`;
  $("version").setAttribute("aria-label", `Version ${version} is showing. Switch to version ${other}`);
  setLook(version);
  document.fonts.load(font(version, 16)).then(forget);
}
$("version").addEventListener("click", () => {
  version = version === 1 ? 2 : 1;
  save("design", String(version));
  stillAt = -1; // the two versions have different water
  showVersion();
});
showVersion();

const dialog = $<HTMLDialogElement>("actions");
$("open-actions").addEventListener("click", () => {
  say("");
  dialog.showModal();
});
$("close-actions").addEventListener("click", () => dialog.close());
// A click on the dimmed backdrop lands on the dialog element itself.
dialog.addEventListener("click", (event) => {
  if (event.target === dialog) dialog.close();
});

// Simulated time can run faster than real time, for testing only (?debug in the address).
let now = Date.now();
// How far simulated time has run ahead of the real clock.
let offset = 0;
let speed = 1;

const seed = Math.floor(Math.random() * 2 ** 32);
const rand = Math.random;
const bodies = new Map<number, Body>();
let pellets: Pellet[] = [];
let ripples: Ripple[] = [];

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
  if (pellets.length >= MAX_FISH * 2) return;
  pellets.push({ x, y, rest: 0 });
  ripples.push({ x, y, age: 0 });
}

$("feed").addEventListener("click", () => {
  const alive = fish.filter((f) => health(f, now) !== "dead").length;
  if (!alive) return say("There is no one to feed.");
  for (let i = 0; i < alive; i++) drop(4 + rand() * (COLS - 8));
  dialog.close(); // so the fish can be watched eating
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
  ripples = ripples.map((r) => ({ ...r, age: r.age + dt })).filter((r) => r.age < RIPPLE_SECONDS);
  const clock = new Date(now);
  const dark = darkFor(theme, clock.getHours() + clock.getMinutes() / 60);
  const seconds = time / 1000;
  if (seconds - stillAt > 0.15 || still.length !== ROWS || still[0]?.length !== COLS) {
    still = version === 1 ? water(dark, seconds) : inkWater(seconds);
    stillAt = seconds;
  }
  const grid = still.map((row) => row.slice());
  if (version === 1) {
    distantSchool(grid, seed, seconds);
    sparkles(grid, seed, seconds);
    reef(grid, seed, seconds);
    caustics(grid, seconds);
    drawBubbles(grid, seed, seconds);
  } else {
    inkScene(grid, seed, seconds, dark >= 0.5);
  }

  fish = fish.map((f) => {
    const body = bodies.get(f.id) ?? newBody(rand);
    bodies.set(f.id, body);
    const { width, height } = spriteSize(f, now);
    const eaten = swim(body, f, width, height, pellets, now, dt, rand);
    if (eaten < 0) return f;
    pellets.splice(eaten, 1);
    return feed(f, now);
  });

  drawRipples(grid, ripples);
  drawPellets(grid, pellets);
  for (const f of fish) drawFish(grid, f, bodies.get(f.id)!, now, version);
  paint(ctx, grid, dark);
  const shade = dark >= 0.5 ? "dark" : "light";
  if (document.documentElement.dataset.theme !== shade) document.documentElement.dataset.theme = shade;
  renderList();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
