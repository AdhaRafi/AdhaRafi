import fs from 'node:fs/promises';

const login = process.env.GITHUB_LOGIN || 'AdhaRafi';
const token = process.env.PROFILE_TOKEN || process.env.GITHUB_TOKEN || '';
const args = new Set(process.argv.slice(2));
const useRestFallback = args.has('--fallback-rest');
const fromCache = args.has('--from-cache');
const forceWrite = args.has('--force');

const outDirUrl = new URL('../assets/generated/', import.meta.url);
const dataUrl = new URL('../assets/generated/data.json', import.meta.url);

const esc = s => String(s).replace(/[&<>"']/g, ch => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;'
}[ch]));

const fmt = n => new Intl.NumberFormat('en-US').format(n);

function theme(mode) {
  return mode === 'light' ? {
    card: '#FFFFFF',
    surface: '#F4F6FA',
    surfaceAlt: '#EBF0F7',
    border: '#D5DFEC',
    hair: '#E5ECF4',
    ink: '#0F172A',
    muted: '#475569',
    subtle: '#64748B',
    cyan: '#0284C7',
    cyanSoft: '#E0F2FE',
    cyanStroke: '#7DD3FC',
    emerald: '#059669',
    emeraldSoft: '#D1FAE5',
    emeraldStroke: '#6EE7B7',
    amber: '#D97706',
    amberSoft: '#FEF3C7',
    amberStroke: '#FCD34D',
    sky: '#0369A1',
    skySoft: '#E0F2FE',
    skyStroke: '#93C5FD',
    snake: '#059669',
    empty: '#E7EDF5',
    levels: ['#BAE6FD', '#67E8F9', '#14B8A6', '#059669']
  } : {
    card: '#0D1117',
    surface: '#141B26',
    surfaceAlt: '#192231',
    border: '#243044',
    hair: '#1C2636',
    ink: '#F1F5F9',
    muted: '#8B9BB4',
    subtle: '#5B6B82',
    cyan: '#22D3EE',
    cyanSoft: '#0E2936',
    cyanStroke: '#164E63',
    emerald: '#34D399',
    emeraldSoft: '#0E2B25',
    emeraldStroke: '#115E49',
    amber: '#F59E0B',
    amberSoft: '#2B2110',
    amberStroke: '#784A12',
    sky: '#38BDF8',
    skySoft: '#0F2538',
    skyStroke: '#1D4E75',
    snake: '#34D399',
    empty: '#161D29',
    levels: ['#133A3E', '#0E6B74', '#16A394', '#34D399']
  };
}

function accentTokens(c, key) {
  if (key === 'emerald') return { fg: c.emerald, bg: c.emeraldSoft, st: c.emeraldStroke };
  if (key === 'amber') return { fg: c.amber, bg: c.amberSoft, st: c.amberStroke };
  if (key === 'sky') return { fg: c.sky, bg: c.skySoft, st: c.skyStroke };
  return { fg: c.cyan, bg: c.cyanSoft, st: c.cyanStroke };
}

function crosshairs(W, H, color) {
  const pts = [
    [16, 16],
    [W - 16, 16],
    [16, H - 16],
    [W - 16, H - 16]
  ];
  return pts.map(([x, y]) =>
    `<g opacity="0.45" stroke="${color}" stroke-width="1">` +
    `<line x1="${x - 3}" y1="${y}" x2="${x + 3}" y2="${y}"/>` +
    `<line x1="${x}" y1="${y - 3}" x2="${x}" y2="${y + 3}"/>` +
    `</g>`
  ).join('');
}

function cardShell(W, H, title, c, extraCss, body, defsExtra = '', rx = 16) {
  const innerW = W - 12;
  const innerH = H - 12;
  const baseCss =
    `.s{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif}` +
    `.m{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}">\n` +
    `  <title>${esc(title)}</title>\n` +
    `  <style>${baseCss}${extraCss}</style>\n` +
    `  <defs>\n` +
    `    <clipPath id="clip"><rect x="6" y="6" width="${innerW}" height="${innerH}" rx="${rx}"/></clipPath>\n` +
    (defsExtra ? `    ${defsExtra}\n` : '') +
    `  </defs>\n` +
    `  <rect x="6" y="6" width="${innerW}" height="${innerH}" rx="${rx}" fill="${c.card}" stroke="${c.border}" stroke-width="1"/>\n` +
    `  <g clip-path="url(#clip)">\n${body}\n  </g>\n` +
    `  ${crosshairs(W, H, c.subtle)}\n` +
    `</svg>\n`
  );
}

function pill(x, y, text, opts) {
  const { bg, stroke, fg, h = 22, rx = 6, fontSize = 10.5, padX = 10, charW = 6.2, cls = 'm', weight = '600' } = opts;
  const w = Math.max(28, Math.round(text.length * charW + padX * 2));
  const ty = Math.round((y + h / 2 + fontSize * 0.34) * 10) / 10;
  return {
    w,
    svg:
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${bg}" stroke="${stroke}" stroke-width="1"/>` +
      `<text x="${x + w / 2}" y="${ty}" text-anchor="middle" fill="${fg}" class="${cls}" font-size="${fontSize}" font-weight="${weight}">${esc(text)}</text>`
  };
}

function levelFor(count, max) {
  if (!count || count <= 0) return 0;
  const ratio = Math.sqrt(count / Math.max(1, max));
  if (ratio <= 0.18) return 1;
  if (ratio <= 0.38) return 2;
  if (ratio <= 0.65) return 3;
  return 4;
}

