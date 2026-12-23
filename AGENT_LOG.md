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

## My checks

_To fill in: what I tried myself, what I found and what I changed._
