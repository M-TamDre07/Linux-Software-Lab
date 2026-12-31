# Developer submissions and moderation

**Status: phase-1 intake and moderation foundation deployed.** This is not yet an automated public app store or release publisher.

## Implemented

- Developer registration and sign-in use Supabase Auth. The server validates the bearer token against Supabase Auth and requires a confirmed email.
- Developers can create a profile, application draft, release version/channel, and attach release files.
- Files upload from the authenticated browser into the private `lsl-submission-quarantine` Storage bucket. Storage RLS requires the first path segment to match the caller's Auth UUID.
- Bucket limit: 50 MiB per file. MIME types are allowlisted. The API checks that uploaded objects exist under the expected owner/submission/release prefix and reads actual Storage size metadata before inserting artifact records.
- Submission metadata tables have RLS enabled and revoke direct table privileges from anon/authenticated roles. Only server-side service-role routes write these rows.
- Cloudflare Turnstile is required when a developer submits a draft for moderation.
- The moderator queue at `/admin/submissions.html` requires an active `lsl_admin_users` row and an unexpired `lsl_admin_otp_verified_sessions` record for the exact Supabase Auth session.
- Review decisions are written to an audit-event table. Approval changes moderation status only; it does not write to the public catalogue.

## Flow

```text
draft -> submitted -> in_review
                      |       |
                      v       v
               changes_requested / rejected
                      |
               resubmit -> submitted -> approved
```

An approved submission returns `awaiting_catalog_pull_request_and_ci`. It still requires maintainer review, source-controlled changes, CI, clean build/install tests, immutable artifact publication, and checksum verification before becoming a public release.

## Private storage path

```text
<auth-user-uuid>/<submission-uuid>/<release-uuid>/<sanitised-file-name>
```

The bucket is private. Developers can read and delete only objects under their own UUID path. Moderators receive signed URLs with a 10-minute expiry only after admin and Telegram checks pass. Never make this bucket public.

## Required server variables

Reuse the existing production configuration:
- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` or `SUPABASE_SECRET_KEY`
- `TURNSTILE_SECRET_KEY`

The browser receives only the Supabase publishable key and Turnstile site key. Secrets stay server-side.

## Limitations / next phase

- Files remain quarantined. The API verifies object existence, size and owner path; it does not yet calculate the final SHA-256 or run malware scanning.
- Isolated package builders, clean distro install tests, signatures/provenance, SBOM, and immutable public release storage remain future phases.
- There is no GitHub App or automatic pull-request creation yet. Approved submissions cannot publish directly from the moderator dashboard.
- `public/data/software.json` remains the canonical catalogue source and `software_catalog` remains a read-only mirror.
- Uploaded application files are never executed on the web server.
