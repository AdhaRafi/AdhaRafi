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

// Distinct AdhaRafi color-blocked palette
const CHARCOAL = '#121214';
const CREAM = '#F4F1EA';
const MUTED_DARK = '#A19E97';
const COBALT = '#0057FF';
const COBALT_GLOW = '#3D82FF';
const ROYAL = '#0047D6';
const MINT = '#2EF2A8';
const CORAL = '#FF5A36';
const GOLD = '#FFC83D';
const SKY = '#00C2FF';

function surfaceTheme(mode) {
  return mode === 'light' ? {
    card: '#FFFFFF',
    surface: '#F4F1EA',
    border: '#E5E1D8',
    hair: '#ECE8DF',
    ink: '#121214',
    muted: '#57534E',
    subtle: '#78716C',
    empty: '#ECE9E2',
    levels: ['#A7F3D0', '#34D399', '#10B981', '#0057FF'],
    snake: COBALT,
    ring: COBALT,
    badgeDark: CHARCOAL,
    badgeInk: CREAM
  } : {
    card: '#161618',
    surface: '#1F1F23',
    border: '#2A2A2E',
    hair: '#26262B',
    ink: '#F4F1EA',
    muted: '#A19E97',
    subtle: '#77746E',
    empty: '#202025',
    levels: ['#103D31', '#146B53', '#1EA87A', '#2EF2A8'],
    snake: MINT,
    ring: MINT,
    badgeDark: CREAM,
    badgeInk: CHARCOAL
  };
}

const ANIM_CSS =
  `.s{font-family:'Segoe UI',-apple-system,BlinkMacSystemFont,Helvetica,Arial,sans-serif}` +
  `.m{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}` +
  `@keyframes rise{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}` +
  `@keyframes fade{from{opacity:0}to{opacity:1}}` +
  `@keyframes pop{from{opacity:0;transform:scale(.82)}to{opacity:1;transform:scale(1)}}` +
  `@keyframes spin{from{opacity:0;transform:scale(.88) rotate(-14deg)}to{opacity:1;transform:none}}` +
  `@keyframes drift{from{opacity:0;transform:translate(16px,16px)}to{opacity:1;transform:none}}` +
  `@keyframes float{0%,100%{transform:translateY(0)}50%{transform:translateY(-8px)}}` +
  `@keyframes grow{from{transform:scaleY(0)}to{transform:scaleY(1)}}` +
  `.rise{animation:rise .7s cubic-bezier(.2,.8,.2,1) both}` +
  `.fade{animation:fade .8s ease-out both}` +
  `.pop{transform-box:fill-box;transform-origin:center;animation:pop .7s cubic-bezier(.3,1.35,.5,1) both}` +
  `.spin{transform-box:fill-box;transform-origin:center;animation:spin .9s cubic-bezier(.2,.8,.2,1) both}` +
  `.drift{animation:drift .9s cubic-bezier(.2,.8,.2,1) both}` +
  `.float{animation:float 5.2s ease-in-out infinite}` +
  `.grow{transform-box:fill-box;transform-origin:bottom;animation:grow .75s cubic-bezier(.2,.8,.2,1) both}`;

function squircle(w, h, r, x = 0, y = 0) {
  const cr = Math.min(r, w / 2, h / 2);
  const k = +(cr * 0.09).toFixed(2);
  const x2 = x + w;
  const y2 = y + h;
  return `M${x + cr} ${y}H${x2 - cr}C${x2 - k} ${y} ${x2} ${y + k} ${x2} ${y + cr}V${y2 - cr}C${x2} ${y2 - k} ${x2 - k} ${y2} ${x2 - cr} ${y2}H${x + cr}C${x + k} ${y2} ${x} ${y2 - k} ${x} ${y2 - cr}V${y + cr}C${x} ${y + k} ${x + k} ${y} ${x + cr} ${y}Z`;
}

function sparkle(cx, cy, r, fill) {
  const c = +(r * 0.22).toFixed(2);
  return `M${cx} ${cy - r}C${cx + c} ${cy - c} ${cx + c} ${cy - c} ${cx + r} ${cy}C${cx + c} ${cy + c} ${cx + c} ${cy + c} ${cx} ${cy + r}C${cx - c} ${cy + c} ${cx - c} ${cy + c} ${cx - r} ${cy}C${cx - c} ${cy - c} ${cx - c} ${cy - c} ${cx} ${cy - r}Z`;
}

function cardFrame(W, H, title, fill, stroke, r, extraCss, clippedBg, foreground) {
  const iw = W - 16;
  const ih = H - 16;
  const d = squircle(iw, ih, r);
  const strokeAttr = stroke ? ` stroke="${stroke}" stroke-width="1"` : '';
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}">\n` +
    `<title>${esc(title)}</title>\n` +
    `<style>${ANIM_CSS}${extraCss || ''}</style>\n` +
    `<defs><clipPath id="card"><path d="${d}"/></clipPath></defs>\n` +
    `<g transform="translate(8 8)">\n` +
    `<path d="${d}" fill="${fill}"${strokeAttr}/>\n` +
    `<g clip-path="url(#card)">${clippedBg || ''}</g>\n` +
    `${foreground}\n` +
    `</g>\n` +
    `</svg>\n`
  );
}

