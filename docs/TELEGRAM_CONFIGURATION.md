# LISO LAB Telegram integration

LISO LAB keeps its administrator authentication separate from Tama Andrea Studio. The LISO bot handles account pairing, private OTP delivery, and cross-site health notifications.

- **Telegram group ID:** `-1004361361948`
- **Telegram bot ID:** `8258093251`
- **Bot API token:** stored only as the server-side Vercel environment variable `TELEGRAM_BOT_TOKEN`.

## Administrator authentication

1. Sign in with an account already registered in Supabase Auth and enabled in `lsl_admin_users`.
2. Link the Telegram account through the private bot conversation. The server checks group membership before accepting the link.
3. Complete Cloudflare Turnstile in the OTP panel.
4. Request a short-lived, single-use OTP. The bot sends it to the linked private Telegram chat.
5. The server verifies the OTP and current Supabase session before granting dashboard access.

Do not place the bot token, Supabase service key, Turnstile secret, or cron secret in browser code, public database rows, Git commits, or chat messages.

## Cross-platform site monitoring

The LISO Vercel schedule invokes `/api/site-monitor` every 15 minutes. The endpoint requires the production `CRON_SECRET` bearer token and checks these public home pages:

- `https://linux-software-lab.vercel.app/`
- `https://tamaandrea.vercel.app/`

Only status, HTTP code, response time, and a short diagnostic code are stored in the private Supabase health tables. The bot sends a Telegram group notification when a site goes down or recovers.

Administrators in the configured Telegram group can send `/status@botusername` for an on-demand live check. The command is restricted to group administrators. This is scheduled health checking, not continuous second-by-second observability; Vercel schedules are best-effort and can be delayed.

## Separation and incident response

1. Keep the LISO bot token and group ID isolated from separate Tama Andrea Studio Telegram credentials.
2. Never copy either site's admin password, OTP, Supabase service key, or Turnstile secret between frontend bundles.
3. If an earlier Git commit exposed a credential, rotate the credential at its provider even after rewriting Git history.
4. After a forced history rewrite, collaborators should delete old local clones and clone the repository again.
