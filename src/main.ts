import "@fontsource/outfit/latin-500.css";
import "@fontsource/outfit/latin-600.css";
import "@fontsource/ibm-plex-mono/latin-600.css";
import "@fontsource/cormorant-garamond/700.css";
import "@fontsource/manrope/500.css";
import "@fontsource/manrope/700.css";
import "@fontsource/jetbrains-mono/600.css";
import { type Mode, showAccount, showWelcome } from "./account";
import { type Me, type Tank, deleteFish, getMe, getMyTank, getTank, getWeather, postFeed, postFish } from "./net/client";
import { type Ripple, RIPPLE_SECONDS, caustics, drawRipples, reef, sparkles } from "./render/deluxe";
import { rainfall, tankScene, tankWater } from "./render/tank";
import { fit, font, forget, paint, setLook } from "./render/canvas";
import { type Grid, drawBubbles, drawFish, drawPellets, spriteSize, water } from "./render/compose";
import { DAY, type Fish, MAX_FISH, SPECIES, type Species, addFish, feed, health, removeDead, stage } from "./sim/fish";
import { type Body, COLS, type Pellet, ROWS, newBody, setTankSize, tankFor, sinkPellets, swim } from "./sim/motion";
import type { Sky, Weather } from "./sim/sky";
import { type ThemeMode, type Version, darkFor, readTheme } from "./sim/settings";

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

// 2 is the fish tank. 1 is the ocean-style aquarium, kept for later as a second kind of tank.
const version = 2 as Version;
setLook(version);
document.fonts.load(font(version, 16)).then(forget);

// The profile and actions pop-ups.
for (const dialog of document.querySelectorAll<HTMLDialogElement>("#profile, #actions")) {
  $(`open-${dialog.id}`).addEventListener("click", () => {
    say("");
    dialog.showModal();
  });
  dialog.querySelector(".close")!.addEventListener("click", () => dialog.close());
  // A click on the dimmed backdrop lands on the dialog element itself.
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
}
const actions = $<HTMLDialogElement>("actions");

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

// Three starter fish, one of each size, for anyone not signed in.
let fish: Fish[] = [
  { id: 1, name: "Mango", species: "goldfish", bornAt: now - 8 * DAY, lastFedAt: now },
  { id: 2, name: "Blue", species: "neon", bornAt: now - 3 * DAY, lastFedAt: now },
  { id: 3, name: "Pip", species: "betta", bornAt: now, lastFedAt: now },
];

const speciesSelect = $<HTMLSelectElement>("species");
for (const [key, { label }] of Object.entries(SPECIES)) speciesSelect.add(new Option(label, key));

const say = (text: string) => ($("message").textContent = text);

let mode: Mode = "guest";
let me: Me | null = null;
const visiting = new URLSearchParams(location.search).get("tank");

/** Takes the server's fish and clock, so the device's clock cannot change anything. */
function use(tank: Tank): void {
  fish = tank.fish;
  offset = tank.now - Date.now();
  now = tank.now;
}

/** Applies a saved change, or says that it did not reach the server. */
function saved(tank: Tank | null): boolean {
  if (tank) use(tank);
  else say("Could not save. Check your connection.");
  return !!tank;
}

const loadTank = () => (mode === "visit" ? getTank(visiting!) : getMyTank());

async function connect(): Promise<void> {
  me = await getMe();
  mode = visiting ? "visit" : me?.user ? "own" : "guest";
  let owner = "";
  if (mode !== "guest") {
    fish = []; // never show the practice fish as someone's saved tank
    bodies.clear();
    const tank = await loadTank();
    if (tank) {
      use(tank);
      owner = tank.owner.name;
    } else say("That tank could not be loaded.");
    setInterval(async () => {
      const fresh = await loadTank();
      if (fresh) use(fresh);
    }, 30_000);
  }
  showAccount(mode, me, owner);
  showWelcome(me, !!visiting);
}

function drop(x: number, y = 0): void {
  if (mode === "visit") return;
  if (pellets.length >= MAX_FISH * 2) return;
  pellets.push({ x, y, rest: 0 });
  ripples.push({ x, y, age: 0 });
}

$("feed").addEventListener("click", () => {
  const alive = fish.filter((f) => health(f, now) !== "dead").length;
  if (!alive) return say("There is no one to feed.");
  for (let i = 0; i < alive; i++) drop(4 + rand() * (COLS - 8));
  if (mode === "own") postFeed().then(saved);
  actions.close(); // so the fish can be watched eating
});