function buildSnakePath(days, weekCount) {
  const start = { w: 0, d: 3 };
  const path = [start];
  const hitStep = new Map();
  let cur = start;

  const activeSet = new Set();
  const remaining = [];
  for (const day of days) {
    if ((day.contributionCount || 0) > 0) {
      const k = `${day.weekIndex || 0},${day.weekday}`;
      if (!activeSet.has(k)) {
        activeSet.add(k);
        remaining.push({ w: day.weekIndex || 0, d: day.weekday, key: k });
      }
    }
  }

  function recordStep(pt) {
    const k = `${pt.w},${pt.d}`;
    if (activeSet.has(k) && !hitStep.has(k)) {
      hitStep.set(k, path.length - 1);
    }
  }

  function walkTo(target) {
    while (cur.w !== target.w) {
      cur = { w: cur.w + Math.sign(target.w - cur.w), d: cur.d };
      path.push(cur);
      recordStep(cur);
    }
    while (cur.d !== target.d) {
      cur = { w: cur.w, d: cur.d + Math.sign(target.d - cur.d) };
      path.push(cur);
      recordStep(cur);
    }
  }

  recordStep(cur);

  if (remaining.length > 0) {
    const done = new Set();
    while (done.size < remaining.length) {
      let best = null;
      let bestDist = Infinity;
      for (const item of remaining) {
        if (done.has(item.key)) continue;
        if (hitStep.has(item.key)) {
          done.add(item.key);
          continue;
        }
        const dist = Math.abs(item.w - cur.w) + Math.abs(item.d - cur.d);
        if (dist < bestDist) {
          bestDist = dist;
          best = item;
        }
      }
      if (!best) break;
      walkTo(best);
      done.add(best.key);
    }
    walkTo(start);
  } else {
    walkTo({ w: Math.max(1, weekCount - 1), d: 3 });
    walkTo(start);
  }

  const totalSteps = Math.max(path.length + 5, Math.round(path.length * 1.15));
  const durationMs = Math.max(14000, Math.min(34000, totalSteps * 85));
  return { path, hitStep, totalSteps, durationMs };
}

function buildSegmentKeyframes(path, totalSteps, offset, stepPx) {
  const pts = [];
  for (let i = 0; i <= totalSteps; i++) {
    const idx = Math.min(path.length - 1, Math.max(0, i - offset));
    pts.push(path[idx]);
  }
  const stops = [];
  for (let i = 0; i <= totalSteps; i++) {
    const isEnd = i === 0 || i === totalSteps;
    if (!isEnd) {
      const dx1 = pts[i].w - pts[i - 1].w;
      const dy1 = pts[i].d - pts[i - 1].d;
      const dx2 = pts[i + 1].w - pts[i].w;
      const dy2 = pts[i + 1].d - pts[i].d;
      if (dx1 === dx2 && dy1 === dy2) continue;
    }
    const pct = i === totalSteps ? '100' : ((i / totalSteps) * 100).toFixed(2).replace(/\.00$/, '');
    const tx = pts[i].w * stepPx;
    const ty = pts[i].d * stepPx;
    if (stops.length && stops[stops.length - 1].pct === pct) {
      stops[stops.length - 1] = { pct, tx, ty };
    } else {
      stops.push({ pct, tx, ty });
    }
  }
  return stops.map(st => `${st.pct}%{transform:translate(${st.tx}px,${st.ty}px)}`).join('');
}

