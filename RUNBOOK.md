# If something breaks

## How you find out

- **Scheduled check:** `.github/workflows/health.yml` asks `/api/health` about twice an hour. If the site or database is down, the run fails and GitHub sends a notice. GitHub can start scheduled runs late, and pauses them after 60 days without repository activity.
- **By hand:** open `/api/health` on the site.

| Reply | Meaning |
|---|---|
| `"status":"ok"` | Site, database and weather all work |
| `"status":"degraded"` | The site works; the weather is an older reading (`saved`) or unavailable (`default`) |
| `"status":"down"`, code 503 | The database does not answer |
| No reply | The site itself is not being served |

## See what broke

The latest 100 errors (needs `npx wrangler login` once):

```bash
npx wrangler d1 execute virtual-aquarium --remote --command "SELECT datetime(at/1000,'unixepoch') AS utc, source, message FROM errors ORDER BY id DESC LIMIT 20"
```

The same lines appear in the Cloudflare dashboard, under the Worker's Logs.

## What to do

**Weather is `saved` or `default`.** Nothing is urgent: the tank carries on. The server tries again every 5 minutes. If it lasts a day, open the address in `src/server/weather.ts` and see whether the reply changed. A new shape shows in the log as "Bad weather code" or "Bad cloud cover".

**Database down.** Check [Cloudflare's status page](https://www.cloudflarestatus.com/). Check that `database_id` in `wrangler.jsonc` matches the database in the dashboard.

**Broke right after a release.** Roll the code back with `npx wrangler rollback`, then revert the commit on `main` so the next push does not bring it back. A rollback does not undo database changes.

## Rehearse a weather outage (local only)

1. Make the saved reading old: `npx wrangler d1 execute virtual-aquarium --local --command "UPDATE weather SET fetched_at = fetched_at - 1200000, tried_at = tried_at - 1200000"`
2. Start the server with a broken address: `npx wrangler dev --var WEATHER_URL:http://127.0.0.1:9/`
3. Open `http://localhost:5173/api/health`. Expect `degraded` and `saved`, and a new "weather" line in the local error log.
4. Stop it, start it normally, and after 5 minutes expect `ok` again.

### Rehearsal on 25 December 2026 (run by the AI agent)

With the broken address the reply was `degraded` / `saved`, the tank kept its last sky and the log recorded "Network connection lost." After restoring the address it was `ok` / `live`. The 5-minute wait was skipped by editing the local database.
