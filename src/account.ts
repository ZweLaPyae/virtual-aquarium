/** The account part of the pop-up: sign in or out, share a visit link and visit others. */
import { type Me, getTanks, logout } from "./net/client";

/** "guest" plays without saving, "own" is your saved tank, "visit" only watches. */
export type Mode = "guest" | "own" | "visit";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const link = (href: string, text: string) => Object.assign(document.createElement("a"), { href, textContent: text });
const line = (text: string) => Object.assign(document.createElement("p"), { textContent: text });

export function showAccount(mode: Mode, me: Me | null, owner: string): void {
  const parts: HTMLElement[] = [];
  if (mode === "visit") {
    parts.push(line(`You are watching ${owner}'s tank.`), link("/", "Back to my tank"));
  } else if (me?.user) {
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
    const out = Object.assign(document.createElement("button"), { type: "button", textContent: "Sign out" });
    out.addEventListener("click", async () => {
      await logout();
      location.assign("/");
    });
    parts.push(line(`Signed in as ${me.user.name}. Your tank is saved.`), share, out);
  } else if (me?.providers.length) {
    parts.push(line("This is a practice tank. Sign in to save your own."));
    for (const p of me.providers) parts.push(link(`/auth/${p}`, `Sign in with ${p === "github" ? "GitHub" : "Google"}`));
    parts.push(line("We keep your display name and your fish. Others can see both. No email or password is stored."));
  } else {
    parts.push(line("This is a practice tank and is not saved."));
  }
  $("account").replaceChildren(...parts);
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