function renderHero(data, mode) {
  const c = theme(mode);
  const W = 920;
  const H = 268;
  const defs =
    `<linearGradient id="accentTop" x1="0" y1="0" x2="1" y2="0">` +
    `<stop offset="0%" stop-color="${c.cyan}"/>` +
    `<stop offset="48%" stop-color="${c.emerald}"/>` +
    `<stop offset="100%" stop-color="${c.emerald}" stop-opacity="0"/>` +
    `</linearGradient>` +
    `<linearGradient id="glowWash" x1="0" y1="0" x2="1" y2="1">` +
    `<stop offset="0%" stop-color="${c.cyan}" stop-opacity="${mode === 'dark' ? '0.12' : '0.10'}"/>` +
    `<stop offset="100%" stop-color="${c.emerald}" stop-opacity="0"/>` +
    `</linearGradient>` +
    `<pattern id="dots" width="16" height="16" patternUnits="userSpaceOnUse">` +
    `<circle cx="1.5" cy="1.5" r="1" fill="${c.subtle}" opacity="${mode === 'dark' ? '0.28' : '0.22'}"/>` +
    `</pattern>`;
  const css =
    `@keyframes pulse{0%,100%{opacity:1}50%{opacity:.45}}` +
    `@keyframes float{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)}}` +
    `.pulse{animation:pulse 2.2s ease-in-out infinite}` +
    `.float{animation:float 5.5s ease-in-out infinite}`;

  const domains = ['Full-Stack', 'Rust Desktop', '3D / WebGL', 'Android', 'MCP Agents'];
  let px = 34;
  let pillsSvg = '';
  for (const label of domains) {
    const p = pill(px, 176, label, {
      bg: c.surface,
      stroke: c.border,
      fg: c.ink,
      h: 24,
      rx: 6,
      fontSize: 10.5,
      padX: 10,
      charW: 6.1,
      cls: 'm',
      weight: '500'
    });
    pillsSvg += p.svg;
    px += p.w + 8;
  }

  const contribVal = data.totals.contributions === null ? '—' : fmt(data.totals.contributions);
  const commitsVal = data.totals.contributions === null ? '—' : fmt(data.totals.commits);
  const readout = `${fmt(data.user.repositories)} REPOS  ·  ${contribVal} CONTR  ·  ${commitsVal} COMMITS`;

  // Architectural isometric wireframe cube centered at (746, 110)
  const cx = 746;
  const cy = 108;
  const isoSvg =
    `<g opacity="${mode === 'dark' ? '0.9' : '0.85'}">` +
    `<circle cx="${cx}" cy="${cy}" r="74" fill="none" stroke="${c.border}" stroke-width="1" stroke-dasharray="3 5"/>` +
    `<circle cx="${cx}" cy="${cy}" r="58" fill="none" stroke="${c.hair}" stroke-width="1"/>` +
    `<line x1="${cx - 88}" y1="${cy}" x2="${cx - 64}" y2="${cy}" stroke="${c.subtle}" stroke-width="1" opacity="0.5"/>` +
    `<line x1="${cx + 64}" y1="${cy}" x2="${cx + 88}" y2="${cy}" stroke="${c.subtle}" stroke-width="1" opacity="0.5"/>` +
    `<g class="float">` +
    // Outer hexagon frame
    `<polygon points="${cx},${cy - 48} ${cx + 42},${cy - 24} ${cx + 42},${cy + 24} ${cx},${cy + 48} ${cx - 42},${cy + 24} ${cx - 42},${cy - 24}" fill="${c.surface}" fill-opacity="0.55" stroke="${c.cyan}" stroke-width="1.4" stroke-linejoin="round"/>` +
    // Isometric Y edges
    `<line x1="${cx}" y1="${cy}" x2="${cx}" y2="${cy + 48}" stroke="${c.cyan}" stroke-width="1.2" opacity="0.85"/>` +
    `<line x1="${cx}" y1="${cy}" x2="${cx - 42}" y2="${cy - 24}" stroke="${c.cyan}" stroke-width="1.2" opacity="0.85"/>` +
    `<line x1="${cx}" y1="${cy}" x2="${cx + 42}" y2="${cy - 24}" stroke="${c.cyan}" stroke-width="1.2" opacity="0.85"/>` +
    // Inner emerald prism
    `<polygon points="${cx},${cy - 22} ${cx + 19},${cy - 11} ${cx + 19},${cy + 11} ${cx},${cy + 22} ${cx - 19},${cy + 11} ${cx - 19},${cy - 11}" fill="${c.emeraldSoft}" fill-opacity="0.6" stroke="${c.emerald}" stroke-width="1.2" stroke-linejoin="round"/>` +
    // Vertex nodes
    `<circle cx="${cx}" cy="${cy - 48}" r="2.6" fill="${c.emerald}"/>` +
    `<circle cx="${cx + 42}" cy="${cy - 24}" r="2.4" fill="${c.cyan}"/>` +
    `<circle cx="${cx - 42}" cy="${cy - 24}" r="2.4" fill="${c.cyan}"/>` +
    `<circle cx="${cx}" cy="${cy}" r="2.8" fill="${c.emerald}"/>` +
    `<circle cx="${cx}" cy="${cy + 48}" r="2.4" fill="${c.cyan}"/>` +
    `</g>` +
    `</g>`;

  const body =
    `    <rect x="520" y="6" width="394" height="256" fill="url(#dots)"/>\n` +
    `    <ellipse cx="746" cy="108" rx="190" ry="130" fill="url(#glowWash)"/>\n` +
    `    <rect x="6" y="6" width="${W - 12}" height="2.5" fill="url(#accentTop)"/>\n` +
    `    <line x1="588" y1="26" x2="588" y2="242" stroke="${c.hair}" stroke-width="1"/>\n` +
    `    <circle class="pulse" cx="40" cy="38" r="3.5" fill="${c.emerald}"/>\n` +
    `    <text x="52" y="42" fill="${c.muted}" class="m" font-size="10.5" letter-spacing="1.2">ONLINE · INDONESIA · FULL-STACK &amp; SYSTEMS</text>\n` +
    `    <text x="34" y="102" fill="${c.ink}" class="s" font-size="40" font-weight="800" letter-spacing="-0.8">Adha Rafi N.</text>\n` +
    `    <text x="34" y="126" fill="${c.cyan}" class="m" font-size="12.5" font-weight="600">@AdhaRafi · Developer &amp; UI/UX Crafter</text>\n` +
    `    <text x="34" y="154" fill="${c.muted}" class="s" font-size="13.5">Web platforms, Rust desktop apps, Android UI, 3D WebGL &amp; AI tooling.</text>\n` +
    `    ${pillsSvg}\n` +
    `    <text x="34" y="232" fill="${c.cyan}" class="m" font-size="11.5" font-weight="600">portofolio-adharafi.vercel.app ↗</text>\n` +
    `    ${isoSvg}\n` +
    `    <rect x="608" y="204" width="280" height="40" rx="10" fill="${c.surface}" stroke="${c.border}" stroke-width="1"/>\n` +
    `    <text x="748" y="220" text-anchor="middle" fill="${c.subtle}" class="m" font-size="8.5" letter-spacing="1.4">LIVE TELEMETRY</text>\n` +
    `    <text x="748" y="236" text-anchor="middle" fill="${c.ink}" class="m" font-size="10.5" font-weight="600">${esc(readout)}</text>`;

  return cardShell(W, H, `${data.user.name} — GitHub profile hero (${mode})`, c, css, body, defs);
}

