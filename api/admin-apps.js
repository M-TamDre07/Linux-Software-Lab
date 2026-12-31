'use strict';

const P = require('./_lib/developer-platform');
const { consumeRateLimit } = require('./_lib/admin-security');

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const VERSION = /^[A-Za-z0-9][A-Za-z0-9.+_-]{0,63}$/;
const TYPES = new Set(['desktop', 'web', 'cli', 'library', 'extension']);
const CHANNELS = new Set(['alpha', 'beta', 'stable']);
const PLATFORMS = new Set(['Debian', 'Ubuntu', 'Linux Mint', 'Fedora', 'Arch Linux', 'openSUSE', 'Flatpak', 'AppImage', 'Other Linux']);
const ARCHITECTURES = new Set(['all', 'x86_64', 'aarch64', 'armv7l', 'i686', 'noarch']);
const ARTIFACT_KINDS = new Set(['package', 'source_archive', 'screenshot', 'documentation']);

function cleanSlug(value) {
  return P.clean(value, 110).toLowerCase().normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64);
}
function safeFileName(value) {
  return P.clean(value, 180).split(/[\\/]/).pop().replace(/[^A-Za-z0-9._+-]/g, '_');
}
function formatFromName(value) {
  const name = String(value || '').toLowerCase();
  if (name.endsWith('.deb')) return 'deb';
  if (name.endsWith('.rpm')) return 'rpm';
  if (name.endsWith('.appimage')) return 'appimage';
  if (name.endsWith('.flatpak')) return 'flatpak';
  if (name.endsWith('.whl')) return 'wheel';
  if (/\.(zip|tar\.gz|tar\.xz|tar\.zst)$/.test(name)) return 'source';
  if (/\.(png|jpg|jpeg|webp)$/.test(name)) return 'image';
  if (name.endsWith('.pdf')) return 'pdf';
  return '';
}

async function createMaintainerProfile(config, userId) {
  const rows = await P.supabase(config, '/rest/v1/lsl_developer_profiles?on_conflict=id', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
    body: [{
      id: userId,
      display_name: 'LISO LAB Maintainer',
      organization_name: 'LISO LAB',
      website_url: 'https://linux-software-lab.vercel.app/',
      public_email: '',
      bio: 'Internal application submissions maintained by LISO LAB.',
      status: 'active',
      updated_at: new Date().toISOString()
    }]
  });
  if (!Array.isArray(rows) || rows.length !== 1) {
    const error = new Error('MAINTAINER_PROFILE_FAILED');
    error.statusCode = 502;
    throw error;
  }
  return rows[0];
}

