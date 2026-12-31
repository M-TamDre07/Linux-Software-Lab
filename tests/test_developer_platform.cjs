'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = (relative) => fs.readFileSync(path.join(root, relative), 'utf8');

test('submission metadata remains private and Storage quarantine stays bounded', () => {
  const sql = read('supabase/migrations/20261231011656_create_developer_submission_platform.sql');
  assert.match(sql, /lsl-submission-quarantine/);
  assert.match(sql, /false,\s*52428800/);
  assert.match(sql, /enable row level security/i);
  assert.match(sql, /from anon, authenticated/i);
  assert.match(sql, /storage\.foldername\(name\)/);
});

test('rate-limit RPC is restricted to the backend service role', () => {
  const sql = read('supabase/migrations/20261231014641_add_admin_cloudflare_security_rate_limits.sql');
  assert.match(sql, /lsl_security_rate_limits/);
  assert.match(sql, /enable row level security/i);
  assert.match(sql, /revoke all on public\.lsl_security_rate_limits from anon, authenticated/i);
  assert.match(sql, /consume_lsl_rate_limit/);
  assert.match(sql, /revoke all on function public\.consume_lsl_rate_limit[\s\S]*from public, anon, authenticated/i);
  assert.match(sql, /grant execute on function public\.consume_lsl_rate_limit[\s\S]*to service_role/i);
});

test('admin login uses server-side Turnstile validation and rate limits', () => {
  const login = read('api/admin-login.js');
  const security = read('api/_lib/admin-security.js');
  const turnstile = read('api/_lib/turnstile.js');
  assert.match(login, /verifyTurnstile\(body\.turnstileToken, req, 'admin_login'\)/);
  assert.match(login, /consumeRateLimit/);
  assert.match(login, /auth\/v1\/token\?grant_type=password/);
  assert.match(security, /consume_lsl_rate_limit/);
  assert.match(security, /createHash\('sha256'\)/);
  assert.match(turnstile, /challenges\.cloudflare\.com\/turnstile\/v0\/siteverify/);
  assert.match(turnstile, /result\.success\s*!==\s*true/);
  assert.match(turnstile, /result\.hostname/);
  assert.match(turnstile, /result\.action/);
});

test('admin app API requires admin and Telegram OTP and never publishes directly', () => {
  const api = read('api/admin-apps.js');
  const helper = read('api/_lib/developer-platform.js');
  assert.match(api, /P\.requireAdmin\(req, config\)/);
  assert.match(api, /verifyTurnstile\(body\.turnstileToken, req, 'admin_app_create'\)/);
  assert.match(api, /consumeRateLimit/);
  assert.match(api, /storage\/v1\/object\/list/);
  assert.match(api, /verification_status: 'quarantined'/);
  assert.match(api, /awaiting_catalog_pull_request_and_ci/);
  assert.match(api, /lsl_submission_review_events/);
  assert.match(helper, /lsl_admin_otp_verified_sessions/);
  assert.doesNotMatch(api, /rest\/v1\/software_catalog/);
  assert.doesNotMatch(api, /rest\/v1\/catalog_quality/);
});

test('application management is part of the one noindex admin workspace', () => {
  const html = read('public/admin/index.html');
  const adminJs = read('public/assets/js/admin.js');
  const appsJs = read('public/assets/js/admin-apps.js');
  assert.match(html, /name="robots" content="noindex,nofollow,noarchive"/);
  assert.match(html, /id="adminAppsPanel"/);
  assert.match(html, /data-admin-view="apps"/);
  assert.match(html, /admin-apps\.js/);
  assert.doesNotMatch(html, /admin\/submissions\.html/);
  assert.doesNotMatch(html, /developer\//);
  assert.match(adminJs, /\/api\/admin-login/);
  assert.match(adminJs, /lsl-admin-authenticated/);
  assert.match(adminJs, /lsl-admin-unauthenticated/);
  assert.match(appsJs, /lsl-admin-authenticated/);
  assert.match(appsJs, /lsl-admin-unauthenticated/);
  assert.match(appsJs, /lsl-submission-quarantine/);
  assert.doesNotMatch(appsJs, /\/api\/developer-submissions/);
});

test('separate public developer and moderation pages and endpoints no longer exist', () => {
  const removed = [
    'public/developer/index.html',
    'public/admin/submissions.html',
    'api/developer-submissions.js',
    'api/admin-submissions.js'
  ];
  for (const relative of removed) assert.equal(fs.existsSync(path.join(root, relative)), false, relative);
});

test('Cloudflare WAF is not falsely represented as enabled without a managed zone', () => {
  const docs = read('docs/ADMIN_DASHBOARD.md');
  assert.match(docs, /Cloudflare WAF/);
  assert.match(docs, /zero DNS zones/i);
  assert.match(docs, /linux-software-lab\.vercel\.app/);
});
