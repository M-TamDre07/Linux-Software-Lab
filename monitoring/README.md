# Cross-site monitor — Tama Andrea Studio × LISO LAB

This Cloudflare Worker checks both production websites and their public data endpoints on a five-minute schedule. It sends Telegram alerts when a target fails two consecutive checks and when a previously failing target recovers.

## Monitored endpoints

- Tama Andrea Studio: https://tamaandrea.vercel.app/
- LISO LAB: https://linux-software-lab.vercel.app/
- Tama public profile API: https://tamaandrea.vercel.app/api/ecosystem?view=profile
- LISO software catalogue JSON: https://linux-software-lab.vercel.app/data/software.json

The Worker reports transitions to the authenticated Tama Andrea Studio API endpoint. Tama sends the message using its existing server-side Telegram bot credentials. The Worker never receives the bot token and does not replace or modify the LISO Telegram webhook used for admin-account pairing and OTP.

## Deploy

Run from this directory using Wrangler:

1. Create the KV namespace:
   `npx wrangler kv namespace create MONITOR_STATE`
2. Copy the returned namespace ID into `wrangler.toml`, replacing `REPLACE_WITH_CREATED_KV_NAMESPACE_ID`.
3. Set the plain-text binding `MONITOR_NOTIFY_URL` to `https://tamaandrea.vercel.app/api/site-monitor-alert` in Worker metadata.
4. Configure the `SITE_MONITOR_WEBHOOK_SECRET` Worker secret to exactly match the same secret in the Tama Andrea Studio Vercel project.
5. Deploy the Worker. Never place the Telegram bot token or chat ID in this repository or in Worker bindings.

The scheduled trigger runs every five minutes. The Worker exposes `GET /status` for the most recent health snapshot. The first scheduled run establishes a baseline; the alert is sent after two consecutive failed checks, to reduce false positives caused by brief network errors.

## Operational notes

- This is scheduled monitoring, not a permanently running process. Cloudflare Cron Triggers invoke the Worker every five minutes.
- Telegram delivery requires the shared webhook secret to match and Tama's existing Telegram credentials to be configured.
- The status endpoint is read-only and does not expose tokens or secret configuration.
- If the monitor's KV namespace is missing, scheduled checks fail rather than silently report healthy.