async function createDraft(config, who, body, req) {
  await P.verifyTurnstile(body.turnstileToken, req, 'admin_app_create');
  const permitted = await consumeRateLimit(config, 'admin-app-create:' + who.userId, 8, 3600);
  if (!permitted) {
    const error = new Error('APP_CREATE_RATE_LIMITED');
    error.statusCode = 429;
    throw error;
  }

  const name = P.clean(body.name, 100);
  const slug = cleanSlug(body.slug || name);
  const tagline = P.clean(body.tagline, 220);
  const summary = P.clean(body.summary, 320);
  const description = P.clean(body.description, 10000);
  const category = P.clean(body.category, 60);
  const appType = String(body.appType || '');
  const license = P.clean(body.licenseIdentifier, 64);
  const sourceUrl = P.clean(body.sourceUrl, 500);
  const homepageUrl = P.clean(body.homepageUrl, 500);
  const version = P.clean(body.version, 64);
  const channel = String(body.channel || 'alpha');
  const sourceRevision = P.clean(body.sourceRevision, 64).toLowerCase();
  const platforms = Array.isArray(body.platforms)
    ? [...new Set(body.platforms.map(value => P.clean(value, 40)).filter(value => PLATFORMS.has(value)))]
    : [];

  if (!SLUG.test(slug) || name.length < 2 || tagline.length < 8 ||
      summary.length < 20 || description.length < 40 || category.length < 2 ||
      !TYPES.has(appType) || license.length < 2 || !P.https(sourceUrl, true) ||
      !P.https(homepageUrl, false) || !VERSION.test(version) ||
      !CHANNELS.has(channel) || (sourceRevision && !/^[a-f0-9]{7,64}$/.test(sourceRevision)) ||
      platforms.length < 1) {
    const error = new Error('APP_FIELDS_INVALID');
    error.statusCode = 400;
    throw error;
  }

  await createMaintainerProfile(config, who.userId);
  const now = new Date().toISOString();
  const submissions = await P.supabase(config, '/rest/v1/lsl_app_submissions', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: [{
      developer_id: who.userId,
      slug,
      name,
      tagline,
      summary,
      description,
      category,
      app_type: appType,
      license_identifier: license,
      source_url: sourceUrl,
      homepage_url: homepageUrl,
      platforms,
      workflow_status: 'draft',
      developer_note: 'Created from the internal LISO LAB admin workspace.',
      created_at: now,
      updated_at: now
    }]
  });
  if (!Array.isArray(submissions) || submissions.length !== 1) {
    const error = new Error('APP_DRAFT_CREATE_FAILED');
    error.statusCode = 409;
    throw error;
  }

  const submission = submissions[0];
  try {
    const releases = await P.supabase(config, '/rest/v1/lsl_submission_releases', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: [{
        submission_id: submission.id,
        developer_id: who.userId,
        version,
        release_channel: channel,
        release_notes: P.clean(body.releaseNotes, 8000),
        source_revision: sourceRevision,
        workflow_status: 'draft',
        created_at: now,
        updated_at: now
      }]
    });
    if (!Array.isArray(releases) || releases.length !== 1) {
      const error = new Error('APP_RELEASE_CREATE_FAILED');
      error.statusCode = 409;
      throw error;
    }
    await P.supabase(config, '/rest/v1/lsl_submission_review_events', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: [{
        submission_id: submission.id,
        actor_id: who.userId,
        event_type: 'draft_created',
        from_status: '',
        to_status: 'draft',
        note: 'Created by an authenticated LISO LAB administrator.'
      }, {
        submission_id: submission.id,
        release_id: releases[0].id,
        actor_id: who.userId,
        event_type: 'release_created',
        from_status: '',
        to_status: 'draft',
        note: 'Initial release metadata created in the admin workspace.'
      }]
    });
    return { submission, release: releases[0] };
  } catch (error) {
    try {
      await P.supabase(config,
        '/rest/v1/lsl_app_submissions?id=eq.' + encodeURIComponent(submission.id),
        { method: 'DELETE', headers: { Prefer: 'return=minimal' } }
      );
    } catch (_) {}
    throw error;
  }
}