function renderStats(data, mode) {
  const c = theme(mode);
  const W = 460;
  const H = 224;
  const badge = pill(356, 20, '12M ROLLING', {
    bg: c.cyanSoft,
    stroke: c.cyanStroke,
    fg: c.cyan,
    h: 20,
    rx: 5,
    fontSize: 9.5,
    padX: 7,
    charW: 5.8,
    cls: 'm',
    weight: '700'
  });

  const contribText = data.totals.contributions === null ? '—' : fmt(data.totals.contributions);

  // Build 12-month sparkline from calendar
  const monthBuckets = new Map();
  for (const d of data.calendar || []) {
    const key = d.date.slice(0, 7);
    monthBuckets.set(key, (monthBuckets.get(key) || 0) + (d.contributionCount || 0));
  }
  const monthEntries = [...monthBuckets.entries()].sort((a, b) => a[0].localeCompare(b[0])).slice(-12);
  const maxMonth = Math.max(1, ...monthEntries.map(([, v]) => v));
  const sparkX = 236;
  const sparkBaseY = 108;
  const barW = 11;
  const barGap = 5;
  let sparkSvg = `<line x1="${sparkX}" y1="${sparkBaseY}" x2="${sparkX + 12 * barW + 11 * barGap}" y2="${sparkBaseY}" stroke="${c.hair}" stroke-width="1"/>`;
  if (monthEntries.length) {
    const offset = 12 - monthEntries.length;
    monthEntries.forEach(([ym, val], i) => {
      const idx = offset + i;
      const bx = sparkX + idx * (barW + barGap);
      const bh = val > 0 ? Math.max(5, Math.round((val / maxMonth) * 46)) : 3;
      const fill = val === 0 ? c.empty : (val === maxMonth ? c.emerald : c.cyan);
      sparkSvg += `<rect x="${bx}" y="${sparkBaseY - bh}" width="${barW}" height="${bh}" rx="2.5" fill="${fill}" opacity="${val === 0 ? 1 : 0.92}"><title>${esc(ym)}: ${val}</title></rect>`;
    });
  } else {
    for (let i = 0; i < 12; i++) {
      const bx = sparkX + i * (barW + barGap);
      sparkSvg += `<rect x="${bx}" y="${sparkBaseY - 3}" width="${barW}" height="3" rx="1.5" fill="${c.empty}"/>`;
    }
  }

  const kpis = [
    { label: 'COMMITS', value: data.totals.contributions === null ? '—' : fmt(data.totals.commits) },
    { label: 'REPOS', value: fmt(data.user.repositories) },
    { label: 'PULL REQ', value: data.totals.contributions === null ? '—' : fmt(data.totals.pullRequests) },
    { label: 'FOLLOWERS', value: fmt(data.user.followers) }
  ];
  let kpiSvg = '';
  kpis.forEach((k, i) => {
    const tx = 26 + i * (96 + 8);
    kpiSvg +=
      `<rect x="${tx}" y="138" width="96" height="60" rx="10" fill="${c.surface}" stroke="${c.border}" stroke-width="1"/>` +
      `<text x="${tx + 12}" y="158" fill="${c.subtle}" class="m" font-size="9.5" letter-spacing="0.8">${esc(k.label)}</text>` +
      `<text x="${tx + 12}" y="185" fill="${c.ink}" class="s" font-size="20" font-weight="700">${esc(k.value)}</text>`;
  });

  const body =
    `    <text x="26" y="34" fill="${c.muted}" class="m" font-size="10.5" letter-spacing="1.2">01 / TELEMETRY</text>\n` +
    `    ${badge.svg}\n` +
    `    <text x="26" y="92" fill="${c.cyan}" class="s" font-size="38" font-weight="800" letter-spacing="-0.8">${esc(contribText)}</text>\n` +
    `    <text x="26" y="110" fill="${c.muted}" class="m" font-size="11">contributions</text>\n` +
    `    ${sparkSvg}\n` +
    `    <text x="424" y="120" text-anchor="end" fill="${c.subtle}" class="m" font-size="8.5" letter-spacing="0.8">MONTHLY CADENCE</text>\n` +
    `    <line x1="26" y1="125" x2="434" y2="125" stroke="${c.hair}" stroke-width="1"/>\n` +
    `    ${kpiSvg}`;

  return cardShell(W, H, `GitHub telemetry: ${contribText} contributions (${mode})`, c, '', body);
}

function renderFocus(data, mode) {
  const c = theme(mode);
  const W = 460;
  const H = 224;
  const badge = pill(368, 20, 'SHIPPING', {
    bg: c.emeraldSoft,
    stroke: c.emeraldStroke,
    fg: c.emerald,
    h: 20,
    rx: 5,
    fontSize: 9.5,
    padX: 8,
    charW: 5.9,
    cls: 'm',
    weight: '700'
  });

  const tracks = [
    { tag: 'SYS', title: 'brave-rust', detail: 'WebView2 browser + adblock', accent: 'amber' },
    { tag: 'AI', title: 'MCP Tooling', detail: '39-server pack & CLI', accent: 'cyan' },
    { tag: 'WEB', title: 'Full-Stack & 3D', detail: 'Next.js · Laravel-Go · WebGL', accent: 'emerald' },
    { tag: 'MOB', title: 'Android & Apps', detail: 'Jetpack Compose · Expo', accent: 'sky' }
  ];

  let rowsSvg = '';
  tracks.forEach((t, i) => {
    const ry = 56 + i * 38;
    const ac = accentTokens(c, t.accent);
    rowsSvg +=
      `<rect x="26" y="${ry}" width="408" height="32" rx="8" fill="${c.surface}" stroke="${c.border}" stroke-width="1"/>` +
      `<rect x="34" y="${ry + 6}" width="38" height="20" rx="5" fill="${ac.bg}" stroke="${ac.st}" stroke-width="1"/>` +
      `<text x="53" y="${ry + 19.5}" text-anchor="middle" fill="${ac.fg}" class="m" font-size="9.5" font-weight="700">${esc(t.tag)}</text>` +
      `<text x="84" y="${ry + 20}" fill="${c.ink}" class="s" font-size="12" font-weight="700">${esc(t.title)}</text>` +
      `<text x="192" y="${ry + 20}" fill="${c.muted}" class="m" font-size="10.2">· ${esc(t.detail)}</text>`;
  });

  const body =
    `    <text x="26" y="34" fill="${c.muted}" class="m" font-size="10.5" letter-spacing="1.2">02 / ACTIVE TRACKS</text>\n` +
    `    ${badge.svg}\n` +
    `    ${rowsSvg}`;

  return cardShell(W, H, `Active development tracks (${mode})`, c, '', body);
}

