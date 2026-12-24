# Virtual Aquarium

A calm virtual aquarium where everything is drawn with digits. The colour says what a thing is, and the digit says how dark it is, from 0 (lightest) to 9 (darkest).

## Features so far

- Up to 8 fish that grow from baby to young to adult
- Feed with the button, or click the water to drop one pellet
- Fish get hungry after 1 day without food, sick after 3 and die after 7
- Full-screen tank; actions open in a pop-up from the Actions button
- Day, night or system (your clock) theme
- Two designs to compare, switched with the button beside the title:
  - **Version 1** (default): deep water, gold accents, patterned fish and a reef
  - **Version 2:** a planted tank in a room, with a lamp, glass edges, driftwood, plants, a filter, a heater and an air stone, and blue moonlight at night
- In both, fish bend as they swim and turn smoothly, and food leaves ripples
- Random decorations, and a theme and water that darken at night (your own clock)

The tank is not saved yet, so reloading starts a new one.

## Run it

Needs Node 22.12 or newer.

```bash
npm install
npm run dev
```

Open the address it prints. Add `?debug` to the address to speed up time for testing.

## Check it

```bash
npm run typecheck
npm test
```

## CI/CD

GitHub Actions (`.github/workflows/ci-cd.yml`) type-checks, tests and builds every push and pull request. A push to `main` also deploys to Cloudflare Workers and checks that the site responds. It needs the repository secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.

## How it was built

I built this with an AI coding agent. [AGENT_LOG.md](AGENT_LOG.md) records what was delegated, how it was checked and what went wrong.