async function attachArtifact(config, who, body) {
  const submissionId = String(body.submissionId || '');
  const releaseId = String(body.releaseId || '');
  if (!P.UUID.test(submissionId) || !P.UUID.test(releaseId)) {
    const error = new Error('APP_ARTIFACT_REFERENCE_INVALID');
    error.statusCode = 400;
    throw error;
  }

  const submissionRows = await P.supabase(config,
    '/rest/v1/lsl_app_submissions?select=id,developer_id,workflow_status&id=eq.' +
      encodeURIComponent(submissionId) + '&developer_id=eq.' + encodeURIComponent(who.userId) + '&limit=1'
  );
  const submission = Array.isArray(submissionRows) ? submissionRows[0] : null;
  if (!submission || submission.workflow_status !== 'draft') {
    const error = new Error('APP_DRAFT_NOT_FOUND');
    error.statusCode = 404;
    throw error;
  }

  const releases = await P.supabase(config,
    '/rest/v1/lsl_submission_releases?select=id,submission_id,workflow_status&id=eq.' +
      encodeURIComponent(releaseId) + '&submission_id=eq.' + encodeURIComponent(submissionId) +
      '&developer_id=eq.' + encodeURIComponent(who.userId) + '&limit=1'
  );
  if (!Array.isArray(releases) || !releases[0] || releases[0].workflow_status !== 'draft') {
    const error = new Error('APP_RELEASE_NOT_FOUND');
    error.statusCode = 404;
    throw error;
  }

  const fileName = safeFileName(body.fileName);
  const format = formatFromName(fileName);
  const kind = String(body.artifactKind || 'package');
  const architecture = String(body.architecture || 'all');
  const folder = who.userId + '/' + submissionId + '/' + releaseId + '/';
  const objectPath = folder + fileName;

  if (!fileName || !format || !ARTIFACT_KINDS.has(kind) ||
      !ARCHITECTURES.has(architecture) || String(body.objectPath || '') !== objectPath ||
      objectPath.includes('..') ||
      (kind === 'package' && !['deb', 'rpm', 'appimage', 'flatpak'].includes(format)) ||
      (kind === 'source_archive' && !['source', 'wheel'].includes(format)) ||
      (['screenshot', 'documentation'].includes(kind) && !['image', 'pdf'].includes(format))) {
    const error = new Error('APP_ARTIFACT_FIELDS_INVALID');
    error.statusCode = 400;
    throw error;
  }

  const objects = await P.supabase(config, '/storage/v1/object/list/' + P.BUCKET, {
    method: 'POST',
    body: { prefix: folder, limit: 100, offset: 0, sortBy: { column: 'name', order: 'asc' } }
  });
  const object = Array.isArray(objects) ? objects.find(row => row && row.name === fileName) : null;
  if (!object) {
    const error = new Error('APP_QUARANTINE_OBJECT_NOT_FOUND');
    error.statusCode = 409;
    throw error;
  }

  const actualSize = Number(object.metadata && object.metadata.size || object.size || 0);
  const actualOwner = String(object.owner || object.owner_id || '');
  if (!Number.isSafeInteger(actualSize) || actualSize < 1 || actualSize > P.MAX_FILE_BYTES ||
      (actualOwner && actualOwner !== who.userId)) {
    const error = new Error('APP_QUARANTINE_OBJECT_INVALID');
    error.statusCode = 409;
    throw error;
  }
  const artifacts = await P.supabase(config, '/rest/v1/lsl_submission_artifacts', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: [{
      submission_id: submissionId,
      release_id: releaseId,
      developer_id: who.userId,
      artifact_kind: kind,
      package_format: format,
      architecture,
      file_name: fileName,
      object_path: objectPath,
      reported_mime_type: P.clean(body.mimeType || 'application/octet-stream', 120),
      reported_size_bytes: actualSize,
      verification_status: 'quarantined'
    }]
  });
  if (!Array.isArray(artifacts) || artifacts.length !== 1) {
    const error = new Error('APP_ARTIFACT_REGISTER_FAILED');
    error.statusCode = 409;
    throw error;
  }
  await P.supabase(config, '/rest/v1/lsl_submission_review_events', {
    method: 'POST',
    headers: { Prefer: 'return=minimal' },
    body: [{
      submission_id: submissionId,
      release_id: releaseId,
      actor_id: who.userId,
      event_type: 'artifact_attached',
      from_status: '',
      to_status: 'quarantined',
      note: 'Internal admin upload: ' + fileName
    }]
  });
  return artifacts[0];
}