function renderActivity(data, mode) {
  const c = theme(mode);
  const W = 920;
  const H = 296;
  const days = data.calendar || [];
  const max = Math.max(1, ...days.map(d => d.contributionCount || 0));
  const weekCount = days.length ? Math.max(1, ...days.map(d => d.weekIndex || 0)) + 1 : 53;
  const cell = 10;
  const gap = 3;
  const stepPx = cell + gap;
  const y0 = 78;
  const gridWidth = weekCount * cell + (weekCount - 1) * gap;
  const x0 = Math.max(52, Math.round((W - gridWidth) / 2));

  const snake = buildSnakePath(days, weekCount);
  const animCssParts = [
    `:root{--ce:${c.empty};--c1:${c.levels[0]};--c2:${c.levels[1]};--c3:${c.levels[2]};--c4:${c.levels[3]};--cs:${c.snake}}`,
    `.label{font-size:10.5px;letter-spacing:1.2px}`,
    `.small{font-size:11.5px}.body{font-size:12.5px}`,
    `.c{shape-rendering:geometricPrecision;fill:var(--ce);animation:none ${snake.durationMs}ms linear infinite}`,
    `.s-seg{shape-rendering:geometricPrecision;fill:var(--cs);animation:none ${snake.durationMs}ms linear infinite}`
  ];

  let activeCounter = 0;
  let gridSvg = '';
  let monthSvg = '';
  if (days.length) {
    const seen = new Set();
    let lastMonthX = -999;
    for (const day of days) {
      const m = day.date.slice(0, 7);
      const mx = x0 + (day.weekIndex || 0) * stepPx;
      if (!seen.has(m)) {
        seen.add(m);
        if (mx - lastMonthX >= 28 && mx <= x0 + gridWidth - 18) {
          const name = new Date(day.date + 'T00:00:00Z').toLocaleString('en', { month: 'short', timeZone: 'UTC' });
          monthSvg += `<text x="${mx}" y="67" fill="${c.muted}" class="m" font-size="10.5">${name}</text>`;
          lastMonthX = mx;
        }
      }
      const level = levelFor(day.contributionCount, max);
      const gx = (day.weekIndex || 0) * stepPx;
      const gy = day.weekday * stepPx;
      if (level > 0) {
        const key = `${day.weekIndex || 0},${day.weekday}`;
        const cid = `c${activeCounter++}`;
        const stepIdx = snake.hitStep.get(key) ?? 0;
        const rawP = (stepIdx / snake.totalSteps) * 100;
        const tHit = Math.min(92.0, Math.max(0.4, rawP));
        const tPre = +(tHit - 0.2).toFixed(2);
        const tFlash = +(tHit + 1.1).toFixed(2);
        const tLit = +(tHit + 2.0).toFixed(2);
        animCssParts.push(
          `@keyframes ${cid}{0%,${tPre}%{fill:var(--ce)}${tHit.toFixed(2)}%,${tFlash}%{fill:var(--cs)}${tLit}%,96.5%{fill:var(--c${level})}99.5%,100%{fill:var(--ce)}}`,
          `.c.${cid}{animation-name:${cid}}`
        );
        gridSvg += `<rect class="c ${cid}" x="${gx}" y="${gy}" width="${cell}" height="${cell}" rx="2"/>`;
      } else {
        gridSvg += `<rect x="${gx}" y="${gy}" width="${cell}" height="${cell}" rx="2" fill="${c.empty}"/>`;
      }
    }
  } else {
    for (let w = 0; w < weekCount; w++) {
      for (let d = 0; d < 7; d++) {
        gridSvg += `<rect x="${w * stepPx}" y="${d * stepPx}" width="${cell}" height="${cell}" rx="2" fill="${c.empty}"/>`;
      }
    }
  }

  const segments = [
    { id: 's0', offset: 0, x: -0.5, y: -0.5, size: 11, rx: 3.2, op: 1 },
    { id: 's1', offset: 1, x: 0.2, y: 0.2, size: 9.6, rx: 2.8, op: 0.88 },
    { id: 's2', offset: 2, x: 0.9, y: 0.9, size: 8.2, rx: 2.4, op: 0.72 },
    { id: 's3', offset: 3, x: 1.6, y: 1.6, size: 6.8, rx: 2.0, op: 0.52 }
  ];
  let snakeSvg = '';
  for (const seg of segments) {
    const kf = buildSegmentKeyframes(snake.path, snake.totalSteps, seg.offset, stepPx);
    animCssParts.push(`@keyframes ${seg.id}{${kf}}.s-seg.${seg.id}{animation-name:${seg.id}}`);
    snakeSvg += `<rect class="s-seg ${seg.id}" x="${seg.x}" y="${seg.y}" width="${seg.size}" height="${seg.size}" rx="${seg.rx}" opacity="${seg.op}"/>`;
  }

  const contribText = data.totals.contributions === null
    ? 'SYNC PENDING'
    : `${fmt(data.totals.contributions)} CONTRIBUTIONS`;

  const labelX = Math.max(26, x0 - 24);
  const langs = (data.languages || []).slice(0, 5);
  const barX = 26;
  const barW = 868;
  const barY = 212;
  const barH = 11;
  const barColors = [c.cyan, c.emerald, c.amber, c.sky, c.subtle];

  let bx = barX;
  let barSegs = '';
  for (let i = 0; i < langs.length; i++) {
    const w = barW * (langs[i].percent / 100);
    barSegs += `<rect x="${bx.toFixed(1)}" y="${barY}" width="${Math.max(1, w).toFixed(1)}" height="${barH}" fill="${barColors[i] || c.subtle}"/>`;
    bx += w;
  }

  let legendSvg = '';
  let lx = 26;
  for (let i = 0; i < langs.length; i++) {
    const l = langs[i];
    const col = barColors[i] || c.subtle;
    const text = `${l.name} ${l.percent.toFixed(1)}%`;
    legendSvg +=
      `<circle cx="${lx + 4}" cy="243" r="3.5" fill="${col}"/>` +
      `<text x="${lx + 13}" y="247" fill="${i === 0 ? c.ink : c.muted}" class="m small" font-weight="${i === 0 ? '600' : '400'}">${esc(text)}</text>`;
    lx += Math.min(186, Math.max(118, 34 + text.length * 7.1));
  }

  const secondary = data.totals.contributions === null
    ? `repositories ${fmt(data.user.repositories)}   followers ${fmt(data.user.followers)}`
    : `commits ${fmt(data.totals.commits)}   PR ${fmt(data.totals.pullRequests)}   issues ${fmt(data.totals.issues)}   reviews ${fmt(data.totals.reviews)}`;

  const defs = `<clipPath id="barClip"><rect x="${barX}" y="${barY}" width="${barW}" height="${barH}" rx="4"/></clipPath>`;

  const body =
    `    <text x="26" y="34" fill="${c.muted}" class="m label">03 / ACTIVITY &amp; CODE MASS</text>\n` +
    `    <text x="894" y="34" text-anchor="end" fill="${c.ink}" class="m body" font-weight="600">${esc(contribText)}</text>\n` +
    `    <line x1="26" y1="48" x2="894" y2="48" stroke="${c.hair}" stroke-width="1"/>\n` +
    `    ${monthSvg}\n` +
    `    <g transform="translate(${x0},${y0})">${gridSvg}${snakeSvg}</g>\n` +
    `    <text x="${labelX}" y="${y0 + 1 * stepPx + 9}" fill="${c.subtle}" class="m" font-size="10">M</text>` +
    `<text x="${labelX}" y="${y0 + 3 * stepPx + 9}" fill="${c.subtle}" class="m" font-size="10">W</text>` +
    `<text x="${labelX}" y="${y0 + 5 * stepPx + 9}" fill="${c.subtle}" class="m" font-size="10">F</text>\n` +
    `    <line x1="26" y1="181" x2="894" y2="181" stroke="${c.hair}" stroke-width="1"/>\n` +
    `    <text x="26" y="201" fill="${c.muted}" class="m label">CODE MASS / OWN PUBLIC REPOSITORIES</text>\n` +
    `    <rect x="${barX}" y="${barY}" width="${barW}" height="${barH}" rx="4" fill="${c.empty}"/>\n` +
    `    <g clip-path="url(#barClip)">${barSegs}</g>\n` +
    `    ${legendSvg}\n` +
    `    <text x="26" y="272" fill="${c.subtle}" class="m small">${esc(secondary)}</text>`;

  return cardShell(W, H, `${data.user.login} rolling year GitHub activity (${mode})`, c, animCssParts.join(''), body, defs);
}

