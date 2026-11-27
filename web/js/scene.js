// Hero illustration: a mosque skyline under a sky that follows the real prayer-time of day.
const PHASES = {
  night: { sky: ['#03060F', '#0A1630', '#15284A'], sil: '#02050B', stars: 1, body: 'moon', bx: 300, by: 48, glow: '#9FB4FF', win: 0.9 },
  fajr: { sky: ['#0B1230', '#363A73', '#B77A93'], sil: '#060914', stars: 0.5, body: 'moon', bx: 320, by: 40, glow: '#F3C1C8', win: 0.7 },
  sunrise: { sky: ['#274A7A', '#D88B6E', '#F6CF8E'], sil: '#0A1520', stars: 0, body: 'sun', bx: 90, by: 128, glow: '#FFD89A', win: 0.2 },
  day: { sky: ['#1E6FB3', '#5AA6E0', '#BFE2F6'], sil: '#0B2230', stars: 0, body: 'sun', bx: 270, by: 42, glow: '#FFF5D6', win: 0 },
  asr: { sky: ['#2C6BA8', '#D9A35F', '#F4D39A'], sil: '#0E1C22', stars: 0, body: 'sun', bx: 320, by: 96, glow: '#FFE1A6', win: 0.1 },
  maghrib: { sky: ['#23173F', '#A9416A', '#F2954A'], sil: '#0B0714', stars: 0.15, body: 'sun', bx: 330, by: 140, glow: '#FFB070', win: 0.6 },
};

function rand(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

export function heroSVG(phase = 'night') {
  const p = PHASES[phase] || PHASES.night;
  const r = rand(7);
  let stars = '';
  if (p.stars) {
    for (let i = 0; i < 70; i++) {
      const x = r() * 400, y = r() * 120, s = r() * 1.2 + 0.3, o = (r() * 0.7 + 0.3) * p.stars;
      stars += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${s.toFixed(2)}" fill="#fff" opacity="${o.toFixed(2)}"${i % 7 === 0 ? ' class="twinkle"' : ''}/>`;
    }
  }
  const body = p.body === 'moon'
    ? `<circle cx="${p.bx}" cy="${p.by}" r="40" fill="url(#glow)"/><path d="M${p.bx + 4} ${p.by - 16} a17 17 0 1 0 12 28 a13 13 0 1 1 -12 -28 Z" fill="#F4E6B8"/>`
    : `<circle cx="${p.bx}" cy="${p.by}" r="60" fill="url(#glow)"/><circle cx="${p.bx}" cy="${p.by}" r="15" fill="${p.glow}"/>`;
  const win = p.win ? `<g fill="#F2C76B" opacity="${p.win}">
      <rect x="160" y="160" width="7" height="12" rx="3.5"/><rect x="176" y="160" width="7" height="12" rx="3.5"/><rect x="217" y="160" width="7" height="12" rx="3.5"/><rect x="233" y="160" width="7" height="12" rx="3.5"/>
      <rect x="194" y="156" width="12" height="20" rx="6"/><rect x="95.5" y="130" width="5" height="8" rx="2.5"/><rect x="299.5" y="130" width="5" height="8" rx="2.5"/></g>` : '';
  return `<svg class="scene" viewBox="0 0 400 200" preserveAspectRatio="xMidYMax slice" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${p.sky[0]}"/><stop offset=".6" stop-color="${p.sky[1]}"/><stop offset="1" stop-color="${p.sky[2]}"/>
    </linearGradient>
    <radialGradient id="glow"><stop offset="0" stop-color="${p.glow}" stop-opacity=".55"/><stop offset="1" stop-color="${p.glow}" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="400" height="200" fill="url(#sky)"/>
  ${stars}${body}
  <g fill="${p.sil}">
    <path opacity=".5" d="M0 200V158q18-12 36-2v-16l6-16 6 16v16q20-14 42-2h50v-6h120v6h56q10-18 22 0h8v-22l6-16 6 16v22q10-10 22-4v48Z"/>
    <rect x="118" y="156" width="164" height="44"/>
    <path d="M148 158q0-48 52-60 52 12 52 60Z"/>
    <rect x="198.6" y="80" width="2.8" height="20"/>
    <path d="M200 66a6.5 6.5 0 1 0 5.5 10 5.2 5.2 0 1 1-5.5-10Z"/>
    <path d="M110 162q0-24 21-29 21 5 21 29Z"/><path d="M248 162q0-24 21-29 21 5 21 29Z"/>
    <rect x="92" y="92" width="12" height="108"/><path d="M90 94l8-30 8 30Z"/><rect x="87" y="116" width="22" height="5" rx="2"/><rect x="89" y="146" width="18" height="4" rx="2"/>
    <rect x="296" y="92" width="12" height="108"/><path d="M294 94l8-30 8 30Z"/><rect x="291" y="116" width="22" height="5" rx="2"/><rect x="293" y="146" width="18" height="4" rx="2"/>
    <rect y="186" width="400" height="14"/>
  </g>
  ${win}
</svg>`;
}

/** Which sky to draw, from today's times [fajr, sunrise, dhuhr, asr, maghrib, isha]. */
export function phaseFor(now, t) {
  if (!t || t[0] < 0) {
    const hr = new Date(now).getHours();
    return hr < 5 ? 'night' : hr < 7 ? 'fajr' : hr < 9 ? 'sunrise' : hr < 15 ? 'day' : hr < 18 ? 'asr' : hr < 19 ? 'maghrib' : 'night';
  }
  if (now < t[0]) return 'night';
  if (now < t[1]) return 'fajr';
  if (now < t[1] + 2 * 3600e3) return 'sunrise';
  if (now < t[3]) return 'day';
  if (now < t[4] - 20 * 60e3) return 'asr';
  if (now < t[5]) return 'maghrib';
  return 'night';
}