async function approveForPublicationPipeline(config, who, body) {
  const permitted = await consumeRateLimit(config, 'admin-app-submit:' + who.userId, 12, 3600);
  if (!permitted) {
    const error = new Error('APP_SUBMIT_RATE_LIMITED');
    error.statusCode = 429;
    throw error;
  }

  const id = String(body.submissionId || '');
  if (!P.UUID.test(id)) {
    const error = new Error('APP_SUBMISSION_ID_INVALID');
    error.statusCode = 400;
    throw error;
  }
  const rows = await P.supabase(config,
    '/rest/v1/lsl_app_submissions?select=id,developer_id,workflow_status&id=eq.' +
      encodeURIComponent(id) + '&developer_id=eq.' + encodeURIComponent(who.userId) + '&limit=1'
  );
  const submission = Array.isArray(rows) ? rows[0] : null;
  if (!submission || submission.workflow_status !== 'draft') {
    const error = new Error('APP_DRAFT_NOT_SUBMITTABLE');
    error.statusCode = 409;
    throw error;
  }

  const [releases, artifacts] = await Promise.all([
    P.supabase(config, '/rest/v1/lsl_submission_releases?select=id,workflow_status&submission_id=eq.' +
      encodeURIComponent(id) + '&developer_id=eq.' + encodeURIComponent(who.userId)),
    P.supabase(config, '/rest/v1/lsl_submission_artifacts?select=id,release_id,artifact_kind,verification_status&submission_id=eq.' +
      encodeURIComponent(id) + '&developer_id=eq.' + encodeURIComponent(who.userId))
  ]);
  const hasRequiredFiles = Array.isArray(releases) && releases.length > 0 &&
    releases.every(release => Array.isArray(artifacts) && artifacts.some(file =>
      file.release_id === release.id &&
      ['package', 'source_archive'].includes(file.artifact_kind) &&
      file.verification_status === 'quarantined'
    ));
  if (!hasRequiredFiles) {
    const error = new Error('APP_PACKAGE_OR_SOURCE_REQUIRED');
    error.statusCode = 409;
    throw error;
  }

  const now = new Date().toISOString();
  const updated = await P.supabase(config,
    '/rest/v1/lsl_app_submissions?id=eq.' + encodeURIComponent(id) +
      '&developer_id=eq.' + encodeURIComponent(who.userId) + '&workflow_status=eq.draft',
    {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: {
        workflow_status: 'approved',
        submitted_at: now,
        reviewed_at: now,
        reviewed_by: who.userId,
        review_note: 'Curated by an authenticated LISO LAB administrator. Awaiting pull request, CI, package verification, and catalogue sync.',
        updated_at: now
      }
    }
  );
  if (!Array.isArray(updated) || updated.length !== 1) {
    const error = new Error('APP_PIPELINE_APPROVAL_CONFLICT');
    error.statusCode = 409;
    throw error;
  }
  await P.supabase(config, '/rest/v1/lsl_submission_releases?submission_id=eq.' +
    encodeURIComponent(id) + '&developer_id=eq.' + encodeURIComponent(who.userId),
    { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: { workflow_status: 'approved', submitted_at: now, updated_at: now } }
  );
  await P.supabase(config, '/rest/v1/lsl_submission_review_events', {
    method: 'POST',
    headers: { Prefer: 'return=minimal' },
    body: [{
      submission_id: id, actor_id: who.userId,
      event_type: 'submitted', from_status: 'draft', to_status: 'submitted',
      note: 'Internally prepared by LISO LAB for the controlled publication pipeline.'
    }, {
      submission_id: id, actor_id: who.userId,
      event_type: 'approved', from_status: 'submitted', to_status: 'approved',
      note: 'Internal maintainer approval. Not publicly released.'
    }]
  });
  return { approved: true, submissionId: id, publication: 'awaiting_catalog_pull_request_and_ci' };
}

