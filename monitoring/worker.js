const TARGETS = [
  {
    id: 'tama-home',
    label: 'Tama Andrea Studio',
    url: 'https://tamaandrea.vercel.app/',
    expectedText: 'Tama Andrea Studio',
  },
  {
    id: 'liso-home',
    label: 'LISO LAB',
    url: 'https://linux-software-lab.vercel.app/',
    expectedText: 'LISO LAB',
  },
  {
    id: 'tama-profile-api',
    label: 'Tama public profile API',
    url: 'https://tamaandrea.vercel.app/api/ecosystem?view=profile',
    expectedJsonStatus: 'ok',
  },
  {
    id: 'liso-software-catalog',
    label: 'LISO software catalog data',
    url: 'https://linux-software-lab.vercel.app/data/software.json',
    expectedJson: true,
  },
];

const REQUEST_TIMEOUT_MS = 12_000;
const FAILURE_THRESHOLD = 2;
const STATE_PREFIX = 'site-monitor:v1:';

async function probe(target) {
  const startedAt = Date.now();
  try {
    const response = await fetch(target.url, {
      method: 'GET',
      headers: {
        Accept: target.expectedText ? 'text/html' : 'application/json',
        'User-Agent': 'Tama-LISO-Site-Monitor/1.0 (+scheduled-health-check)',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const body = await response.text();
    if (!response.ok) {
      return {
        ok: false,
        statusCode: response.status,
        latencyMs: Date.now() - startedAt,
        error: 'HTTP ' + response.status,
      };
    }
    if (target.expectedText && !body.includes(target.expectedText)) {
      return {
        ok: false,
        statusCode: response.status,
        latencyMs: Date.now() - startedAt,
        error: 'Expected page marker not found',
      };
    }
    if (target.expectedJsonStatus || target.expectedJson) {
      let parsed;
      try {
        parsed = JSON.parse(body);
      } catch (_) {
        return {
          ok: false,
          statusCode: response.status,
          latencyMs: Date.now() - startedAt,
          error: 'Response is not valid JSON',
        };
      }
      if (target.expectedJsonStatus && parsed.status !== target.expectedJsonStatus) {
        return {
          ok: false,
          statusCode: response.status,
          latencyMs: Date.now() - startedAt,
          error: 'API health status is not ok',
        };
      }
    }
    return {
      ok: true,
      statusCode: response.status,
      latencyMs: Date.now() - startedAt,
      checkedAt: new Date().toISOString(),
    };
  } catch (error) {
    return {
      ok: false,
      latencyMs: Date.now() - startedAt,
      error: error && error.name === 'TimeoutError' ? 'Request timed out' : 'Network or fetch error',
    };
  }
}

async function sendMonitorAlert(env, target, transition) {
  const notifyUrl = String(env.MONITOR_NOTIFY_URL || '').trim();
  const secret = String(env.SITE_MONITOR_WEBHOOK_SECRET || '').trim();
  if (!notifyUrl || !secret) {
    console.error('Monitor notification relay is not configured.');
    return false;
  }
  const result = transition.result || {};
  const response = await fetch(notifyUrl, {
    method: 'POST',
    headers: {
      'Authorization': 'Bearer ' + secret,
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    },
    body: JSON.stringify({
      event: transition.state,
      targetId: target.id,
      url: target.url,
      statusCode: result.statusCode || null,
      latencyMs: result.latencyMs || null,
      error: result.error || '',
      checkedAt: new Date().toISOString(),
    }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload || payload.status !== 'ok' || payload.delivered !== true) {
    console.error('Tama Telegram relay did not confirm delivery. HTTP', response.status);
    return false;
  }
  return true;
}

async function runChecks(env) {
  if (!env.MONITOR_STATE) throw new Error('MONITOR_STATE KV binding is missing.');
  const now = new Date().toISOString();
  const checks = await Promise.all(TARGETS.map(async (target) => ({
    target,
    result: await probe(target),
  })));
  const transitions = [];
  const current = [];

  for (const { target, result } of checks) {
    const key = STATE_PREFIX + target.id;
    const previous = await env.MONITOR_STATE.get(key, 'json');
    const previousFailures = previous && Number.isInteger(previous.consecutiveFailures)
      ? previous.consecutiveFailures : 0;
    const failures = result.ok ? 0 : previousFailures + 1;
    const wasDown = Boolean(previous && previous.state === 'down');
    const isDown = failures >= FAILURE_THRESHOLD;
    const state = {
      id: target.id,
      label: target.label,
      url: target.url,
      state: isDown ? 'down' : 'healthy',
      consecutiveFailures: failures,
      lastResult: result,
      checkedAt: now,
      lastTransitionAt: previous && previous.lastTransitionAt
        ? previous.lastTransitionAt : now,
    };

    if (isDown !== wasDown && (isDown || (previous && previous.state === 'down'))) {
      state.lastTransitionAt = now;
      transitions.push({
        target,
        state: isDown ? 'down' : 'recovered',
        result,
      });
    }
    await env.MONITOR_STATE.put(key, JSON.stringify(state));
    current.push(state);
  }

  const snapshot = {
    service: 'Tama Andrea Studio + LISO LAB monitor',
    checkedAt: now,
    interval: '5 minutes',
    targets: current,
  };
  await env.MONITOR_STATE.put(STATE_PREFIX + 'latest', JSON.stringify(snapshot));

  for (const transition of transitions) {
    await sendMonitorAlert(env, transition.target, transition).catch((error) => {
      console.error('Telegram monitor relay failed:', error && error.message);
      return false;
    });
  }

  return snapshot;
}

export default {
  async scheduled(_controller, env, ctx) {
    ctx.waitUntil(runChecks(env));
  },

  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method !== 'GET') {
      return Response.json({ error: 'METHOD_NOT_ALLOWED' }, { status: 405 });
    }
    if (url.pathname !== '/status') {
      return Response.json({ error: 'NOT_FOUND' }, { status: 404 });
    }
    if (!env.MONITOR_STATE) {
      return Response.json({ error: 'MONITOR_STATE_NOT_CONFIGURED' }, { status: 503 });
    }
    const snapshot = await env.MONITOR_STATE.get(STATE_PREFIX + 'latest', 'json');
    if (!snapshot) {
      return Response.json({
        service: 'Tama Andrea Studio + LISO LAB monitor',
        state: 'waiting_for_first_scheduled_check',
        interval: '5 minutes',
      }, { headers: { 'Cache-Control': 'no-store' } });
    }
    return Response.json(snapshot, {
      headers: {
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  },
};