function renderStack(mode) {
  const c = theme(mode);
  const W = 920;
  const H = 178;
  const cols = [
    {
      title: 'LANGUAGES',
      accent: 'cyan',
      lines: ['TypeScript · JavaScript', 'Rust · Go · PHP', 'Kotlin · Python']
    },
    {
      title: 'WEB & 3D',
      accent: 'emerald',
      lines: ['Next.js · React · Vite', 'Laravel · Inertia.js', 'Tailwind · Three.js']
    },
    {
      title: 'MOBILE & SYS',
      accent: 'amber',
      lines: ['Jetpack Compose', 'Expo · WebView2', 'FastAPI · REST APIs']
    },
    {
      title: 'INFRA & CRAFT',
      accent: 'sky',
      lines: ['Git · Docker · MCP', 'Supabase · Firebase', 'Figma · UI/UX Design']
    }
  ];

  let colsSvg = '';
  cols.forEach((col, i) => {
    const x = 24 + i * (206 + 16);
    const ac = accentTokens(c, col.accent);
    colsSvg +=
      `<rect x="${x}" y="52" width="206" height="106" rx="10" fill="${c.surface}" stroke="${c.border}" stroke-width="1"/>` +
      `<circle cx="${x + 16}" cy="72" r="3.5" fill="${ac.fg}"/>` +
      `<text x="${x + 26}" y="75.5" fill="${c.ink}" class="m" font-size="10.5" font-weight="700" letter-spacing="0.9">${esc(col.title)}</text>` +
      `<line x1="${x + 14}" y1="86" x2="${x + 192}" y2="86" stroke="${c.hair}" stroke-width="1"/>` +
      col.lines.map((line, li) =>
        `<text x="${x + 16}" y="${107 + li * 20}" fill="${c.muted}" class="s" font-size="12">${esc(line)}</text>`
      ).join('');
  });

  const body =
    `    <text x="26" y="34" fill="${c.muted}" class="m" font-size="10.5" letter-spacing="1.2">04 / TECH STACK</text>\n` +
    `    <text x="894" y="34" text-anchor="end" fill="${c.subtle}" class="m" font-size="10.5" letter-spacing="1.2">CORE TOOLKIT</text>\n` +
    `    ${colsSvg}`;

  return cardShell(W, H, `AdhaRafi core tech stack (${mode})`, c, '', body);
}

const PROJECTS = [
  {
    id: 'mcp',
    num: '01',
    category: 'AI TOOLING',
    title: 'Antigravity MCP Pack',
    desc1: '39 MCP servers, 7 bundles & a',
    desc2: 'zero-dep Node.js CLI installer.',
    tags: ['Node.js', 'MCP', 'CLI'],
    accent: 'cyan'
  },
  {
    id: 'brave',
    num: '02',
    category: 'SYSTEMS',
    title: 'brave-rust',
    badge: 'v0.2.0',
    desc1: '~4.1 MB bloat-free Windows',
    desc2: 'browser with Shields & MV3.',
    tags: ['Rust', 'WebView2', 'MV3'],
    accent: 'amber'
  },
  {
    id: 'portfolio',
    num: '03',
    category: '3D WEB',
    title: 'Personal Portfolio',
    badge: 'LIVE',
    desc1: 'Interactive developer & UI/UX',
    desc2: 'showcase with 3D WebGL scenes.',
    tags: ['Next.js', 'Three.js', 'TS'],
    accent: 'emerald'
  },
  {
    id: 'villa',
    num: '04',
    category: 'GAME DEV',
    title: 'Villa Mawar',
    badge: 'PLAY',
    desc1: '2D pixel-art detective mystery',
    desc2: 'with Canvas & math puzzles.',
    tags: ['Canvas', 'Pixel Art', 'Game'],
    accent: 'sky'
  },
  {
    id: 'laravelgo',
    num: '05',
    category: 'BACKEND',
    title: 'Laravel for Go',
    desc1: 'Full-stack Go web architecture',
    desc2: 'paired with Inertia.js & React.',
    tags: ['Go', 'Inertia', 'React'],
    accent: 'cyan'
  },
  {
    id: 'wengpixel',
    num: '06',
    category: 'ANDROID',
    title: 'WengPixel',
    desc1: 'Native Android AI background',
    desc2: 'remover & image upscaler app.',
    tags: ['Kotlin', 'Compose', 'FastAPI'],
    accent: 'emerald'
  }
];