async function queue(config, status) {
  const valid = ['draft', 'submitted', 'in_review', 'changes_requested', 'approved', 'rejected'];
  const filter = valid.includes(status)
    ? 'workflow_status=eq.' + encodeURIComponent(status)
    : 'workflow_status=in.(draft,submitted,in_review,changes_requested,approved,rejected)';
  const submissions = await P.supabase(config,
    '/rest/v1/lsl_app_submissions?select=*&' + filter + '&order=submitted_at.desc,created_at.desc&limit=100'
  );
  if (!Array.isArray(submissions) || !submissions.length) return { submissions: [] };

  const ids = submissions.map(row => row.id);
  const developerIds = [...new Set(submissions.map(row => row.developer_id))];
  const [profiles, releases] = await Promise.all([
    P.supabase(config, '/rest/v1/lsl_developer_profiles?select=id,display_name,organization_name,website_url,public_email,status&id=in.(' + developerIds.join(',') + ')'),
    P.supabase(config, '/rest/v1/lsl_submission_releases?select=*&submission_id=in.(' + ids.join(',') + ')&order=created_at.desc')
  ]);
  const releaseIds = Array.isArray(releases) ? releases.map(row => row.id) : [];
  let artifacts = [];
  if (releaseIds.length) {
    artifacts = await P.supabase(config,
      '/rest/v1/lsl_submission_artifacts?select=id,submission_id,release_id,artifact_kind,package_format,architecture,file_name,object_path,reported_size_bytes,reported_mime_type,verification_status,created_at&release_id=in.(' +
      releaseIds.join(',') + ')&order=created_at.desc'
    );
  }

  const artifactGroups = new Map();
  for (const file of Array.isArray(artifacts) ? artifacts : []) {
    let signedUrl = '';
    try {
      const path = file.object_path.split('/').map(encodeURIComponent).join('/');
      const signed = await P.supabase(config,
        '/storage/v1/object/sign/' + P.BUCKET + '/' + path,
        { method: 'POST', body: { expiresIn: 600 } }
      );
      const value = signed && (signed.signedURL || signed.signedUrl);
      if (typeof value === 'string') signedUrl = value.startsWith('http') ? value : config.url + value;
    } catch (_) {}
    if (!artifactGroups.has(file.release_id)) artifactGroups.set(file.release_id, []);
    artifactGroups.get(file.release_id).push({ ...file, signed_url: signedUrl });
  }

  const releaseGroups = new Map();
  for (const release of Array.isArray(releases) ? releases : []) {
    if (!releaseGroups.has(release.submission_id)) releaseGroups.set(release.submission_id, []);
    releaseGroups.get(release.submission_id).push({
      ...release,
      artifacts: artifactGroups.get(release.id) || []
    });
  }
  const profileMap = new Map((Array.isArray(profiles) ? profiles : []).map(row => [row.id, row]));
  return {
    submissions: submissions.map(row => ({
      ...row,
      developer: profileMap.get(row.developer_id) || null,
      releases: releaseGroups.get(row.id) || []
    }))
  };
}

