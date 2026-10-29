// Load test: village search, the most used read endpoint (ADR-0003, feature/performance).
//
//   docker run --rm -i --network qaryati_default -e BASE_URL=http://backend:3000/api/v1 \
//     -v "$PWD/perf/k6:/scripts" grafana/k6:0.54.0 run /scripts/search.js
//
// Needs the large dataset (perf/seed/seed-large.sql) and the rate limit off (RATE_LIMIT_ENABLED=false).
import http from 'k6/http';
import { check } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000/api/v1';

// A mix of what visitors type: a common prefix (many matches), a full name (few), English, a
// historical name, and a misspelling that matches nothing.
const TERMS = [
  'بيت', 'دير الزيتون', 'كفر', 'عين ساحور', 'خربة البرج', 'نبالا', 'جبع', 'ياسين',
  'beit', 'deir', 'kafr sahur', 'jaba', 'al-burj', 'khirbet', 'nabala', 'qasim',
  'قرية 1234', 'Village 777', 'برقة الصفا', 'شويكة',
];

export const options = {
  scenarios: {
    search: {
      executor: 'constant-vus',
      vus: Number(__ENV.VUS || 20),
      duration: __ENV.DURATION || '30s',
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<500'],
  },
  summaryTrendStats: ['avg', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
};

export default function () {
  const term = TERMS[Math.floor(Math.random() * TERMS.length)];
  const res = http.get(`${BASE_URL}/villages?search=${encodeURIComponent(term)}&limit=20`, {
    tags: { name: 'GET /villages?search' },
  });
  check(res, { 'status 200': (r) => r.status === 200 });
}