function pillEl(x, y, text, { bg, stroke = '', fg, h = 24, rx = 12, fontSize = 11, padX = 12, charW = 6.3, cls = 'm', weight = '600', fixedW = 0 }) {
  const w = fixedW || Math.max(36, Math.round(text.length * charW + padX * 2));
  const ty = +(y + h / 2 + fontSize * 0.34).toFixed(1);
  const st = stroke ? ` stroke="${stroke}" stroke-width="1"` : '';
  return {
    w,
    svg:
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${bg}"${st}/>` +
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

function computeActivityStats(calendar = []) {
  let longestStreak = 0;
  let cur = 0;
  let activeDays = 0;
  let maxDay = 0;
  let maxDate = '';
  const buckets = new Map();

  for (const day of calendar) {
    const cnt = day.contributionCount || 0;
    const ym = day.date.slice(0, 7);
    buckets.set(ym, (buckets.get(ym) || 0) + cnt);
    if (cnt > 0) {
      activeDays++;
      cur++;
      if (cur > longestStreak) longestStreak = cur;
      if (cnt > maxDay) {
        maxDay = cnt;
        maxDate = day.date;
      }
    } else {
      cur = 0;
    }
  }

  const monthly = [...buckets.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-12);

  return { longestStreak, activeDays, maxDay, maxDate, monthly };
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

// Inline monochrome 24x24 icon paths
const ICONS = {
  globe: 'M12 1.5a10.5 10.5 0 1 0 0 21 10.5 10.5 0 0 0 0-21Zm7.9 9.5h-3.4a16 16 0 0 0-1.6-6.6A8.5 8.5 0 0 1 19.9 11ZM12 3.6c1 1.2 2.3 3.8 2.5 7.4h-5C9.7 7.4 11 4.8 12 3.6ZM9.1 4.4A16 16 0 0 0 7.5 11H4.1a8.5 8.5 0 0 1 5-6.6ZM4.1 13h3.4a16 16 0 0 0 1.6 6.6A8.5 8.5 0 0 1 4.1 13Zm7.9 7.4c-1-1.2-2.3-3.8-2.5-7.4h5c-.2 3.6-1.5 6.2-2.5 7.4Zm2.9-.8a16 16 0 0 0 1.6-6.6h3.4a8.5 8.5 0 0 1-5 6.6Z',
  github: 'M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12',
  instagram: 'M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z',
  layers: 'M12 2 2 7l10 5 10-5-10-5ZM2 12l10 5 10-5M2 17l10 5 10-5'
};

// --- A. Always-Vivid Color-Blocked Cards ---

function renderHero(data) {
  const bg =
    `<g class="fade" style="animation-delay:0.00s">` +
    `<filter id="hbl" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="64"/></filter>` +
    `<circle cx="740" cy="120" r="155" fill="${COBALT}" fill-opacity="0.6" filter="url(#hbl)"/></g>` +
    `<g class="pop" style="animation-delay:0.10s"><g class="float" style="animation-delay:0.9s">` +
    `<circle cx="736" cy="196" r="112" fill="${MINT}"/></g></g>` +
    `<g class="spin" style="animation-delay:0.22s"><g transform="rotate(-14 592 294)">` +
    `<path d="${squircle(108, 108, 28, 538, 240)}" fill="${COBALT}"/></g></g>` +
    `<g class="drift" style="animation-delay:0.32s">` +
    `<path d="M884 404L719 404A165 165 0 0 1 884 239Z" fill="${CORAL}"/></g>` +
    `<g class="spin" style="animation-delay:0.42s"><path d="${sparkle(614, 112, 20, GOLD)}" fill="${GOLD}"/></g>` +
    `<g class="spin" style="animation-delay:0.50s"><path d="${sparkle(824, 74, 11, CREAM)}" fill="${CREAM}"/></g>`;

  const p1 = pillEl(46, 268, 'Full-Stack & Go', { bg: MINT, fg: CHARCOAL, h: 34, rx: 17, fontSize: 12, padX: 16, charW: 6.4, cls: 's', weight: '800' });
  const p2 = pillEl(46 + p1.w + 10, 268, 'Rust & 3D WebGL', { bg: '#1E1E24', stroke: '#34343D', fg: CREAM, h: 34, rx: 17, fontSize: 12, padX: 16, charW: 6.4, cls: 's', weight: '700' });
  const p3 = pillEl(46 + p1.w + 10 + p2.w + 10, 268, 'Android & MCP', { bg: '#1E1E24', stroke: '#34343D', fg: CREAM, h: 34, rx: 17, fontSize: 12, padX: 16, charW: 6.4, cls: 's', weight: '700' });

  const fg =
    `<g class="fade" style="animation-delay:0.06s">` +
    `<circle cx="51" cy="62" r="4.5" fill="${MINT}"/>` +
    `<text x="64" y="66" fill="${MINT}" class="m" font-size="11.5" font-weight="700" letter-spacing="1.2">ADHA RAFI N. · INDONESIA</text></g>` +
    `<g class="rise" style="animation-delay:0.12s">` +
    `<text x="46" y="152" fill="${CREAM}" class="s" font-size="64" font-weight="900" letter-spacing="-2.4">Adha Rafi.</text></g>` +
    `<g class="rise" style="animation-delay:0.20s">` +
    `<text x="46" y="198" fill="${CREAM}" fill-opacity="0.92" class="s" font-size="23" font-weight="700" letter-spacing="-0.5">Full-Stack, Rust, 3D Web &amp; AI.</text></g>` +
    `<g class="rise" style="animation-delay:0.26s">` +
    `<text x="46" y="236" fill="${MUTED_DARK}" class="s" font-size="14.5">Crafting web apps, lightweight desktop tools, Android UI &amp; MCP workflows.</text></g>` +
    `<g class="rise" style="animation-delay:0.34s">${p1.svg}${p2.svg}${p3.svg}</g>` +
    `<g class="fade" style="animation-delay:0.44s">` +
    `<text x="46" y="362" fill="${MUTED_DARK}" class="m" font-size="12">@AdhaRafi · portofolio-adharafi.vercel.app ↗</text></g>`;

  return cardFrame(900, 420, `${data.user.name} — Full-Stack, Rust, 3D Web & AI`, CHARCOAL, '', 44, '', bg, fg);
}

function renderStats(data) {
  const rings = [40, 58, 76, 94, 112]
    .map(r => `<circle cx="404" cy="40" r="${r}" fill="none" stroke="${CREAM}" stroke-width="1.3" stroke-opacity="0.22"/>`)
    .join('');
  const bg =
    `<g class="fade" style="animation-delay:0.00s">` +
    `<filter id="sbl" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="54"/></filter>` +
    `<circle cx="394" cy="60" r="120" fill="${COBALT_GLOW}" fill-opacity="0.9" filter="url(#sbl)"/></g>` +
    `<g class="spin" style="animation-delay:0.15s">${rings}</g>`;

  const contrib = data.totals.contributions === null ? '—' : fmt(data.totals.contributions);
  const commits = data.totals.contributions === null ? '—' : fmt(data.totals.commits);
  const prs = data.totals.contributions === null ? '—' : fmt(data.totals.pullRequests);
  const rows = [
    ['Commits (12m)', commits],
    ['Public Repositories', fmt(data.user.repositories)],
    ['Pull Requests / Followers', `${prs} PRs · ${fmt(data.user.followers)}`]
  ];

  const rowsSvg = rows.map(([lbl, val], i) => {
    const ry = 238 + i * 64;
    return (
      `<g class="rise" style="animation-delay:${(0.28 + i * 0.08).toFixed(2)}s">` +
      `<rect x="36" y="${ry}" width="362" height="54" rx="18" fill="#FFFFFF" fill-opacity="0.13"/>` +
      `<text x="56" y="${ry + 31}" fill="${CREAM}" fill-opacity="0.82" class="s" font-size="13.5" font-weight="600">${esc(lbl)}</text>` +
      `<text x="378" y="${ry + 32}" text-anchor="end" fill="${CREAM}" class="m" font-size="14.5" font-weight="800">${esc(val)}</text>` +
      `</g>`
    );
  }).join('');

  const fg =
    `<g class="fade" style="animation-delay:0.06s">` +
    `<text x="36" y="52" fill="${CREAM}" fill-opacity="0.78" class="m" font-size="11" font-weight="700" letter-spacing="1.2">GITHUB STATS · 12M ROLLING</text></g>` +
    `<g class="rise" style="animation-delay:0.12s">` +
    `<text x="36" y="164" fill="${CREAM}" class="s" font-size="86" font-weight="900" letter-spacing="-3">${esc(contrib)}</text></g>` +
    `<g class="rise" style="animation-delay:0.20s">` +
    `<text x="36" y="200" fill="${MINT}" class="s" font-size="22" font-weight="800" letter-spacing="-0.4">contributions shipped</text></g>` +
    rowsSvg;

  return cardFrame(450, 460, `GitHub stats: ${contrib} contributions in last 12 months`, COBALT, '', 44, '', bg, fg);
}

function renderStreak(data) {
  const st = computeActivityStats(data.calendar);
  const squiggle = 'M252 38q8 -8 16 0q8 8 16 0q8 -8 16 0q8 8 16 0q8 -8 16 0q8 8 16 0q8 -8 16 0q8 8 16 0';
  const bg =
    `<g class="fade" style="animation-delay:0.00s">` +
    `<filter id="kbl" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="48"/></filter>` +
    `<circle cx="394" cy="400" r="110" fill="#FFFFFF" fill-opacity="0.52" filter="url(#kbl)"/></g>` +
    `<g class="fade" style="animation-delay:0.25s">` +
    `<path d="${squiggle}" fill="none" stroke="${CHARCOAL}" stroke-width="3" stroke-linecap="round" stroke-opacity="0.18"/></g>`;

  const streakText = st.longestStreak > 0 ? `${st.longestStreak}d` : '—';
  const maxMonth = Math.max(1, ...st.monthly.map(([, v]) => v));
  const bars = [];
  const offset = 12 - st.monthly.length;
  for (let i = 0; i < 12; i++) {
    const entry = i >= offset ? st.monthly[i - offset] : null;
    const val = entry ? entry[1] : 0;
    const bh = val > 0 ? Math.max(10, Math.round((val / maxMonth) * 76)) : 6;
    const bx = 38 + i * 30.5;
    const by = 398 - bh;
    const fill = val === 0 ? '#121214' : (val === maxMonth ? COBALT : CHARCOAL);
    const op = val === 0 ? '0.16' : '0.94';
    bars.push(`<rect class="grow" style="animation-delay:${(0.32 + i * 0.03).toFixed(2)}s" x="${bx.toFixed(1)}" y="${by}" width="22" height="${bh}" rx="6" fill="${fill}" fill-opacity="${op}"/>`);
  }

  const fg =
    `<g class="fade" style="animation-delay:0.06s">` +
    `<text x="36" y="52" fill="${CHARCOAL}" fill-opacity="0.7" class="m" font-size="11" font-weight="700" letter-spacing="1.2">ACTIVITY &amp; STREAK</text></g>` +
    `<g class="rise" style="animation-delay:0.12s">` +
    `<text x="36" y="164" fill="${CHARCOAL}" class="s" font-size="86" font-weight="900" letter-spacing="-3">${esc(streakText)}</text></g>` +
    `<g class="rise" style="animation-delay:0.20s">` +
    `<text x="36" y="200" fill="${CHARCOAL}" class="s" font-size="19.5" font-weight="800" letter-spacing="-0.4">Longest streak · Always shipping</text></g>` +
    `<g class="rise" style="animation-delay:0.28s">` +
    `<rect x="36" y="226" width="175" height="44" rx="14" fill="${CHARCOAL}" fill-opacity="0.11"/>` +
    `<text x="123.5" y="253" text-anchor="middle" fill="${CHARCOAL}" class="m" font-size="12.5" font-weight="800">${esc(`${st.activeDays} active days`)}</text>` +
    `<rect x="223" y="226" width="175" height="44" rx="14" fill="${CHARCOAL}" fill-opacity="0.11"/>` +
    `<text x="310.5" y="253" text-anchor="middle" fill="${CHARCOAL}" class="m" font-size="12.5" font-weight="800">${esc(`${st.maxDay} best day`)}</text>` +
    `</g>` +
    `<g class="fade" style="animation-delay:0.32s">` +
    `<text x="36" y="302" fill="${CHARCOAL}" fill-opacity="0.65" class="m" font-size="10" font-weight="700" letter-spacing="1">MONTHLY CADENCE · PEAK IN COBALT</text></g>` +
    bars.join('');

  return cardFrame(450, 460, `${streakText} longest streak. Always shipping.`, MINT, '', 44, '', bg, fg);
}

function renderLanguages(data) {
  const langs = (data.languages || []).slice(0, 5);
  const top = langs[0] || { name: 'Code', percent: 0 };
  const palette = [MINT, GOLD, CORAL, SKY, CREAM];

  const bg =
    `<g class="fade" style="animation-delay:0.00s">` +
    `<filter id="lbl" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="72"/></filter>` +
    `<circle cx="770" cy="40" r="160" fill="${SKY}" fill-opacity="0.45" filter="url(#lbl)"/></g>` +
    `<g class="pop" style="animation-delay:0.16s"><g class="float" style="animation-delay:1.1s">` +
    `<circle cx="802" cy="30" r="78" fill="${CORAL}"/></g></g>` +
    `<g class="spin" style="animation-delay:0.28s"><g transform="rotate(-22 678 96)">` +
    `<rect x="628" y="76" width="100" height="40" rx="20" fill="${MINT}"/></g></g>` +
    `<g class="spin" style="animation-delay:0.36s"><path d="${sparkle(566, 70, 14, GOLD)}" fill="${GOLD}"/></g>`;

  let bx = 42;
  const barW = 800;
  let segs = '';
  for (let i = 0; i < langs.length; i++) {
    const w = barW * (langs[i].percent / 100);
    segs += `<rect x="${bx.toFixed(1)}" y="144" width="${Math.max(2, w).toFixed(1)}" height="18" fill="${palette[i] || CREAM}"/>`;
    bx += w;
  }

  let px = 42;
  let pillsSvg = '';
  for (let i = 0; i < langs.length; i++) {
    const l = langs[i];
    const txt = `${l.name} ${l.percent.toFixed(1)}%`;
    const pw = Math.max(82, Math.round(txt.length * 6.9 + 34));
    pillsSvg +=
      `<rect x="${px}" y="184" width="${pw}" height="32" rx="16" fill="#FFFFFF" fill-opacity="0.14"/>` +
      `<circle cx="${px + 16}" cy="200" r="4.5" fill="${palette[i] || CREAM}"/>` +
      `<text x="${px + 28}" y="204" fill="${CREAM}" class="m" font-size="11.5" font-weight="700">${esc(txt)}</text>`;
    px += pw + 10;
  }

  const nameEstW = Math.round(top.name.length * 29.5 + 16);
  const topPctPill = pillEl(42 + nameEstW, 74, `${top.percent.toFixed(1)}%`, {
    bg: MINT,
    fg: CHARCOAL,
    h: 34,
    rx: 17,
    fontSize: 14,
    padX: 16,
    charW: 7.4,
    cls: 'm',
    weight: '800'
  });

  const fg =
    `<defs><clipPath id="langBar"><rect x="42" y="144" width="${barW}" height="18" rx="9"/></clipPath></defs>` +
    `<g class="fade" style="animation-delay:0.06s">` +
    `<text x="42" y="48" fill="${CREAM}" fill-opacity="0.78" class="m" font-size="11" font-weight="700" letter-spacing="1.2">TOP LANGUAGES · OWN PUBLIC REPOSITORIES</text></g>` +
    `<g class="rise" style="animation-delay:0.12s">` +
    `<text x="42" y="116" fill="${CREAM}" class="s" font-size="52" font-weight="900" letter-spacing="-1.8">${esc(top.name)}</text>` +
    `${topPctPill.svg}</g>` +
    `<g class="fade" style="animation-delay:0.24s">` +
    `<rect x="42" y="144" width="${barW}" height="18" rx="9" fill="#FFFFFF" fill-opacity="0.16"/>` +
    `<g clip-path="url(#langBar)">${segs}</g></g>` +
    `<g class="rise" style="animation-delay:0.32s">${pillsSvg}</g>`;

  return cardFrame(900, 266, `Top languages: ${langs.map(l => l.name).join(', ')}`, ROYAL, '', 44, '', bg, fg);
}

function renderFooter() {
  const bg =
    `<g class="fade" style="animation-delay:0.00s">` +
    `<filter id="fbl" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="70"/></filter>` +
    `<circle cx="754" cy="110" r="155" fill="${COBALT}" fill-opacity="0.65" filter="url(#fbl)"/></g>` +
    `<g class="pop" style="animation-delay:0.16s"><g class="float" style="animation-delay:1.2s">` +
    `<circle cx="766" cy="116" r="78" fill="${MINT}"/></g></g>` +
    `<g class="spin" style="animation-delay:0.28s"><g transform="rotate(26 654 196)">` +
    `<rect x="606" y="174" width="96" height="44" rx="22" fill="${CORAL}"/></g></g>` +
    `<g class="spin" style="animation-delay:0.38s"><path d="${sparkle(578, 86, 17, GOLD)}" fill="${GOLD}"/></g>`;

  const fg =
    `<g class="fade" style="animation-delay:0.06s">` +
    `<text x="46" y="56" fill="${MINT}" class="m" font-size="11.5" font-weight="700" letter-spacing="1.2">OPEN FOR COLLAB · LET&apos;S SHIP</text></g>` +
    `<g class="rise" style="animation-delay:0.12s">` +
    `<text x="46" y="124" fill="${CREAM}" class="s" font-size="52" font-weight="900" letter-spacing="-2">Let&apos;s build</text>` +
    `<text x="46" y="182" fill="${CREAM}" class="s" font-size="52" font-weight="900" letter-spacing="-2">something bold.</text></g>` +
    `<g class="rise" style="animation-delay:0.22s">` +
    `<text x="46" y="226" fill="${MUTED_DARK}" class="s" font-size="14.5">Web platforms, Rust desktop apps, Android UI, 3D WebGL &amp; AI tooling.</text></g>`;

  return cardFrame(900, 286, "Let's build something bold.", CHARCOAL, '', 44, '', bg, fg);
}

function renderCta(label, iconPath, badgeBg, badgeInk) {
  const fg =
    `<g class="pop" style="animation-delay:0.00s"><path transform="translate(24 18) scale(1)" d="${iconPath}" fill="${CREAM}"/></g>` +
    `<g class="rise" style="animation-delay:0.06s"><text x="58" y="36" fill="${CREAM}" class="s" font-size="17" font-weight="800" letter-spacing="-0.4">${esc(label)}</text></g>` +
    `<g class="pop" style="animation-delay:0.12s">` +
    `<circle cx="253" cy="30" r="15" fill="${badgeBg}"/>` +
    `<path d="M248.5 34.5L257.5 25.5M250.5 25.5H257.5V32.5" fill="none" stroke="${badgeInk}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></g>`;
  return cardFrame(300, 76, label, CHARCOAL, '', 30, '', '', fg);
}

// --- B. Dark / Light Adaptive Cards ---

function renderActivity(data, mode) {
  const c = surfaceTheme(mode);
  const W = 900;
  const H = 286;
  const iw = W - 16;
  const days = data.calendar || [];
  const max = Math.max(1, ...days.map(d => d.contributionCount || 0));
  const weekCount = days.length ? Math.max(1, ...days.map(d => d.weekIndex || 0)) + 1 : 53;
  const cell = 10;
  const gap = 3;
  const stepPx = cell + gap;
  const gridWidth = weekCount * cell + (weekCount - 1) * gap;
  const x0 = Math.max(54, Math.round((iw - gridWidth) / 2));
  const y0 = 92;

  const snake = buildSnakePath(days, weekCount);
  const animCssParts = [
    `:root{--ce:${c.empty};--c1:${c.levels[0]};--c2:${c.levels[1]};--c3:${c.levels[2]};--c4:${c.levels[3]};--cs:${c.snake}}`,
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
          monthSvg += `<text x="${mx}" y="80" fill="${c.subtle}" class="m" font-size="10.5">${name}</text>`;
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
        gridSvg += `<rect class="c ${cid}" x="${gx}" y="${gy}" width="${cell}" height="${cell}" rx="2.5"/>`;
      } else {
        gridSvg += `<rect x="${gx}" y="${gy}" width="${cell}" height="${cell}" rx="2.5" fill="${c.empty}"/>`;
      }
    }
  } else {
    for (let w = 0; w < weekCount; w++) {
      for (let d = 0; d < 7; d++) {
        gridSvg += `<rect x="${w * stepPx}" y="${d * stepPx}" width="${cell}" height="${cell}" rx="2.5" fill="${c.empty}"/>`;
      }
    }
  }

  const segments = [
    { id: 's0', offset: 0, x: -0.5, y: -0.5, size: 11, rx: 3.4, op: 1 },
    { id: 's1', offset: 1, x: 0.2, y: 0.2, size: 9.6, rx: 3.0, op: 0.88 },
    { id: 's2', offset: 2, x: 0.9, y: 0.9, size: 8.2, rx: 2.5, op: 0.72 },
    { id: 's3', offset: 3, x: 1.6, y: 1.6, size: 6.8, rx: 2.1, op: 0.52 }
  ];
  let snakeSvg = '';
  for (const seg of segments) {
    const kf = buildSegmentKeyframes(snake.path, snake.totalSteps, seg.offset, stepPx);
    animCssParts.push(`@keyframes ${seg.id}{${kf}}.s-seg.${seg.id}{animation-name:${seg.id}}`);
    snakeSvg += `<rect class="s-seg ${seg.id}" x="${seg.x}" y="${seg.y}" width="${seg.size}" height="${seg.size}" rx="${seg.rx}" opacity="${seg.op}"/>`;
  }

  const contribText = data.totals.contributions === null
    ? 'sync pending'
    : `${fmt(data.totals.contributions)} contributions`;
  const summary = data.totals.contributions === null
    ? `${fmt(data.user.repositories)} repositories · ${fmt(data.user.followers)} followers`
    : `${fmt(data.totals.commits)} commits · ${fmt(data.totals.pullRequests)} PRs · ${fmt(data.totals.issues)} issues · ${fmt(data.totals.reviews)} reviews`;

  const legend = [c.empty, ...c.levels]
    .map((col, i) => `<rect x="${764 + i * 14}" y="220" width="10" height="10" rx="2.5" fill="${col}"/>`)
    .join('');

  const labelX = Math.max(30, x0 - 22);
  const fg =
    `<text x="42" y="42" fill="${c.ink}" class="s" font-size="20" font-weight="800" letter-spacing="-0.4">Contribution snake</text>` +
    `<text x="842" y="41" text-anchor="end" fill="${c.subtle}" class="m" font-size="11.5" font-weight="700">${esc(contribText)}</text>` +
    `<line x1="42" y1="56" x2="842" y2="56" stroke="${c.hair}" stroke-width="1"/>` +
    monthSvg +
    `<g transform="translate(${x0},${y0})">${gridSvg}${snakeSvg}</g>` +
    `<text x="${labelX}" y="${y0 + 1 * stepPx + 8.5}" fill="${c.subtle}" class="m" font-size="10">M</text>` +
    `<text x="${labelX}" y="${y0 + 3 * stepPx + 8.5}" fill="${c.subtle}" class="m" font-size="10">W</text>` +
    `<text x="${labelX}" y="${y0 + 5 * stepPx + 8.5}" fill="${c.subtle}" class="m" font-size="10">F</text>` +
    `<line x1="42" y1="198" x2="842" y2="198" stroke="${c.hair}" stroke-width="1"/>` +
    `<text x="42" y="229" fill="${c.muted}" class="m" font-size="11.5">${esc(summary)}</text>` +
    `<text x="754" y="229" text-anchor="end" fill="${c.subtle}" class="m" font-size="10">Less</text>` +
    legend +
    `<text x="842" y="229" text-anchor="end" fill="${c.subtle}" class="m" font-size="10">More</text>`;

  return cardFrame(W, H, `${data.user.login} animated contribution snake (${mode})`, c.card, c.border, 42, animCssParts.join(''), '', fg);
}

function renderNow(mode) {
  const c = surfaceTheme(mode);
  const rings = [40, 56, 72, 88]
    .map(r => `<circle cx="890" cy="-8" r="${r}" fill="none" stroke="${c.ring}" stroke-width="1.5" stroke-opacity="0.48"/>`)
    .join('');
  const bg = `<g class="spin" style="animation-delay:0.25s">${rings}</g>`;

  const cols = [
    ['SHIPPING', 'brave-rust v0.2.0', '~4.1 MB Rust + WebView2 browser', MINT],
    ['AI WORKFLOWS', 'Antigravity MCP Pack', '39 MCP servers & Node CLI', COBALT],
    ['EXPLORING', 'Systems & 3D Web', 'Laravel-Go · Three.js · Compose', CORAL]
  ];
  const colsSvg = cols.map(([kicker, title, desc, dot], i) => {
    const x = 42 + i * 282;
    return (
      `<g class="rise" style="animation-delay:${(0.10 + i * 0.08).toFixed(2)}s">` +
      `<circle cx="${x + 5}" cy="76" r="4" fill="${dot}"/>` +
      `<text x="${x + 16}" y="80" fill="${c.subtle}" class="m" font-size="10.5" font-weight="700" letter-spacing="0.9">${esc(kicker)}</text>` +
      `<text x="${x}" y="110" fill="${c.ink}" class="s" font-size="18.5" font-weight="800" letter-spacing="-0.4">${esc(title)}</text>` +
      `<text x="${x}" y="134" fill="${c.muted}" class="s" font-size="12.5">${esc(desc)}</text>` +
      `</g>`
    );
  }).join('');

  const fg =
    `<g class="rise" style="animation-delay:0.00s">` +
    `<text x="42" y="42" fill="${c.subtle}" class="m" font-size="11" font-weight="700" letter-spacing="1.2">NOW · WHAT I&apos;M WORKING ON</text></g>` +
    colsSvg;

  return cardFrame(900, 196, "Now: what I'm working on", c.card, c.border, 42, '', bg, fg);
}

function renderHeader(title, subtitle, starColor, mode) {
  const c = surfaceTheme(mode);
  const fg =
    `<g class="spin" style="animation-delay:0.10s"><path d="${sparkle(42, 42, 11, starColor)}" fill="${starColor}"/></g>` +
    `<g class="rise" style="animation-delay:0.00s"><text x="64" y="51" fill="${c.ink}" class="s" font-size="28" font-weight="800" letter-spacing="-0.9">${esc(title)}</text></g>` +
    `<g class="fade" style="animation-delay:0.06s"><text x="844" y="47" text-anchor="end" fill="${c.subtle}" class="m" font-size="11.5" letter-spacing="0.5">${esc(subtitle)}</text></g>`;
  return cardFrame(900, 100, title, c.card, c.border, 42, '', '', fg);
}

const PROJECTS = [
  {
    id: 'mcp',
    num: '01',
    cat: 'AI TOOLING',
    band: MINT,
    bandInk: CHARCOAL,
    title: 'Antigravity MCP Pack',
    desc1: '39 MCP servers, 7 bundles & a',
    desc2: 'zero-dep Node.js CLI installer.',
    tags: ['Node.js', 'MCP', 'CLI']
  },
  {
    id: 'brave',
    num: '02',
    cat: 'SYSTEMS',
    band: CORAL,
    bandInk: CREAM,
    title: 'brave-rust v0.2.0',
    desc1: '~4.1 MB bloat-free Windows',
    desc2: 'browser with Shields & MV3.',
    tags: ['Rust', 'WebView2', 'MV3']
  },
  {
    id: 'portfolio',
    num: '03',
    cat: '3D WEB',
    band: COBALT,
    bandInk: CREAM,
    title: 'Personal Portfolio',
    desc1: 'Interactive developer & UI/UX',
    desc2: 'showcase with 3D WebGL scenes.',
    tags: ['Next.js', 'Three.js', 'TS']
  },
  {
    id: 'villa',
    num: '04',
    cat: 'GAME DEV',
    band: GOLD,
    bandInk: CHARCOAL,
    title: 'Villa Mawar',
    desc1: '2D pixel-art detective mystery',
    desc2: 'with Canvas & math puzzles.',
    tags: ['Canvas', 'Pixel Art', 'Game']
  },
  {
    id: 'laravelgo',
    num: '05',
    cat: 'BACKEND',
    band: SKY,
    bandInk: CHARCOAL,
    title: 'Laravel for Go',
    desc1: 'Full-stack Go web architecture',
    desc2: 'paired with Inertia.js & React.',
    tags: ['Go', 'Inertia', 'React']
  },
  {
    id: 'wengpixel',
    num: '06',
    cat: 'ANDROID',
    band: MINT,
    bandInk: CHARCOAL,
    title: 'WengPixel',
    desc1: 'Native Android AI background',
    desc2: 'remover & image upscaler app.',
    tags: ['Kotlin', 'Compose', 'FastAPI']
  }
];

function renderProject(p, mode) {
  const c = surfaceTheme(mode);
  const bandPath = squircle(264, 92, 30, 10, 10);
  const catW = Math.max(58, Math.round(p.cat.length * 6.2 + 16));
  const catX = 258 - catW;

  let tx = 24;
  const tagsSvg = p.tags.map(tag => {
    const el = pillEl(tx, 196, tag, {
      bg: c.surface,
      stroke: c.border,
      fg: c.muted,
      h: 22,
      rx: 11,
      fontSize: 10,
      padX: 10,
      charW: 5.9,
      cls: 'm',
      weight: '600'
    });
    tx += el.w + 6;
    return el.svg;
  }).join('');

  const fg =
    `<defs><clipPath id="band"><path d="${bandPath}"/></clipPath></defs>` +
    `<g class="fade" style="animation-delay:0.00s"><path d="${bandPath}" fill="${p.band}"/></g>` +
    `<g clip-path="url(#band)"><g class="pop" style="animation-delay:0.18s"><circle cx="242" cy="28" r="46" fill="#FFFFFF" fill-opacity="0.22"/></g></g>` +
    `<g class="rise" style="animation-delay:0.06s"><text x="26" y="82" fill="${p.bandInk}" class="s" font-size="58" font-weight="900" letter-spacing="-2">${esc(p.num)}</text></g>` +
    `<g class="fade" style="animation-delay:0.14s">` +
    `<rect x="${catX}" y="22" width="${catW}" height="20" rx="10" fill="${p.bandInk}" fill-opacity="0.16"/>` +
    `<text x="${catX + catW / 2}" y="35" text-anchor="middle" fill="${p.bandInk}" class="m" font-size="9" font-weight="800">${esc(p.cat)}</text></g>` +
    `<g class="rise" style="animation-delay:0.12s"><text x="24" y="136" fill="${c.ink}" class="s" font-size="18" font-weight="800" letter-spacing="-0.4">${esc(p.title)}</text></g>` +
    `<g class="rise" style="animation-delay:0.18s">` +
    `<text x="24" y="159" fill="${c.muted}" class="s" font-size="12.2">${esc(p.desc1)}</text>` +
    `<text x="24" y="177" fill="${c.muted}" class="s" font-size="12.2">${esc(p.desc2)}</text></g>` +
    `<g class="fade" style="animation-delay:0.24s">${tagsSvg}</g>`;

  return cardFrame(300, 252, `${p.title}: ${p.desc1} ${p.desc2} (${mode})`, c.card, c.border, 42, '', '', fg);
}

function renderStack(mode) {
  const c = surfaceTheme(mode);
  const rows = [
    { label: 'LANGUAGES', bg: MINT, fg: CHARCOAL, items: ['TypeScript', 'JavaScript', 'Rust', 'Go', 'PHP', 'Kotlin', 'Python', 'HTML', 'CSS'] },
    { label: 'WEB & 3D', bg: COBALT, fg: CREAM, items: ['Next.js', 'React', 'Laravel', 'Inertia.js', 'Tailwind', 'Three.js', 'WebGL', 'Vite'] },
    { label: 'MOBILE & SYS', bg: CORAL, fg: CREAM, items: ['Jetpack Compose', 'Expo', 'WebView2', 'FastAPI', 'REST API', 'Node.js'] },
    { label: 'INFRA & CRAFT', bg: GOLD, fg: CHARCOAL, items: ['Git', 'GitHub Actions', 'Docker', 'MCP', 'Supabase', 'Firebase', 'Figma'] }
  ];

  const rowsSvg = rows.map((row, ri) => {
    const ry = 26 + ri * 40;
    const catPill = pillEl(36, ry, row.label, {
      bg: row.bg,
      fg: row.fg,
      h: 28,
      rx: 14,
      fontSize: 10,
      fixedW: 126,
      cls: 'm',
      weight: '800'
    });
    let px = 176;
    const itemPills = row.items.map(item => {
      const el = pillEl(px, ry, item, {
        bg: c.surface,
        stroke: c.border,
        fg: c.ink,
        h: 28,
        rx: 14,
        fontSize: 11.2,
        padX: 12,
        charW: 6.1,
        cls: 's',
        weight: '600'
      });
      px += el.w + 7;
      return el.svg;
    }).join('');
    return `<g class="rise" style="animation-delay:${(0.06 + ri * 0.06).toFixed(2)}s">${catPill.svg}${itemPills}</g>`;
  }).join('');

  return cardFrame(900, 214, `Tech stack (${mode})`, c.card, c.border, 42, '', '', rowsSvg);
}

function renderSocial(label, handle, iconPath, badgeBg, badgeInk, mode, strokeIcon = false) {
  const c = surfaceTheme(mode);
  const iconSvg = strokeIcon
    ? `<path transform="translate(26 26) scale(0.833)" d="${iconPath}" fill="none" stroke="${badgeInk}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>`
    : `<path transform="translate(26 26) scale(0.833)" d="${iconPath}" fill="${badgeInk}"/>`;

  const fg =
    `<g class="pop" style="animation-delay:0.00s"><circle cx="36" cy="36" r="20" fill="${badgeBg}"/>${iconSvg}</g>` +
    `<g class="rise" style="animation-delay:0.06s">` +
    `<text x="68" y="33" fill="${c.ink}" class="s" font-size="15.5" font-weight="800" letter-spacing="-0.3">${esc(label)}</text>` +
    `<text x="68" y="50" fill="${c.subtle}" class="m" font-size="10.5">${esc(handle)}</text></g>`;

  return cardFrame(225, 88, `${label} (${handle})`, c.card, c.border, 36, '', '', fg);
}

function renderAllCards(data) {
  const outputs = [
    ['hero.svg', renderHero(data)],
    ['stats.svg', renderStats(data)],
    ['streak.svg', renderStreak(data)],
    ['languages.svg', renderLanguages(data)],
    ['footer.svg', renderFooter()],
    ['cta-portfolio.svg', renderCta('Portfolio', ICONS.globe, MINT, CHARCOAL)],
    ['cta-github.svg', renderCta('GitHub', ICONS.github, COBALT, CREAM)],
    ['cta-instagram.svg', renderCta('Instagram', ICONS.instagram, CORAL, CREAM)]
  ];

  for (const mode of ['dark', 'light']) {
    const c = surfaceTheme(mode);
    outputs.push([`activity-${mode}.svg`, renderActivity(data, mode)]);
    outputs.push([`now-${mode}.svg`, renderNow(mode)]);
    outputs.push([`h-projects-${mode}.svg`, renderHeader('Featured projects', '6 picks · click a card to open it', MINT, mode)]);
    outputs.push([`h-stack-${mode}.svg`, renderHeader('Tech stack', 'languages · frameworks · craft', CORAL, mode)]);
    outputs.push([`h-connect-${mode}.svg`, renderHeader('Connect', 'say hi · open for collabs', GOLD, mode)]);
    for (const p of PROJECTS) {
      outputs.push([`proj-${p.id}-${mode}.svg`, renderProject(p, mode)]);
    }
    outputs.push([`stack-${mode}.svg`, renderStack(mode)]);
    outputs.push([`social-portfolio-${mode}.svg`, renderSocial('Website', 'adharafi.vercel', ICONS.globe, MINT, CHARCOAL, mode)]);
    outputs.push([`social-github-${mode}.svg`, renderSocial('GitHub', '@AdhaRafi', ICONS.github, c.badgeDark, c.badgeInk, mode)]);
    outputs.push([`social-instagram-${mode}.svg`, renderSocial('Instagram', '@rafiiwow_', ICONS.instagram, CORAL, CREAM, mode)]);
    outputs.push([`social-repos-${mode}.svg`, renderSocial('All Repos', `${fmt(data.user.repositories)} public`, ICONS.layers, COBALT, CREAM, mode, true)]);
  }
  return outputs;
}

const EXPECTED_FILES = [
  'hero.svg', 'stats.svg', 'streak.svg', 'languages.svg', 'footer.svg',
  'cta-portfolio.svg', 'cta-github.svg', 'cta-instagram.svg',
  ...['dark', 'light'].flatMap(mode => [
    `activity-${mode}.svg`,
    `now-${mode}.svg`,
    `h-projects-${mode}.svg`,
    `h-stack-${mode}.svg`,
    `h-connect-${mode}.svg`,
    ...PROJECTS.map(p => `proj-${p.id}-${mode}.svg`),
    `stack-${mode}.svg`,
    `social-portfolio-${mode}.svg`,
    `social-github-${mode}.svg`,
    `social-instagram-${mode}.svg`,
    `social-repos-${mode}.svg`
  ])
];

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

// Clean up any stale SVG files no longer referenced by this layout
const keepSet = new Set(EXPECTED_FILES);
const existing = await fs.readdir(outDirUrl);
const removed = [];
for (const file of existing) {
  if (file.endsWith('.svg') && !keepSet.has(file)) {
    await fs.unlink(new URL(file, outDirUrl));
    removed.push(file);
  }
}

console.log(`Generated ${outputs.length} Bento SVGs for ${login} (contributions=${data.totals.contributions ?? 'pending'}, langs=${data.languages.length}, removed=${removed.length})`);