async function review(config, who, body) {
  const permitted = await consumeRateLimit(config, 'admin-app-review:' + who.userId, 60, 3600);
  if (!permitted) {
    const error = new Error('APP_REVIEW_RATE_LIMITED');
    error.statusCode = 429;
    throw error;
  }
  const id = String(body.submissionId || '');
  const decision = String(body.decision || '');
  const note = P.clean(body.note, 4000);
  if (!P.UUID.test(id) ||
      !['in_review', 'changes_requested', 'approved', 'rejected'].includes(decision) ||
      (['changes_requested', 'rejected'].includes(decision) && note.length < 8)) {
    const error = new Error('REVIEW_FIELDS_INVALID');
    error.statusCode = 400;
    throw error;
  }
  const rows = await P.supabase(config,
    '/rest/v1/lsl_app_submissions?select=id,developer_id,workflow_status&id=eq.' +
      encodeURIComponent(id) + '&limit=1'
  );
  const current = Array.isArray(rows) ? rows[0] : null;
  if (!current || !['submitted', 'in_review', 'changes_requested'].includes(current.workflow_status)) {
    const error = new Error('SUBMISSION_NOT_REVIEWABLE');
    error.statusCode = 409;
    throw error;
  }
  const [releases, artifacts] = await Promise.all([
    P.supabase(config, '/rest/v1/lsl_submission_releases?select=id&submission_id=eq.' +
      encodeURIComponent(id) + '&developer_id=eq.' + encodeURIComponent(current.developer_id)),
    P.supabase(config, '/rest/v1/lsl_submission_artifacts?select=id,verification_status&submission_id=eq.' +
      encodeURIComponent(id) + '&developer_id=eq.' + encodeURIComponent(current.developer_id))
  ]);
  if (decision === 'approved' &&
      (!Array.isArray(releases) || !releases.length ||
       !Array.isArray(artifacts) || !artifacts.length ||
       artifacts.some(file => file.verification_status !== 'quarantined'))) {
    const error = new Error('SUBMISSION_EVIDENCE_INCOMPLETE');
    error.statusCode = 409;
    throw error;
  }
  const now = new Date().toISOString();
  const updated = await P.supabase(config,
    '/rest/v1/lsl_app_submissions?id=eq.' + encodeURIComponent(id) +
      '&workflow_status=eq.' + encodeURIComponent(current.workflow_status),
    {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: {
        workflow_status: decision, reviewed_at: now, reviewed_by: who.userId,
        review_note: note, updated_at: now
      }
    }
  );
  if (!Array.isArray(updated) || updated.length !== 1) {
    const error = new Error('REVIEW_CONFLICT');
    error.statusCode = 409;
    throw error;
  }
  await P.supabase(config, '/rest/v1/lsl_submission_releases?submission_id=eq.' +
    encodeURIComponent(id) + '&developer_id=eq.' + encodeURIComponent(current.developer_id),
    { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: { workflow_status: decision, updated_at: now } }
  );
  if (decision === 'approved') {
    await P.supabase(config, '/rest/v1/lsl_developer_profiles?id=eq.' +
      encodeURIComponent(current.developer_id),
      { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: { status: 'active', updated_at: now } }
    );
  }
  await P.supabase(config, '/rest/v1/lsl_submission_review_events', {
    method: 'POST',
    headers: { Prefer: 'return=minimal' },
    body: [{
      submission_id: id, actor_id: who.userId,
      event_type: decision === 'in_review' ? 'review_started' : decision,
      from_status: current.workflow_status, to_status: decision, note
    }]
  });
  return {
    reviewed: true, status: decision,
    publication: decision === 'approved' ? 'awaiting_catalog_pull_request_and_ci' : 'not_published'
  };
}

module.exports = async function adminAppsHandler(req, res) {
  if (!P.cors(req, res)) return P.json(res, 403, { error: 'ORIGIN_NOT_ALLOWED' });
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (!['GET', 'POST'].includes(req.method)) {
    res.setHeader('Allow', 'GET, POST, OPTIONS');
    return P.json(res, 405, { error: 'METHOD_NOT_ALLOWED' });
  }
  const config = P.getConfig();
  if (!config) return P.json(res, 503, { error: 'ADMIN_APPS_NOT_CONFIGURED' });
  try {
    const who = await P.requireAdmin(req, config);
    if (req.method === 'GET') {
      const url = new URL(req.url, 'https://linux-software-lab.vercel.app');
      return P.json(res, 200, await queue(config, url.searchParams.get('status') || ''));
    }
    const body = P.bodyOf(req, 24000);
    const action = String(body.action || '');
    if (action === 'create-draft') return P.json(res, 201, await createDraft(config, who, body, req));
    if (action === 'attach-artifact') return P.json(res, 201, { artifact: await attachArtifact(config, who, body) });
    if (action === 'approve-for-publication') return P.json(res, 200, await approveForPublicationPipeline(config, who, body));
    if (action === 'review') return P.json(res, 200, await review(config, who, body));
    const error = new Error('UNKNOWN_ACTION');
    error.statusCode = 400;
    throw error;
  } catch (error) {
    return P.fail(res, error, 'ADMIN_APPS');
  }
};
