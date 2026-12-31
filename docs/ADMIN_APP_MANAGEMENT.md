# Admin-only application management

LISO LAB exposes one internal application-management interface: /admin/. The earlier public developer portal and separate moderation route have been removed. Legacy URLs redirect to the single admin page.

## What is available

The admin dashboard contains two tabs within the same authenticated session:
- **Ringkasan sistem:** read-only catalogue mirror and CI health summary.
- **Kelola aplikasi:** create an application draft, add release metadata, upload package/source files to quarantine, review old submissions, and approve metadata for the controlled publication pipeline.

No app intake form or submission endpoint is exposed through the public website. The front-end workspace is only shown after admin authentication and Telegram OTP. The API repeats these checks server-side.

## Cloudflare and request security

Cloudflare Turnstile checkpoints:
- admin_login before Supabase password authentication;
- admin_otp before sending Telegram OTP;
- admin_app_create before an application draft is created.

The server verifies the token with Cloudflare Siteverify and validates success, hostname, and expected action. Login and app-management operations also use an atomic Supabase rate-limit RPC. Raw email/IP values are not stored in rate-limit keys.

Cloudflare WAF is not currently active on the Vercel-provided domain. The connected Cloudflare account has no DNS zones, and linux-software-lab.vercel.app is not a zone managed by that account. A Cloudflare-proxied custom domain is required before edge WAF or Cloudflare rate-limiting rules can be deployed.

## Private artefact flow

Files go to the private lsl-submission-quarantine bucket, limited to 50 MiB each. The server verifies the object path and actual Storage metadata, then records the release artefact and an audit event. The bucket is not public, and uploaded packages are never executed by the website.

Approval changes an internal status to approved but does not publish. A reviewed PR, isolated CI build/tests, checksums, provenance, and catalogue synchronisation remain required.

## Database additions

The rate-limit migration is 20261231014641_add_admin_cloudflare_security_rate_limits. It adds a service-role-only RPC and a private table protected by RLS. Application intake continues to use the existing lsl_developer_profiles, lsl_app_submissions, lsl_submission_releases, lsl_submission_artifacts, and lsl_submission_review_events tables, but only the internal admin workspace can create new records.

## Removed entry points

- /developer redirects to /admin/.
- /admin/submissions.html redirects to /admin/.
- The public navigation and public call-to-action no longer link to developer intake.
- The old developer submission and separate admin moderation APIs have been removed.
