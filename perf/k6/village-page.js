// Load test: opening a village page. Without a profile endpoint the frontend needs one request per
// section; with PROFILE=1 the page is a single GET /villages/:id/profile.
//
//   docker run --rm -i --network qaryati_default -e BASE_URL=http://backend:3000/api/v1 [-e PROFILE=1] \
//     -v "$PWD/perf/k6:/scripts" grafana/k6:0.54.0 run /scripts/village-page.js
//
// Needs the large dataset (perf/seed/seed-large.sql) and the rate limit off (RATE_LIMIT_ENABLED=false).
import http from 'k6/http';
import { check, group } from 'k6';
import { Trend } from 'k6/metrics';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000/api/v1';
const PROFILE = __ENV.PROFILE === '1';

/** Time until the whole page has its data: all section requests, sent in parallel like a browser. */
const pageDuration = new Trend('village_page_duration', true);

const SECTIONS = [
  '',
  '/names',
  '/population-records?limit=100',
  '/historical-events?limit=100',
  '/landmarks?limit=100',
  '/facilities?limit=100',
  '/economic-activities?limit=100',
  '/agricultural-products?limit=100',
];

export const options = {
  scenarios: {
    page: {
      executor: 'constant-vus',
      vus: Number(__ENV.VUS || 20),
      duration: __ENV.DURATION || '30s',
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    village_page_duration: ['p(95)<800'],
  },
  summaryTrendStats: ['avg', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
};

export default function () {
  // Popular pages are opened again and again: 80 % of visits go to the first 200 seeded villages.
  const id = 100001 + (Math.random() < 0.8 ? Math.floor(Math.random() * 200) : Math.floor(Math.random() * 20000));
  const started = Date.now();

  group('village page', () => {
    if (PROFILE) {
      const res = http.get(`${BASE_URL}/villages/${id}/profile`, { tags: { name: 'GET /villages/:id/profile' } });
      check(res, { 'status 200': (r) => r.status === 200 });
    } else {
      const responses = http.batch(
        SECTIONS.map((s) => ['GET', `${BASE_URL}/villages/${id}${s}`, null, { tags: { name: `GET /villages/:id${s.split('?')[0]}` } }]),
      );
      check(responses, { 'all 200': (rs) => rs.every((r) => r.status === 200) });
    }
  });

  pageDuration.add(Date.now() - started);
}
