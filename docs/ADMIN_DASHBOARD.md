# LISO LAB — Admin workspace

The single internal administration interface is available at **[/admin/](https://linux-software-lab.vercel.app/admin/)**. There is no public developer portal or separate moderation page. The dashboard is marked noindex, and all app-management controls stay hidden until the administrator has authenticated and completed Telegram OTP.

## One workspace, two tabs

The authenticated dashboard contains:
- **Ringkasan sistem** — read-only view of the public catalogue mirror and trusted CI health report.
- **Kelola aplikasi** — internal application intake, private file upload, review queue, and publication-pipeline status.

The public catalogue remains canonical in public/data/software.json. The browser workspace does not write to software_catalog, create public download URLs, edit public pages, or publish a release directly.

## Authentication and authorization

- Admin login is submitted to /api/admin-login. The server verifies Cloudflare Turnstile before sending the credentials to Supabase Auth.
- The returned Supabase access token is then checked against public.lsl_admin_users. Only an active row grants administrator access.
- The dashboard requires the existing Telegram OTP second factor. The OTP verified-session record is bound to the exact Supabase Auth session_id.
- App-management APIs call requireAdmin on the server; they do not trust client-side tabs, URL knowledge, or editable user metadata.
- No public admin registration exists. Bootstrap the first admin through the trusted Supabase Dashboard/SQL Editor process described below.

## Cloudflare protection

Cloudflare Turnstile is used at three sensitive checkpoints:
- admin_login before password authentication;
- admin_otp before sending the Telegram one-time code;
- admin_app_create before an application draft is created.

The server uses Cloudflare Siteverify and checks success, hostname, and expected action. Turnstile tokens are short-lived and single-use. Supabase also provides a server-only rate-limit RPC that limits login attempts and app creation/review operations. The rate-limit keys are SHA-256 digests, not raw email/IP values.

**Cloudflare WAF and edge rate-limiting are not enabled for this site.** The connected Cloudflare account currently returns zero DNS zones, while the production hostname is linux-software-lab.vercel.app (a Vercel-provided hostname, not a zone managed by the connected Cloudflare account). Turnstile can be used on this hostname, but a Cloudflare proxy/WAF policy requires a custom domain managed and proxied through Cloudflare. Do not describe the website as WAF-protected until that domain routing is actually configured and verified.

## Application intake and private storage

Applications are created from the Kelola aplikasi tab after administrator authentication and Telegram OTP.

1. The API validates metadata, source URL, licence, supported platforms, version/channel, and Cloudflare Turnstile.
2. A maintainer profile, submission draft, initial release, and audit events are written by a server-side service-role API.
3. Files are uploaded to the private lsl-submission-quarantine bucket under an owner/submission/release UUID path. The bucket limit is 50 MiB per file.
4. The server verifies that each uploaded object exists in the expected private path, reads its actual Storage size metadata, and adds an artefact record.
5. The internal approval step requires at least one package or source archive for every release. It changes the record to approved, which means **approved for the controlled publication pipeline**, not publicly released.

The admin panel may also review legacy submissions that were created before the public developer portal was removed. There is no remaining public developer registration flow or standalone moderation page.

## Publication boundary

A submission marked approved still requires a reviewed source change through a GitHub pull request (PR), CI, isolated build and install tests, checksum/provenance evidence, and catalogue synchronisation before it can appear publicly. The current admin app API deliberately does not mutate public/data/software.json, software_catalog, generated distribution indexes, or public asset storage.

Do not run untrusted application packages on the Vercel host. Build/test work belongs in isolated CI runners. The private quarantine bucket must never be made public.

## Supabase rate limiting

The migration 20261231014641_add_admin_cloudflare_security_rate_limits adds:
- lsl_security_rate_limits, protected by RLS and inaccessible to anon/authenticated clients;
- consume_lsl_rate_limit(text, integer, integer), executable only by service_role.

Server routes call this atomic RPC for login, draft creation, approval, and moderation. The stored key is a SHA-256 digest. This control is API-side rate limiting in Supabase, not Cloudflare WAF rate limiting.

## Administrator provisioning

1. In Supabase Dashboard → Authentication → Users, confirm the intended maintainer Auth user exists and copy its UUID.
2. Check the trusted admin registry in SQL Editor:

   ```sql
   SELECT user_id, active, note, created_at
   FROM public.lsl_admin_users
   WHERE user_id = 'REPLACE_WITH_AUTH_USER_UUID'::uuid;
   ```

3. Ensure active is true and the account completes the Telegram linking/OTP flow.
4. Test a normal authenticated account with no active admin row; it must be denied access.
5. Revoke administrator access by setting the relevant registry row's active to false.

Never create an anonymous policy that lets users insert or update lsl_admin_users. Never authorize from client-editable user_metadata.

## Secrets and session security

- The browser receives only the Supabase publishable key and Cloudflare Turnstile site key. The service/secret key and Turnstile secret stay server-side.
- The browser session has a seven-day client reauthentication cutoff, but this is not a substitute for server-enforced session lifetime.
- The latest Supabase Security Advisor check found **Leaked Password Protection Disabled**. Enable this in Supabase Auth password/security settings and verify the warning clears.
- Dashboard noindex and robots rules are not access controls. Server authentication, Telegram OTP, database RLS, and API checks are the authorization boundary.

## Verification

From the repository root:

```bash
node --check public/assets/js/admin.js
node --check public/assets/js/admin-apps.js
node --check api/admin-login.js
node --check api/admin-apps.js
python scripts/check_site_links.py
python -m unittest discover -s tests -v
node --test tests/test_catalog_contract.cjs tests/test_catalog_search.cjs tests/test_developer_platform.cjs
```