function renderProjectCard(proj, mode) {
  const c = theme(mode);
  const W = 306;
  const H = 184;
  const ac = accentTokens(c, proj.accent);

  let badgeSvg = '';
  if (proj.badge) {
    const bw = Math.max(36, Math.round(proj.badge.length * 5.8 + 12));
    const bx = 266 - bw;
    badgeSvg =
      `<rect x="${bx}" y="19" width="${bw}" height="18" rx="4.5" fill="${ac.bg}" stroke="${ac.st}" stroke-width="1"/>` +
      `<text x="${bx + bw / 2}" y="31.5" text-anchor="middle" fill="${ac.fg}" class="m" font-size="9" font-weight="700">${esc(proj.badge)}</text>`;
  }

  let px = 22;
  let tagsSvg = '';
  for (const tag of proj.tags) {
    const p = pill(px, 142, tag, {
      bg: c.surface,
      stroke: c.border,
      fg: c.muted,
      h: 20,
      rx: 5,
      fontSize: 9.8,
      padX: 8,
      charW: 5.8,
      cls: 'm',
      weight: '500'
    });
    tagsSvg += p.svg;
    px += p.w + 6;
  }

  const body =
    `    <text x="22" y="32" fill="${c.subtle}" class="m" font-size="10" letter-spacing="0.9">${esc(proj.num)} · ${esc(proj.category)}</text>\n` +
    `    ${badgeSvg}\n` +
    `    <text x="284" y="32" text-anchor="end" fill="${c.muted}" class="m" font-size="12">↗</text>\n` +
    `    <rect x="22" y="48" width="3" height="28" rx="1.5" fill="${ac.fg}"/>\n` +
    `    <text x="34" y="67" fill="${c.ink}" class="s" font-size="16" font-weight="700">${esc(proj.title)}</text>\n` +
    `    <text x="22" y="96" fill="${c.muted}" class="s" font-size="12">${esc(proj.desc1)}</text>\n` +
    `    <text x="22" y="114" fill="${c.muted}" class="s" font-size="12">${esc(proj.desc2)}</text>\n` +
    `    <line x1="22" y1="132" x2="284" y2="132" stroke="${c.hair}" stroke-width="1"/>\n` +
    `    ${tagsSvg}`;

  return cardShell(W, H, `${proj.title}: ${proj.desc1} ${proj.desc2} (${mode})`, c, '', body);
}

const CONNECTS = [
  { id: 'portfolio', label: 'Portfolio', subtitle: 'portofolio-adharafi.vercel.app', accent: 'cyan' },
  { id: 'github', label: 'Repositories', subtitle: 'github.com/AdhaRafi', accent: 'emerald' },
  { id: 'instagram', label: 'Instagram', subtitle: '@rafiiwow_', accent: 'amber' }
];

function renderConnectCard(item, mode) {
  const c = theme(mode);
  const W = 306;
  const H = 76;
  const ac = accentTokens(c, item.accent);

  const body =
    `    <circle cx="28" cy="38" r="4.5" fill="${ac.fg}"/>\n` +
    `    <text x="44" y="34" fill="${c.ink}" class="s" font-size="14" font-weight="700">${esc(item.label)}</text>\n` +
    `    <text x="44" y="52" fill="${c.muted}" class="m" font-size="11">${esc(item.subtitle)}</text>\n` +
    `    <text x="276" y="42" text-anchor="end" fill="${c.subtle}" class="m" font-size="13">↗</text>`;

  return cardShell(W, H, `${item.label}: ${item.subtitle} (${mode})`, c, '', body, '', 14);
}

function renderAllCards(data) {
  const outputs = [];
  for (const mode of ['dark', 'light']) {
    outputs.push([`hero-${mode}.svg`, renderHero(data, mode)]);
    outputs.push([`stats-${mode}.svg`, renderStats(data, mode)]);
    outputs.push([`focus-${mode}.svg`, renderFocus(data, mode)]);
    outputs.push([`activity-${mode}.svg`, renderActivity(data, mode)]);
    outputs.push([`stack-${mode}.svg`, renderStack(mode)]);
    for (const proj of PROJECTS) {
      outputs.push([`proj-${proj.id}-${mode}.svg`, renderProjectCard(proj, mode)]);
    }
    for (const item of CONNECTS) {
      outputs.push([`connect-${item.id}-${mode}.svg`, renderConnectCard(item, mode)]);
    }
  }
  return outputs;
}

const EXPECTED_FILES = [
  'hero', 'stats', 'focus', 'activity', 'stack',
  ...PROJECTS.map(p => `proj-${p.id}`),
  ...CONNECTS.map(i => `connect-${i.id}`)
].flatMap(name => [`${name}-dark.svg`, `${name}-light.svg`]);

