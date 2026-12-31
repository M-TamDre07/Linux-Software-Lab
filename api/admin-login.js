'use strict';

const P = require('./_lib/developer-platform');
const { consumeRateLimit, requestFingerprint } = require('./_lib/admin-security');

async function authenticate(config, email, password) {
  let response;
  try {
    response = await fetch(config.url + '/auth/v1/token?grant_type=password', {
      method: 'POST',
      headers: {
        apikey: config.publishable,
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify({ email, password }),
      cache: 'no-store',
      signal: AbortSignal.timeout(10000)
    });
  } catch (_) {
    const error = new Error('AUTH_SERVICE_UNAVAILABLE');
    error.statusCode = 503;
    throw error;
  }
  let result;
  try { result = await response.json(); }
  catch (_) {
    const error = new Error('AUTH_RESPONSE_INVALID');
    error.statusCode = 502;
    throw error;
  }
  if (!response.ok) {
    const error = new Error('LOGIN_REJECTED');
    error.statusCode = response.status === 429 ? 429 : 401;
    throw error;
  }
  const expiresIn = Number(result && result.expires_in);
  if (!result || typeof result.access_token !== 'string' || !result.access_token ||
      typeof result.refresh_token !== 'string' || !result.refresh_token ||
      !result.user || typeof result.user.id !== 'string' ||
      !Number.isFinite(expiresIn) || expiresIn <= 0) {
    const error = new Error('AUTH_RESPONSE_INVALID');
    error.statusCode = 502;
    throw error;
  }
  return result;
}

module.exports = async function adminLoginHandler(req, res) {
  if (!P.cors(req, res)) return P.json(res, 403, { error: 'ORIGIN_NOT_ALLOWED' });
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    return P.json(res, 405, { error: 'METHOD_NOT_ALLOWED' });
  }
  const config = P.getConfig();
  if (!config) return P.json(res, 503, { error: 'ADMIN_LOGIN_NOT_CONFIGURED' });

  try {
    const body = P.bodyOf(req, 8000);
    const email = P.clean(body.email, 254).toLowerCase();
    const password = String(body.password || '');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        password.length < 6 || password.length > 1024) {
      const error = new Error('LOGIN_FIELDS_INVALID');
      error.statusCode = 400;
      throw error;
    }

    await P.verifyTurnstile(body.turnstileToken, req, 'admin_login');
    const allowed = await consumeRateLimit(
      config,
      'admin-login:' + email + ':' + requestFingerprint(req),
      8,
      900
    );
    if (!allowed) {
      const error = new Error('LOGIN_RATE_LIMITED');
      error.statusCode = 429;
      throw error;
    }

    const result = await authenticate(config, email, password);
    return P.json(res, 200, {
      access_token: result.access_token,
      refresh_token: result.refresh_token,
      expires_in: result.expires_in,
      user: { id: result.user.id, email: result.user.email || email }
    });
  } catch (error) {
    return P.fail(res, error, 'ADMIN_LOGIN');
  }
};
