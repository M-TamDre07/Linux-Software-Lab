'use strict';

const { getConfig, jsonResponse } = require('./_lib/admin-telegram');
const { runSiteChecks } = require('./_lib/site-monitor');

module.exports = async function siteMonitorHandler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return jsonResponse(res, 405, { error: 'METHOD_NOT_ALLOWED' });
  }
  const secret = String(process.env.CRON_SECRET || '');
  const authorization = String(req.headers.authorization || '');
  if (!secret || authorization !== 'Bearer ' + secret) {
    return jsonResponse(res, 401, { error: 'UNAUTHORIZED' });
  }
  const config = getConfig();
  if (!config) return jsonResponse(res, 503, { error: 'MONITOR_NOT_CONFIGURED' });
  try {
    const results = await runSiteChecks(config);
    return jsonResponse(res, 200, { ok: true, checkedAt: results[0] ? results[0].checked_at : new Date().toISOString(), results });
  } catch (_) {
    return jsonResponse(res, 503, { error: 'MONITOR_TEMPORARILY_UNAVAILABLE' });
  }
};
