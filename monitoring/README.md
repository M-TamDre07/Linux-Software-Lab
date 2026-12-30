# Cross-site monitor — Tama Andrea Studio × LISO LAB

This Cloudflare Worker checks both production websites and their public data endpoints on a five-minute schedule. It sends Telegram alerts when a target fails two consecutive checks and when a previously failing target recovers.

## Monitored endpoints

- Tama Andrea Studio: https://tamaandrea.vercel.app/
- LISO LAB: https://linux-software-lab.vercel.app/
- Tama public profile API: https://tamaandrea.vercel.app/api/ecosystem?view=profile
- LISO software catalogue JSON: https://linux-software-lab.vercel.app/data/software.json

The Worker performs outbound Telegram notifications only. It does not replace or modify the existing LISO Telegram webhook used for admin-account pairing and OTP.

## Deploy

Run from this directory using Wrangler:

1. Create the KV namespace:
   `npx wrangler kv namespace create MONITOR_STATE`
2. Copy the returned namespace ID into `wrangler.toml`, replacing `REPLACE_WITH_CREATED_KV_NAMESPACE_ID`.
3. Configure Telegram secrets without putting them in source control:
   `npx wrangler secret put TELEGRAM_BOT_TOKEN`
   `npx wrangler secret put TELEGRAM_CHAT_ID`
4. Deploy:
   `npx wrangler deploy`

Use a dedicated monitoring bot where practical. The bot must be able to send a direct message to the chosen chat; open the bot and send `/start` first for a private chat. Never commit the bot token or chat ID to Git.

The scheduled trigger runs every five minutes. The Worker exposes `GET /status` for the most recent health snapshot. The first scheduled run establishes a baseline; the alert is sent after two consecutive failed checks, to reduce false positives caused by brief network errors.

## Operational notes

- This is scheduled monitoring, not a permanently running process. Cloudflare Cron Triggers invoke the Worker every five minutes.
- Telegram delivery requires both secrets to be configured and the bot to be allowed to message the destination.
- The status endpoint is read-only and does not expose tokens or secret configuration.
- If the monitor's KV namespace is missing, scheduled checks fail rather than silently report healthy.
