# Agent log

What was given to the AI agent (Claude Code), how the output was checked and what it got wrong.

## Decisions made by me

- The idea: a relaxing aquarium where everything is made of digits, with feeding.
- Visible digits, fish that grow, 8 per tank, water that darkens with time.
- Fish can die.
- Visitors can watch; each signed-in user gets one aquarium; a private analytics dashboard (later phases).
- Zero budget, with CI/CD from phase 1.
- Stack: TypeScript on Cloudflare Workers, chosen from three options the agent compared.

## Phase 1 (24 December 2026)

**Delegated:** project setup, fish rules, digit drawing, page, tests and CI/CD workflow. The agent also proposed the hunger timing, growth ages and the use of each viewer's clock for night.

**Agent's checks:** type check, 28 unit tests, and runs in a browser with time sped up.

| What went wrong | How it was caught | Fix |
|---|---|---|
| A text edit declared the same variable twice | Type check failed | Removed the duplicate |
| A test compared fish of different sizes, so it could not show fading | The test failed | Compare fish of the same age |
| The blue fish blended into the blue water | Looking at a screenshot | Greyer water, deeper blue fish |
| One fish could eat all the food while sick fish starved | Browser run: only one fish recovered after feeding | A fish stays full for 60 seconds |
| Larger fish could not eat food on the sand, although the tests passed | Browser run: no fish recovered after 20 seconds | Any part of a fish can take food; added a test for each size |
| On phones the digits were too small to read | The agent's check of the live site at phone size | Fewer, taller columns on narrow screens |

**Build and deployment:** not run on the agent's machine; GitHub Actions built, deployed and checked the site on the first push.

## UI redesign

**My direction:** dark theme at night, a full-screen tank, the title in the corner, the actions moved into a pop-up behind one button, and a new font. Interaction with the tank comes in a later phase.

**Delegated:** layout, colours for day and night, pop-up and font choice (DM Mono and Quicksand, served from the site itself).

**Agent's checks:** type check, 32 unit tests, and screenshots at desktop and phone size.

## Making it feel alive

**My feedback after trying it:** the water did not flow realistically, the fish all swam the same way, and their designs looked too alike.

**Delegated:** depth-shaded water with light shafts and bubbles; rest, cruise and dart moods that differ by species; a separate shape for each species.

## Finer grid

**My direction:** keep everything the same size on screen, but double the rows and columns so shapes look rounder.

**Delegated:** smoother fish drawn from curves, rounded leaves, rocks and bubbles, and redrawing only the cells that change.

**Trade-off:** each digit is half as wide, so it is harder to read, especially on phones.

## Theme choice and a second design

**My direction:** rename to Virtual Aquarium, let users choose day, night or system theme, and add a premium-looking version 2 beside the first design so I can compare them.

**Delegated:** the theme menu, the version switch and the look of version 2.

## Polishing version 2

**My feedback:** version 2 looked premium and should be the default, but its fish and decorations did not, and the theme drop-down looked dated.

**Delegated:** lit and patterned fish, a reef with kelp, coral, anemones and dunes, and an animated icon switch for the theme.

## A red pipeline after a good deploy

**What happened:** after the rename, the deploy worked but the "site is up" step failed.

**Cause:** the agent's check retried only on network errors. It most likely read the old page, still being served for a moment, and gave up when the new title was missing.

**How it was caught:** the failed run on GitHub, then fetching the live page, which already showed the new title.

**Fix:** keep asking until the new page is served.

## Improvements chosen by the agent

**My request:** come up with improvements to version 2 so I can compare.

**Chosen by the agent:** bodies that bend as fish swim, smooth turning, light moving on the sand, faint distant fish for depth, and ripples where food lands.

## A misread request, and a second design redone

**What went wrong:** asked to improve "version 2", the agent improved the premium design. The button showed the number of the design you would switch to, so I read it as naming the current one: premium was "Version 1" to me.

**How it was caught:** I told the agent it had misunderstood.

**Fix:** the button now names the design on screen, premium is Version 1 everywhere, and Version 2 was redesigned as an ink painting so that it competes with Version 1 without copying it.

## Choosing the direction: an indoor tank

**My verdict:** Version 1 beat the ink painting, because the project is an indoor aquarium and the painting worked against that. The faint fish at the back of Version 1 made it feel like the ocean, so they were removed.

**Chosen by the agent:** a third attempt at Version 2 as a planted home tank, built to compete with Version 1 on an indoor feel.

## Version 2 preferred, then tidied

**My verdict:** Version 2 is now the one I like more.

**Chosen by the agent:** driftwood drawn as forking branches in front of the plants, lower plants on narrow screens, and a filter and heater drawn as solid objects.

## Phase 2: accounts, saving and visiting

**My direction:** start phase 2; decide between the two designs later, after feedback from peers.

**Delegated:** database, GitHub and Google sign-in, saving, visiting, server-checked rules and permission tests.

**Choices made by the agent, to review:** fish names and display names are visible to everyone; Google sign-in shows the first name only; a local-only test sign-in that needs both a setting and a localhost address.

**Agent's checks:** type check, 73 tests, and a local run with two users: saving, reloading and visiting. Real GitHub and Google sign-in are untested until the keys exist.

## One tank design and a profile menu

**My verdict:** keep the home tank as the only design; keep the ocean-style one in the code as a possible "Aquarium" type. The title should become a profile with my name, the tank type, settings and sign in or out.

**Chosen by the agent:** theme moved into the profile settings, sharing and visiting moved there from Actions, and an initial letter instead of a profile picture so that nothing more is stored.

**Agent's checks:** type check, 73 tests, and a local run on desktop and phone sizes: signed in, visiting and signed out.

## Choosing a display name

**What happened:** the agent noticed on the live site that my Google sign-in showed my full name to every visitor, although the app asks only for a first name, and suggested a setting. I asked for it.

**Cause:** my Google account holds the whole name in its first-name field.

**Fix:** a display name setting. The server trims it, removes hidden characters and limits it to 32, and only its owner can change it.

**Agent's checks:** type check, 81 tests, and a local run: saving, reloading and a phone-size layout.

## A welcome on the first visit

**My direction:** the landing is the first impression, so ask whether to sign in or be a guest, and remember it.

**Chosen by the agent:** visit links skip the question, and signing out asks again.

## My checks

On the live site I signed in with GitHub, added a fish and saw it after a refresh, and opened my visit link in a private window, where I could watch but not feed. All worked. Testing with a second account needs Google sign-in.

## Monitoring and a weather connector

**My direction:** add the two pieces the project still lacked: monitoring with recovery notes, and a connector to an outside service with tests.

**Delegated:** health check, scheduled check, error log, weather connector with timeout, saved reading and fallback, rain and cloud drawing, tests and runbook.

**Choices made by the agent, to review:** Bangkok only, so no visitor location is needed; per-request logs are off; a weather outage warns but does not fail the scheduled check.

**Agent's checks:** type check, 109 tests including a saved real reply and broken ones, screenshots, and a local outage rehearsal.

| What went wrong | How it was caught | Fix |
|---|---|---|
| Rain was nearly invisible | Screenshot | Longer streaks reaching further down |

**My checks:** I ran the app locally, previewed the skies, broke the weather address, read the error log, restored it and ran the tests. The results matched what was described.
