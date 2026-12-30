'use strict';

const { supabaseRequest, sendTelegramMessage } = require('./admin-telegram');

const SITES = [
  { site_key: 'tama-andrea', label: 'Tama Andrea Studio', url: 'https://tamaandrea.vercel.app/', marker: 'Tama Andrea' },
  { site_key: 'linux-software-lab', label: 'Linux Software Lab', url: 'https://linux-software-lab.vercel.app/', marker: 'Linux Software Lab' }
];

async function probeSite(site) {
  const started = Date.now();
  let httpStatus = null;
  try {
    const response = await fetch(site.url, {
      method: 'GET',
      headers: { Accept: 'text/html', 'User-Agent': 'LISO-Site-Monitor/1.0' },
      cache: 'no-store',
      redirect: 'follow',
      signal: AbortSignal.timeout(9000)
    });
    httpStatus = response.status;
    const responseMs = Date.now() - started;
    if (!response.ok) {
      return { site_key: site.site_key, label: site.label, status: 'down', http_status: httpStatus, response_ms: responseMs, detail: 'HTTP_' + httpStatus };
    }
    const contentType = String(response.headers.get('content-type') || '').toLowerCase();
    if (!contentType.includes('text/html')) {
      return { site_key: site.site_key, label: site.label, status: 'down', http_status: httpStatus, response_ms: responseMs, detail: 'NON_HTML_RESPONSE' };
    }
    const html = (await response.text()).slice(0, 600000).toLowerCase();
    if (!html.includes('<html') || !html.includes(site.marker.toLowerCase())) {
      return { site_key: site.site_key, label: site.label, status: 'down', http_status: httpStatus, response_ms: Date.now() - started, detail: 'CONTENT_CHECK_FAILED' };
    }
    return { site_key: site.site_key, label: site.label, status: 'up', http_status: httpStatus, response_ms: responseMs, detail: 'OK' };
  } catch (error) {
    const detail = error && error.name === 'TimeoutError' ? 'TIMEOUT' : 'NETWORK_ERROR';
    return { site_key: site.site_key, label: site.label, status: 'down', http_status: httpStatus, response_ms: Date.now() - started, detail };
  }
}

async function readPreviousState(config, siteKey) {
  const rows = await supabaseRequest(config,
    '/rest/v1/lsl_site_health_state?select=site_key,status,checked_at,http_status,response_ms,detail&site_key=eq.' +
    encodeURIComponent(siteKey) + '&limit=1'
  );
  return Array.isArray(rows) && rows[0] ? rows[0] : null;
}

async function runSiteChecks(config) {
  const checkedAt = new Date().toISOString();
  const probed = await Promise.all(SITES.map(probeSite));
  const results = [];
  for (const result of probed) {
    const previous = await readPreviousState(config, result.site_key);
    const previousStatus = previous ? previous.status : null;
    const state = {
      site_key: result.site_key, status: result.status, checked_at: checkedAt,
      http_status: result.http_status, response_ms: result.response_ms, detail: result.detail
    };
    await supabaseRequest(config, '/rest/v1/lsl_site_health_state?on_conflict=site_key', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: [state]
    });
    if (previousStatus !== result.status) {
      await supabaseRequest(config, '/rest/v1/lsl_site_health_events', {
        method: 'POST', headers: { Prefer: 'return=minimal' },
        body: [{
          site_key: result.site_key, previous_status: previousStatus, current_status: result.status,
          checked_at: checkedAt, http_status: result.http_status, response_ms: result.response_ms, detail: result.detail
        }]
      });
      if (result.status === 'down' || previousStatus === 'down') {
        const emoji = result.status === 'up' ? '🟢' : '🔴';
        const heading = result.status === 'up' ? 'SITE RECOVERED' : 'SITE DOWN';
        const message = emoji + ' ' + heading + '\n' + result.label +
          '\nStatus: ' + result.status.toUpperCase() +
          '\nHTTP: ' + (result.http_status || '—') +
          '\nResponse: ' + result.response_ms + ' ms' +
          '\nChecked: ' + checkedAt +
          '\nDetail: ' + result.detail;
        await sendTelegramMessage(config, config.groupId, message).catch(() => {});
      }
    }
    results.push({ ...result, previous_status: previousStatus, checked_at: checkedAt });
  }
  return results;
}

module.exports = { SITES, probeSite, runSiteChecks };
