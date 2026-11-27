// Same algorithm as the native PrayTimes.java (PrayTimes.org / Aladhan). Used when running in a normal browser.
export const METHOD_NAMES = [
  'Muslim World League', 'Umm al-Qura, Makkah', 'Egyptian General Authority',
  'Univ. of Islamic Sciences, Karachi', 'ISNA (North America)', 'Dubai', 'Turkey (Diyanet)',
];
const M = [[18, 17, 0], [18.5, 0, 90], [19.5, 17.5, 0], [18, 18, 0], [15, 15, 0], [18.2, 18.2, 0], [18, 17, 0]];

const rad = (x) => (x * Math.PI) / 180, deg = (x) => (x * 180) / Math.PI;
const sin = (x) => Math.sin(rad(x)), cos = (x) => Math.cos(rad(x)), tan = (x) => Math.tan(rad(x));
const asin = (x) => deg(Math.asin(x)), acos = (x) => deg(Math.acos(x)), atan2 = (y, x) => deg(Math.atan2(y, x));
const fixA = (a) => a - 360 * Math.floor(a / 360), fixH = (a) => a - 24 * Math.floor(a / 24);

function julian(y, m, d) {
  if (m <= 2) { y -= 1; m += 12; }
  const a = Math.floor(y / 100), b = 2 - a + Math.floor(a / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + b - 1524.5;
}
function sun(jd) {
  const D = jd - 2451545.0;
  const g = fixA(357.529 + 0.98560028 * D), q = fixA(280.459 + 0.98564736 * D);
  const L = fixA(q + 1.915 * sin(g) + 0.020 * sin(2 * g)), e = 23.439 - 0.00000036 * D;
  const ra = atan2(cos(e) * sin(L), cos(L)) / 15;
  return [asin(sin(e) * sin(L)), q / 15 - fixH(ra)];
}
const midDay = (jd, t) => fixH(12 - sun(jd + t)[1]);
function sunAngleTime(jd, lat, angle, t, ccw) {
  const decl = sun(jd + t)[0], noon = midDay(jd, t);
  const v = (-sin(angle) - sin(decl) * sin(lat)) / (cos(decl) * cos(lat));
  if (v < -1 || v > 1) return NaN;
  const T = acos(v) / 15;
  return noon + (ccw ? -T : T);
}
function asrTime(jd, lat, factor, t) {
  const decl = sun(jd + t)[0];
  return sunAngleTime(jd, lat, -deg(Math.atan(1 / (factor + tan(Math.abs(lat - decl))))), t, false);
}

export function computeHours(y, mo, d, lat, lng, tz, method = 0, hanafi = false) {
  const m = M[method] || M[0];
  const jd = julian(y, mo, d) - lng / (15 * 24);
  let r = [
    sunAngleTime(jd, lat, m[0], 5 / 24, true), sunAngleTime(jd, lat, 0.833, 6 / 24, true), midDay(jd, 12 / 24),
    asrTime(jd, lat, hanafi ? 2 : 1, 13 / 24), sunAngleTime(jd, lat, 0.833, 18 / 24, false),
    m[2] > 0 ? 0 : sunAngleTime(jd, lat, m[1], 18 / 24, false),
  ];
  const adj = tz - lng / 15;
  r = r.map((h) => h + adj);
  if (m[2] > 0) r[5] = r[4] + m[2] / 60;
  return r;
}

function parseHm(s, pm) {
  const m = /^\s*(\d{1,2})\s*[:.]\s*(\d{2})\s*$/.exec(s || '');
  if (!m) return -1;
  let h = +m[1]; const mi = +m[2];
  if (h > 23 || mi > 59) return -1;
  if (pm && h >= 1 && h <= 6) h += 12;
  return h * 60 + mi;
}

/** Same shape as the native bridge's getTimes(). */
export function computeTimes(dateKey, s) {
  const [y, mo, d] = dateKey.split('-').map(Number);
  const lat = parseFloat(s.lat), lng = parseFloat(s.lng);
  if (isNaN(lat) || isNaN(lng)) return { times: [-1, -1, -1, -1, -1, -1], friday: false, jumuah: -1 };
  const tz = -new Date(y, mo - 1, d, 12).getTimezoneOffset() / 60;
  const h = computeHours(y, mo, d, lat, lng, tz, s.method, s.asr === 1);
  const times = h.map((v, i) => (isNaN(v) ? -1 : new Date(y, mo - 1, d, 0, Math.round(v * 60) + (s.adj?.[i] || 0)).getTime()));
  const friday = new Date(y, mo - 1, d).getDay() === 5;
  const jm = parseHm(s.jumTime, true);
  const jumuah = friday && jm >= 0 ? new Date(y, mo - 1, d, 0, jm).getTime() : times[2];
  return { times, friday, jumuah };
}

const KAABA = [21.4225, 39.8262];
export function qiblaBearing(lat, lng) {
  const p1 = rad(lat), p2 = rad(KAABA[0]), dl = rad(KAABA[1] - lng);
  return (deg(Math.atan2(Math.sin(dl), Math.cos(p1) * Math.tan(p2) - Math.sin(p1) * Math.cos(dl))) + 360) % 360;
}
export function distanceKm(lat, lng) {
  const R = 6371, dp = rad(KAABA[0] - lat), dl = rad(KAABA[1] - lng);
  const a = Math.sin(dp / 2) ** 2 + Math.cos(rad(lat)) * Math.cos(rad(KAABA[0])) * Math.sin(dl / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}
