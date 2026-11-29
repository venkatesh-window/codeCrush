import http from 'k6/http';
import { check, sleep, group } from 'k6';
import { Rate, Trend } from 'k6/metrics';

const BASE_URL = __ENV.K6_API_BASE_URL || 'http://127.0.0.1:3001';
const TEST_USER_PASS = __ENV.K6_TEST_PASSWORD || 'LoadTestPass123!';
const ENABLE_CF_SYNC = __ENV.K6_INCLUDE_CF_SYNC === 'true';

const readLatency = new Trend('codecrush_read_ms');
const writeLatency = new Trend('codecrush_write_ms');
const unexpected5xxRate = new Rate('codecrush_unexpected_5xx');

export const options = {
  scenarios: {
    normal_workload: {
      executor: 'ramping-vus',
      startVUs: 1,
      stages: [
        { duration: '20s', target: 10 },
        { duration: '40s', target: 25 },
        { duration: '20s', target: 0 },
      ],
      exec: 'playerJourney',
    },
    burst_reads: {
      executor: 'constant-arrival-rate',
      rate: 20,
      timeUnit: '1s',
      duration: '30s',
      preAllocatedVUs: 20,
      maxVUs: 50,
      startTime: '25s',
      exec: 'publicReadCheck',
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.05'],
    codecrush_unexpected_5xx: ['rate==0'],
    codecrush_read_ms: ['p(95)<500'],
    codecrush_write_ms: ['p(95)<1000'],
  },
};

function track(res, isWrite) {
  unexpected5xxRate.add(res.status >= 500);
  if (isWrite) {
    writeLatency.add(res.timings.duration);
  } else {
    readLatency.add(res.timings.duration);
  }
}

export function publicReadCheck() {
  const health = http.get(`${BASE_URL}/api/v1/health`);
  track(health, false);
  check(health, { 'health 200': (r) => r.status === 200 });

  const levels = http.get(`${BASE_URL}/api/v1/levels`);
  track(levels, false);
  check(levels, { 'levels readable': (r) => r.status === 200 });
}

export function playerJourney() {
  const uid = `${__VU}_${__ITER}_${Date.now() % 100000}`;
  const email = `k6_${uid}@codecrush.load.local`;
  const username = `k6_${__VU}_${(__ITER + 1000) % 9999}`.slice(0, 22);
  const headers = { 'Content-Type': 'application/json' };

  let accessToken = '';

  group('auth_lifecycle', () => {
    const reg = http.post(
      `${BASE_URL}/api/v1/auth/register`,
      JSON.stringify({
        username,
        email,
        password: TEST_USER_PASS,
        confirmPassword: TEST_USER_PASS,
      }),
      { headers },
    );
    track(reg, true);

    if (reg.status === 201) {
      accessToken = reg.json('accessToken');
    } else if (reg.status === 429) {
      // Rate limiter exercised cleanly without 5xx.
      return;
    }

    const login = http.post(
      `${BASE_URL}/api/v1/auth/login`,
      JSON.stringify({ identifier: email, password: TEST_USER_PASS }),
      { headers },
    );
    track(login, true);
    if (login.status === 200) {
      accessToken = login.json('accessToken') || accessToken;
    }

    const refresh = http.post(`${BASE_URL}/api/v1/auth/refresh`, JSON.stringify({}), {
      headers: { ...headers, 'X-Requested-With': 'CodeCrush' },
    });
    track(refresh, true);
    if (refresh.status === 200) {
      accessToken = refresh.json('accessToken') || accessToken;
    }
  });

  if (!accessToken) {
    sleep(1);
    return;
  }

  const authHeaders = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${accessToken}`,
  };

  group('game_and_social_reads', () => {
    const mapRes = http.get(`${BASE_URL}/api/v1/progression/me`, { headers: authHeaders });
    track(mapRes, false);
    check(mapRes, { 'map progression 200': (r) => r.status === 200 });

    const levelRes = http.get(`${BASE_URL}/api/v1/levels/level-1`, { headers: authHeaders });
    track(levelRes, false);
    check(levelRes, { 'level 1 detail ok': (r) => r.status === 200 });

    const lbGlobal = http.get(`${BASE_URL}/api/v1/leaderboards/global`, { headers: authHeaders });
    track(lbGlobal, false);
    check(lbGlobal, { 'global leaderboard ok': (r) => r.status === 200 });

    const friendsSearch = http.get(`${BASE_URL}/api/v1/social/players/search?q=k6`, {
      headers: authHeaders,
    });
    track(friendsSearch, false);
    check(friendsSearch, { 'friend search ok': (r) => r.status === 200 });

    const comps = http.get(`${BASE_URL}/api/v1/competitions`, { headers: authHeaders });
    track(comps, false);
    check(comps, { 'competitions ok': (r) => r.status === 200 });

    const notifs = http.get(`${BASE_URL}/api/v1/notifications`, { headers: authHeaders });
    track(notifs, false);
    check(notifs, { 'notifications ok': (r) => r.status === 200 });
  });

  if (ENABLE_CF_SYNC) {
    // Kept opt-in so Codeforces public rate limits are respected unless targeted in staging.
    const cfSync = http.post(`${BASE_URL}/api/v1/submissions/sync-codeforces`, '{}', {
      headers: authHeaders,
    });
    check(cfSync, { 'cf sync handled safely': (r) => r.status < 500 });
  }

  sleep(1);
}