canvas.addEventListener("click", (event) => {
  const box = canvas.getBoundingClientRect();
  drop(((event.clientX - box.left) / box.width) * (COLS - 1), ((event.clientY - box.top) / box.height) * (ROWS - 1));
});

$("add").addEventListener("submit", (event) => {
  event.preventDefault();
  const name = $<HTMLInputElement>("name");
  const species = speciesSelect.value as Species;
  const next = addFish(fish, species, name.value, now);
  if (next && mode === "own") {
    postFish(species, name.value).then((tank) => {
      if (!saved(tank)) return;
      name.value = "";
      say("Welcome to the tank.");
    });
    return;
  }
  if (!next) return say(`The tank is full (${MAX_FISH} fish).`);
  fish = next;
  name.value = "";
  say("Welcome to the tank.");
});

// The sky over Bangkok changes the tank. Until a reading arrives, it is clear.
let sky: Sky = "clear";
const SKY_WORDS: Record<Sky, string> = { clear: "clear", cloudy: "cloudy", rain: "rain", storm: "a storm" };
function showWeather(weather: Weather | null): void {
  sky = weather?.sky ?? "clear";
  stillAt = -1; // redraw the water at once
  $("sky").textContent =
    !weather || weather.source === "default"
      ? "Weather unavailable, so the tank stays clear."
      : `Bangkok: ${SKY_WORDS[sky]}${weather.source === "saved" ? " (last known)" : ""}.`;
}
// On a development machine, ?sky=rain previews a sky without waiting for the weather.
const preview = ["localhost", "127.0.0.1"].includes(location.hostname) ? new URLSearchParams(location.search).get("sky") : null;
const checkWeather = () => getWeather().then((w) => showWeather(preview && preview in SKY_WORDS ? { sky: preview as Sky, source: "live", at: now } : w));
checkWeather();
setInterval(checkWeather, 10 * 60_000);

// Speeding up time is a development tool, so the live site does not offer it.
if (["localhost", "127.0.0.1"].includes(location.hostname) && new URLSearchParams(location.search).has("debug")) {
  $("speed-box").hidden = false;
}
$<HTMLSelectElement>("speed").addEventListener("change", (event) => {
  speed = Number((event.target as HTMLSelectElement).value);
});

let listed = "";
function renderList(): void {
  // Rebuild only on change, so buttons do not vanish while being clicked.
  const signature = mode + fish.map((f) => `${f.id}:${f.name}:${stage(f, now)}:${health(f, now)}`).join();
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
      if (health(f, now) === "dead" && mode !== "visit") {
        const remove = document.createElement("button");
        remove.textContent = "Remove";
        remove.addEventListener("click", () => {
          if (mode === "own") deleteFish(f.id).then(saved);
          else fish = removeDead(fish, f.id, now);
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
  now = speed === 1 || mode !== "guest" ? Date.now() + offset : now + dt * 1000 * speed;
  if (speed !== 1 && mode === "guest") offset = now - Date.now();

  pellets = sinkPellets(pellets, dt);
  ripples = ripples.map((r) => ({ ...r, age: r.age + dt })).filter((r) => r.age < RIPPLE_SECONDS);
  const clock = new Date(now);
  const dark = darkFor(theme, clock.getHours() + clock.getMinutes() / 60);
  const seconds = time / 1000;
  if (seconds - stillAt > 0.15 || still.length !== ROWS || still[0]?.length !== COLS) {
    still = version === 1 ? water(dark, seconds) : tankWater(seconds, sky);
    stillAt = seconds;
  }
  const grid = still.map((row) => row.slice());
  if (version === 1) {
    sparkles(grid, seed, seconds);
    reef(grid, seed, seconds);
    caustics(grid, seconds);
    drawBubbles(grid, seed, seconds);
  } else {
    tankScene(grid, seed, seconds);
    if (sky === "clear") caustics(grid, seconds);
    rainfall(grid, sky, seconds);
  }

  fish = fish.map((f) => {
    const body = bodies.get(f.id) ?? newBody(rand);
    bodies.set(f.id, body);
    const { width, height } = spriteSize(f, now);
    const eaten = swim(body, f, width, height, pellets, now, dt, rand);
    if (eaten < 0) return f;
    pellets.splice(eaten, 1);
    if (mode === "own") postFeed(f.id).then(saved);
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
connect();