async function fetchGraphQLData() {
  const now = new Date();
  const from = new Date(Date.UTC(
    now.getUTCFullYear() - 1,
    now.getUTCMonth(),
    now.getUTCDate(),
    now.getUTCHours(),
    now.getUTCMinutes(),
    now.getUTCSeconds()
  )).toISOString();
  const to = now.toISOString();

  const query = `
  query Profile($login:String!, $from:DateTime!, $to:DateTime!) {
    user(login:$login) {
      login
      name
      url
      followers { totalCount }
      repositories(first:100, ownerAffiliations:OWNER, privacy:PUBLIC, isFork:false, orderBy:{field:UPDATED_AT,direction:DESC}) {
        totalCount
        nodes {
          languages(first:10, orderBy:{field:SIZE,direction:DESC}) {
            edges { size node { name } }
          }
        }
      }
      contributionsCollection(from:$from, to:$to) {
        totalCommitContributions
        totalIssueContributions
        totalPullRequestContributions
        totalPullRequestReviewContributions
        contributionCalendar {
          totalContributions
          weeks {
            contributionDays { date contributionCount weekday }
          }
        }
      }
    }
  }`;

  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      authorization: `bearer ${token}`,
      'content-type': 'application/json',
      'user-agent': 'adharafi-profile-readme'
    },
    body: JSON.stringify({ query, variables: { login, from, to } })
  });
  if (!res.ok) throw new Error(`GitHub GraphQL HTTP ${res.status}: ${await res.text()}`);
  const payload = await res.json();
  if (payload.errors) throw new Error(JSON.stringify(payload.errors));

  const u = payload.data?.user;
  if (!u) throw new Error(`GitHub user ${login} not found`);

  const langMap = new Map();
  for (const repo of u.repositories.nodes || []) {
    for (const edge of repo.languages?.edges || []) {
      langMap.set(edge.node.name, (langMap.get(edge.node.name) || 0) + edge.size);
    }
  }
  const langTotal = [...langMap.values()].reduce((a, b) => a + b, 0) || 1;
  const languages = [...langMap.entries()]
    .map(([name, bytes]) => ({ name, bytes, percent: (bytes / langTotal) * 100 }))
    .sort((a, b) => b.bytes - a.bytes)
    .slice(0, 5);

  const cc = u.contributionsCollection;
  const calendar = cc.contributionCalendar.weeks.flatMap((w, weekIndex) =>
    w.contributionDays.map(d => ({ ...d, weekIndex }))
  );

  return {
    generatedAt: to,
    range: { from, to },
    user: {
      login: u.login,
      name: u.name || u.login,
      url: u.url,
      repositories: u.repositories.totalCount,
      followers: u.followers.totalCount
    },
    totals: {
      contributions: cc.contributionCalendar.totalContributions,
      commits: cc.totalCommitContributions,
      pullRequests: cc.totalPullRequestContributions,
      issues: cc.totalIssueContributions,
      reviews: cc.totalPullRequestReviewContributions
    },
    calendar,
    languages
  };
}

async function fetchRestFallbackData() {
  const ua = { 'user-agent': 'adharafi-profile-readme' };
  const [userRes, reposRes] = await Promise.all([
    fetch(`https://api.github.com/users/${encodeURIComponent(login)}`, { headers: ua }),
    fetch(`https://api.github.com/users/${encodeURIComponent(login)}/repos?per_page=100&type=owner`, { headers: ua })
  ]);
  if (!userRes.ok) throw new Error(`GitHub user REST HTTP ${userRes.status}`);
  if (!reposRes.ok) throw new Error(`GitHub repos REST HTTP ${reposRes.status}`);

  const u = await userRes.json();
  const repos = (await reposRes.json()).filter(r => !r.fork && !r.private);

  const langMap = new Map();
  await Promise.all(repos.map(async repo => {
    const lr = await fetch(repo.languages_url, { headers: ua });
    if (!lr.ok) return;
    const obj = await lr.json();
    for (const [lang, bytes] of Object.entries(obj)) {
      langMap.set(lang, (langMap.get(lang) || 0) + bytes);
    }
  }));

  const langTotal = [...langMap.values()].reduce((a, b) => a + b, 0) || 1;
  const languages = [...langMap.entries()]
    .map(([name, bytes]) => ({ name, bytes, percent: (bytes / langTotal) * 100 }))
    .sort((a, b) => b.bytes - a.bytes)
    .slice(0, 5);

  return {
    generatedAt: new Date().toISOString(),
    range: null,
    user: {
      login: u.login,
      name: u.name || u.login,
      url: u.html_url,
      repositories: repos.length,
      followers: u.followers || 0
    },
    totals: {
      contributions: null,
      commits: 0,
      pullRequests: 0,
      issues: 0,
      reviews: 0
    },
    calendar: [],
    languages
  };
}

function meaningfulData(d) {
  const copy = structuredClone(d);
  delete copy.generatedAt;
  delete copy.range;
  return copy;
}

async function fileExists(url) {
  try {
    await fs.access(url);
    return true;
  } catch {
    return false;
  }
}

let data;
if (fromCache) {
  data = JSON.parse(await fs.readFile(dataUrl, 'utf8'));
} else if (token) {
  data = await fetchGraphQLData();
} else if (useRestFallback) {
  data = await fetchRestFallbackData();
} else {
  throw new Error('GITHUB_TOKEN or PROFILE_TOKEN is required (or pass --from-cache / --fallback-rest)');
}

await fs.mkdir(outDirUrl, { recursive: true });

let previousData = null;
try {
  previousData = JSON.parse(await fs.readFile(dataUrl, 'utf8'));
} catch {}

const checks = await Promise.all(EXPECTED_FILES.map(file => fileExists(new URL(file, outDirUrl))));
const svgsPresent = checks.every(Boolean);

if (
  !forceWrite &&
  svgsPresent &&
  previousData &&
  JSON.stringify(meaningfulData(previousData)) === JSON.stringify(meaningfulData(data))
) {
  console.log(`No meaningful activity changes for ${login}; skipping SVG write.`);
  process.exit(0);
}

if (!fromCache) {
  await fs.writeFile(dataUrl, JSON.stringify(data, null, 2) + '\n', 'utf8');
}

const outputs = renderAllCards(data);
await Promise.all(outputs.map(([file, svg]) => fs.writeFile(new URL(file, outDirUrl), svg, 'utf8')));

console.log(`Generated ${outputs.length} Bento SVGs for ${login} (contributions=${data.totals.contributions ?? 'pending'}, langs=${data.languages.length})`);
