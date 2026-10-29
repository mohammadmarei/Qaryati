// Load test: writes. Contributors add population figures while visitors read; every write runs a
// transaction with the review queue and the audit log (ADR-0006).
//
//   docker run --rm -i --network qaryati_default -e BASE_URL=http://backend:3000/api/v1 \
//     -v "$PWD/perf/k6:/scripts" grafana/k6:0.54.0 run /scripts/write.js
//
// Needs the large dataset (perf/seed/seed-large.sql) and the rate limit off (RATE_LIMIT_ENABLED=false).
// The records it adds are removed by perf/seed/cleanup-large.sql.
import http from 'k6/http';
import { check } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000/api/v1';
const JSON_HEADERS = { 'Content-Type': 'application/json' };

export const options = {
  scenarios: {
    write: {
      executor: 'constant-vus',
      vus: Number(__ENV.VUS || 10),
      duration: __ENV.DURATION || '30s',
    },
  },
  thresholds: {
    // 409 (same figure twice) is a correct answer, not a failure.
    checks: ['rate>0.99'],
    'http_req_duration{name:POST /villages/:id/population-records}': ['p(95)<500'],
  },
  summaryTrendStats: ['avg', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
};

/** One contributor account per test run; every virtual user writes with its token. */
export function setup() {
  const email = `k6-${Date.now()}@perf.local`;
  const res = http.post(
    `${BASE_URL}/auth/register`,
    JSON.stringify({ email, password: 'K6-Load-Test-Pass1!', fullName: 'k6 load test' }),
    { headers: JSON_HEADERS },
  );
  if (res.status !== 201) throw new Error(`register failed: ${res.status} ${res.body}`);
  return { token: res.json('accessToken') };
}

export default function (data) {
  const villageId = 100001 + Math.floor(Math.random() * 20000);
  const body = {
    // The population module accepts years from 1800 up to this year.
    referenceYear: 1800 + Math.floor(Math.random() * 226),
    population: Math.floor(Math.random() * 10000),
    sourceId: 1 + Math.floor(Math.random() * 8),
    typeOfFigure: 'estimate',
    notes: 'k6 load test',
  };
  const res = http.post(`${BASE_URL}/villages/${villageId}/population-records`, JSON.stringify(body), {
    headers: { ...JSON_HEADERS, Authorization: `Bearer ${data.token}` },
    tags: { name: 'POST /villages/:id/population-records' },
  });
  check(res, { 'created or duplicate': (r) => r.status === 201 || r.status === 409 });
}
