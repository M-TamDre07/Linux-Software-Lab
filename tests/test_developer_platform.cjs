'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
test('submission schema and private Storage quarantine are bounded',()=>{
 const sql=fs.readFileSync(path.join(root,'supabase/migrations/20261231011656_create_developer_submission_platform.sql'),'utf8');
 assert.match(sql,/lsl-submission-quarantine/);
 assert.match(sql,/false,\s*52428800/);
 assert.match(sql,/enable row level security/i);
 assert.match(sql,/from anon, authenticated/i);
 assert.match(sql,/storage\.foldername\(name\)/);
});
test('developer API verifies Auth, Turnstile and Storage metadata',()=>{
 const api=fs.readFileSync(path.join(root,'api/developer-submissions.js'),'utf8');
 const helper=fs.readFileSync(path.join(root,'api/_lib/developer-platform.js'),'utf8');
 assert.match(api,/verifyTurnstile\(b\.turnstileToken,req,'developer_submit'\)/);
 assert.match(api,/storage\/v1\/object\/list/);
 assert.match(api,/verification_status:'quarantined'/);
 assert.match(helper,/auth\/v1\/user/);
 assert.match(helper,/lsl_admin_otp_verified_sessions/);
 assert.doesNotMatch(api,/rest\/v1\/software_catalog/);
});
test('moderator approval does not publish the public catalogue',()=>{
 const api=fs.readFileSync(path.join(root,'api/admin-submissions.js'),'utf8');
 assert.match(api,/requireAdmin/);
 assert.match(api,/lsl_submission_review_events/);
 assert.match(api,/awaiting_catalog_pull_request_and_ci/);
 assert.doesNotMatch(api,/rest\/v1\/software_catalog/);
});
test('developer and moderation pages are excluded from indexing',()=>{
 const dev=fs.readFileSync(path.join(root,'public/developer/index.html'),'utf8');
 const admin=fs.readFileSync(path.join(root,'public/admin/submissions.html'),'utf8');
 assert.match(dev,/<meta name="robots" content="noindex,nofollow">/);
 assert.match(admin,/<meta name="robots" content="noindex,nofollow">/);
});
