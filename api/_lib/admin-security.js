'use strict';

const crypto = require('node:crypto');
const P = require('./developer-platform');

function digest(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

async function consumeRateLimit(config, scope, limit, windowSeconds) {
  const result = await P.supabase(config, '/rest/v1/rpc/consume_lsl_rate_limit', {
    method: 'POST',
    body: { p_key: digest(scope), p_limit: limit, p_window_seconds: windowSeconds }
  });
  return result === true;
}

function requestFingerprint(req) {
  const ip = String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || 'unknown')
    .split(',')[0].trim().slice(0, 120);
  return digest(ip);
}

module.exports = { consumeRateLimit, requestFingerprint, digest };
