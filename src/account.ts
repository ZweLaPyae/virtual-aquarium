/** The profile: who is signed in, sign in or out, share a visit link and visit others. */
import { type Me, getTanks, logout, postName } from "./net/client";

/** "guest" plays without saving, "own" is your saved tank, "visit" only watches. */
export type Mode = "guest" | "own" | "visit";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const link = (href: string, text: string) => Object.assign(document.createElement("a"), { href, textContent: text });
const line = (text: string) => Object.assign(document.createElement("p"), { textContent: text });

/** The chip in the corner: whose tank is on screen and what kind it is. */
function showChip(name: string, type: string): void {
  $("who-name").textContent = name;
  $("who-type").textContent = type;
  $("avatar").textContent = name.slice(0, 1).toUpperCase();
  $("open-profile").setAttribute("aria-label", `${name}, ${type}. Open profile and settings`);
}

/** The sign-in links, one for each provider the server offers. */
const signInLinks = (me: Me) =>
  me.providers.map((p) =>
    Object.assign(link(`/auth/${p}`, `Sign in with ${p === "github" ? "GitHub" : "Google"}`), { className: "button" }),
  );

/**
 * Asks a first-time visitor to sign in or carry on as a guest. A signed-in person is
 * remembered by their session, and a guest by a note in this browser.
 */
export function showWelcome(me: Me | null, visiting: boolean): void {
  try {
    // Forgotten on sign-in, so that signing out asks again.
    if (me?.user) return localStorage.removeItem("guest");
    if (localStorage.getItem("guest")) return;
  } catch {
    // Storage is blocked, so the question is asked on every visit.
  }
  // Nothing to ask without sign-in, and someone following a visit link came to watch.
  if (!me?.providers.length || visiting) return;
  const dialog = $<HTMLDialogElement>("welcome");
  $("welcome-sign-in").replaceChildren(...signInLinks(me));
  $("guest").onclick = () => {
    try {
      localStorage.setItem("guest", "1");
    } catch {
      // Asked again next time.
    }
    dialog.close();
  };
  dialog.showModal();
}

export function showAccount(mode: Mode, me: Me | null, owner: string): void {
  const parts: HTMLElement[] = [];
  const session: HTMLElement[] = [];
  if (mode === "visit") {
    showChip(owner || "Unknown", "Tank · visiting");
    parts.push(line(`You are watching ${owner || "someone"}'s tank.`), link("/", "Back to my tank"));
  } else if (me?.user) {
    showChip(me.user.name, "Tank");
    const share = Object.assign(document.createElement("button"), { type: "button", textContent: "Copy visit link" });
    share.addEventListener("click", async () => {
      const url = `${location.origin}/?tank=${me.user!.id}`;
      try {
        await navigator.clipboard.writeText(url);
        share.textContent = "Copied";
      } catch {
        share.replaceWith(link(url, url));
      }
    });
    parts.push(line(`Signed in as ${me.user.name}. Your tank is saved.`), share);
  } else if (me?.providers.length) {
    showChip("Guest", "Tank · sign in");
    parts.push(line("This is a practice tank. Sign in to save your own."));
    parts.push(...signInLinks(me));
    parts.push(line("We keep your display name and your fish. Others can see both. No email or password is stored."));
  } else {
    showChip("Guest", "Tank");
    parts.push(line("This is a practice tank and is not saved."));
  }
  if (me?.user) {
    const out = Object.assign(document.createElement("button"), { type: "button", textContent: "Sign out" });
    out.addEventListener("click", async () => {
      await logout();
      location.assign("/");
    });
    session.push(out);
  }
  // Signed-in people choose what others see.
  const form = $<HTMLFormElement>("rename");
  const field = $<HTMLInputElement>("display-name");
  form.hidden = !me?.user;
  field.value = me?.user?.name ?? "";
  $("rename-status").textContent = "";
  form.onsubmit = async (event) => {
    event.preventDefault();
    const result = await postName(field.value);
    if (!result) {
      $("rename-status").textContent = "Could not save that name.";
      return;
    }
    me!.user!.name = result.name;
    showAccount(mode, me, mode === "own" ? result.name : owner);
    $("rename-status").textContent = "Saved.";
  };
  $("account").replaceChildren(...parts);
  $("session").replaceChildren(...session);
  $("feed").hidden = $("add").hidden = mode === "visit";

  if (me) {
    getTanks().then((result) => {
      const others = result?.tanks.filter((t) => t.id !== me.user?.id) ?? [];
      $("visit").hidden = !others.length;
      $("tank-list").replaceChildren(
        ...others.map((t) => {
          const item = document.createElement("li");
          item.append(link(`/?tank=${t.id}`, `${t.owner} · ${t.fish} fish`));
          return item;
        }),
      );
    });
  }
}
