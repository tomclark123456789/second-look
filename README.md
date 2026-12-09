# Second Look — stage 2

The full Second Look app (AI trade review, chart mark-up, journal, lot size calculator
with live rates, checklist, Learn) running on your own site.

## Files
- `index.html` — the app
- `api/review.js` — sends screenshots to Claude using YOUR Anthropic API key (kept on the server)
- `api/rates.js` — live exchange rates for the lot size calculator
- `package.json`

## Settings (Vercel → your project → Settings → Environment Variables)
| Name | Needed? | What it does |
|---|---|---|
| `ANTHROPIC_API_KEY` | Yes | Your key from console.anthropic.com |
| `ACCESS_CODE` | Recommended | Visitors must type this code before the AI runs, so strangers can't use up your credit |
| `HOURLY_LIMIT` | Optional | Max AI reviews per visitor per hour (default 20) |
| `ANTHROPIC_MODEL` | Optional | Defaults to `claude-sonnet-5-5` |

After adding or changing a variable, redeploy (Deployments → ⋯ → Redeploy).

## Storage
Journal, checklist and Learn progress are saved in the visitor's browser for now.
Stage 3 adds accounts so they follow the user across devices.
