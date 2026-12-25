# Virtual Aquarium

A calm virtual aquarium where everything is drawn with digits. The colour says what a thing is, and the digit says how dark it is, from 0 (lightest) to 9 (darkest).

## Features so far

- Up to 8 fish that grow from baby to young to adult
- Feed with the button, or click the water to drop one pellet
- Fish get hungry after 1 day without food, sick after 3 and die after 7
- Full-screen tank; feeding and fish open in a pop-up from the Actions button
- A profile button (top left) shows whose tank you see and its type, with sign in or out, your visit link, other tanks and settings
- Day, night or system (your clock) theme, in the profile's settings
- A planted tank in a room, with a lamp, glass edges, driftwood, plants, a filter, a heater and an air stone, and blue moonlight at night
- Fish bend as they swim and turn smoothly, and food leaves ripples
- Sign in with GitHub or Google to save one tank of your own
- Choose the display name others see, in the profile's settings
- Visit other people's tanks; only the owner can feed or change a tank
- A first visit asks you to sign in or continue as a guest, and later visits remember the choice
- Without signing in you get a practice tank that is not saved
- The weather in Bangkok changes the tank: clouds dim the water and rain streaks the surface ([Weather data by Open-Meteo.com](https://open-meteo.com/), free for non-commercial use)

## Run it

Needs Node 22.12 or newer.

```bash
npm install
cp .dev.vars.example .dev.vars
npm run dev:api   # server and local database
npm run dev       # page, in a second terminal
```

Open http://localhost:5173. To sign in locally without GitHub or Google, open `/auth/dev?name=Alice`. On localhost, add `?debug` to speed up time in the practice tank.

## Check it

```bash
npm run typecheck
npm test
```

## Monitoring

`/api/health` reports on the site, database and weather, a scheduled workflow checks it, and errors are kept in a small log. See [RUNBOOK.md](RUNBOOK.md).

## CI/CD

GitHub Actions (`.github/workflows/ci-cd.yml`) type-checks, tests and builds every push and pull request. A push to `main` also deploys to Cloudflare Workers and checks that the site responds. It needs the repository secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.

## Going live with accounts

1. Create the database with `npx wrangler d1 create virtual-aquarium`, and put the printed id in `wrangler.jsonc`.
2. Add the **D1: Edit** permission to the Cloudflare API token used by GitHub Actions.
3. Register a GitHub OAuth app with the callback `<site address>/auth/github/callback`.
4. Register a Google OAuth web client with the redirect `<site address>/auth/google/callback`.
5. Store the keys with `npx wrangler secret put NAME`, for `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.

A provider without keys is simply not offered. Never set `DEV_LOGIN` on the live site.

## Security

- The server's clock decides hunger, sickness and death.
- Changes apply only to the signed-in user's tank; no request names another tank to change.
- Changes are accepted only from the site's own pages.
- Sessions are stored as hashes. No passwords or email addresses are kept.

## How it was built

I built this with an AI coding agent. [AGENT_LOG.md](AGENT_LOG.md) records what was delegated, how it was checked and what went wrong.
