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

function approxTextUnits(text) {
  let units = 0;
  for (const ch of text) {
    if (ch === 'M' || ch === 'W' || ch === 'm' || ch === 'w') units += 1.42;
    else if (ch >= 'A' && ch <= 'Z') units += 1.16;
    else if ('iljtf r.,:-/'.includes(ch)) units += 0.56;
    else units += 0.96;
  }
  return units;
}

function pillEl(x, y, text, { bg, stroke = '', fg, h = 24, rx = 12, fontSize = 11, padX = 12, padL = padX, padR = padX, charW = 6.3, cls = 'm', weight = '600', fixedW = 0, iconPath = '', iconColor = fg, iconSize = 12, iconGap = 5 }) {
  const iconSlot = iconPath ? iconSize + iconGap : 0;
  const textUnits = cls === 's' ? approxTextUnits(text) : text.length;
  const w = fixedW || Math.max(iconPath ? 46 : 36, Math.round(padL + iconSlot + textUnits * charW + padR));
  const ty = +(y + h / 2 + fontSize * 0.34).toFixed(1);
  const st = stroke ? ` stroke="${stroke}" stroke-width="1"` : '';
  const iconSvg = iconPath
    ? `<path transform="translate(${+(x + padL).toFixed(1)} ${+(y + (h - iconSize) / 2).toFixed(1)}) scale(${+(iconSize / 24).toFixed(4)})" d="${iconPath}" fill="${iconColor}"/>`
    : '';
  const textX = iconPath
    ? +(x + padL + iconSlot + (w - padL - iconSlot - padR) / 2).toFixed(1)
    : x + w / 2;
  return {
    w,
    svg:
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${bg}"${st}/>` +
      iconSvg +
      `<text x="${textX}" y="${ty}" text-anchor="middle" fill="${fg}" class="${cls}" font-size="${fontSize}" font-weight="${weight}">${esc(text)}</text>`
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
    `<text x="64" y="66" fill="${MINT}" class="m" font-size="11.5" font-weight="700" letter-spacing="1.2">ADHA RAFI N. · INDONESIA · 2027</text></g>` +
    `<g class="rise" style="animation-delay:0.12s">` +
    `<text x="46" y="152" fill="${CREAM}" class="s" font-size="64" font-weight="900" letter-spacing="-2.4">Adha Rafi.</text></g>` +
    `<g class="rise" style="animation-delay:0.20s">` +
    `<text x="46" y="198" fill="${CREAM}" fill-opacity="0.92" class="s" font-size="23" font-weight="700" letter-spacing="-0.5">Full-Stack, Rust, 3D Web &amp; AI.</text></g>` +
    `<g class="rise" style="animation-delay:0.26s">` +
    `<text x="46" y="236" fill="${MUTED_DARK}" class="s" font-size="14.5">Building full-stack apps, lightweight Rust tools, 3D Web &amp; AI workflows.</text></g>` +
    `<g class="rise" style="animation-delay:0.34s">${p1.svg}${p2.svg}${p3.svg}</g>` +
    `<g class="fade" style="animation-delay:0.44s">` +
    `<text x="46" y="362" fill="${MUTED_DARK}" class="m" font-size="12">@AdhaRafi · portofolio-adharafi-puce.vercel.app ↗</text></g>`;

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
    ['SHIPPING', 'RustGlass', 'Liquid Glass Spotify client in Rust', MINT],
    ['AI TOOLING', 'Antigravity MCP Pack', '100+ ★ · 39 MCP servers & CLI', COBALT],
    ['BUILDING', 'Karasu Zero & 3D Web', "Pixel beat-'em-up · Next.js · Three.js", CORAL]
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
    `<text x="42" y="42" fill="${c.subtle}" class="m" font-size="11" font-weight="700" letter-spacing="1.2">NOW · JANUARY 2027</text></g>` +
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
    desc1: '100+ ★ · 39 MCP servers & a',
    desc2: 'zero-dep Node.js CLI installer.',
    tags: ['Node.js', 'MCP', 'CLI']
  },
  {
    id: 'rustglass',
    num: '02',
    cat: 'SYSTEMS',
    band: CORAL,
    bandInk: CREAM,
    title: 'RustGlass',
    desc1: 'Ultra-lightweight Liquid Glass',
    desc2: 'Spotify desktop client in Rust.',
    tags: ['Rust', 'Desktop', 'Audio']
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

const STACK_ICONS = {
  "TypeScript": { color: "#3178C6", d: "M1.125 0C.502 0 0 .502 0 1.125v21.75C0 23.498.502 24 1.125 24h21.75c.623 0 1.125-.502 1.125-1.125V1.125C24 .502 23.498 0 22.875 0zm17.363 9.75c.612 0 1.154.037 1.627.111a6.38 6.38 0 0 1 1.306.34v2.458a3.95 3.95 0 0 0-.643-.361 5.093 5.093 0 0 0-.717-.26 5.453 5.453 0 0 0-1.426-.2c-.3 0-.573.028-.819.086a2.1 2.1 0 0 0-.623.242c-.17.104-.3.229-.393.374a.888.888 0 0 0-.14.49c0 .196.053.373.156.529.104.156.252.304.443.444s.423.276.696.41c.273.135.582.274.926.416.47.197.892.407 1.266.628.374.222.695.473.963.753.268.279.472.598.614.957.142.359.214.776.214 1.253 0 .657-.125 1.21-.373 1.656a3.033 3.033 0 0 1-1.012 1.085 4.38 4.38 0 0 1-1.487.596c-.566.12-1.163.18-1.79.18a9.916 9.916 0 0 1-1.84-.164 5.544 5.544 0 0 1-1.512-.493v-2.63a5.033 5.033 0 0 0 3.237 1.2c.333 0 .624-.03.872-.09.249-.06.456-.144.623-.25.166-.108.29-.234.373-.38a1.023 1.023 0 0 0-.074-1.089 2.12 2.12 0 0 0-.537-.5 5.597 5.597 0 0 0-.807-.444 27.72 27.72 0 0 0-1.007-.436c-.918-.383-1.602-.852-2.053-1.405-.45-.553-.676-1.222-.676-2.005 0-.614.123-1.141.369-1.582.246-.441.58-.804 1.004-1.089a4.494 4.494 0 0 1 1.47-.629 7.536 7.536 0 0 1 1.77-.201zm-15.113.188h9.563v2.166H9.506v9.646H6.789v-9.646H3.375z" },
  "JavaScript": { dark: "#F7DF1E", light: "#D4A800", d: "M0 0h24v24H0V0zm22.034 18.276c-.175-1.095-.888-2.015-3.003-2.873-.736-.345-1.554-.585-1.797-1.14-.091-.33-.105-.51-.046-.705.15-.646.915-.84 1.515-.66.39.12.75.42.976.9 1.034-.676 1.034-.676 1.755-1.125-.27-.42-.404-.601-.586-.78-.63-.705-1.469-1.065-2.834-1.034l-.705.089c-.676.165-1.32.525-1.71 1.005-1.14 1.291-.811 3.541.569 4.471 1.365 1.02 3.361 1.244 3.616 2.205.24 1.17-.87 1.545-1.966 1.41-.811-.18-1.26-.586-1.755-1.336l-1.83 1.051c.21.48.45.689.81 1.109 1.74 1.756 6.09 1.666 6.871-1.004.029-.09.24-.705.074-1.65l.046.067zm-8.983-7.245h-2.248c0 1.938-.009 3.864-.009 5.805 0 1.232.063 2.363-.138 2.711-.33.689-1.18.601-1.566.48-.396-.196-.597-.466-.83-.855-.063-.105-.11-.196-.127-.196l-1.825 1.125c.305.63.75 1.172 1.324 1.517.855.51 2.004.675 3.207.405.783-.226 1.458-.691 1.811-1.411.51-.93.402-2.07.397-3.346.012-2.054 0-4.109 0-6.179l.004-.056z" },
  "Rust": { mono: true, d: "M23.8346 11.7033l-1.0073-.6236a13.7268 13.7268 0 00-.0283-.2936l.8656-.8069a.3483.3483 0 00-.1154-.578l-1.1066-.414a8.4958 8.4958 0 00-.087-.2856l.6904-.9587a.3462.3462 0 00-.2257-.5446l-1.1663-.1894a9.3574 9.3574 0 00-.1407-.2622l.49-1.0761a.3437.3437 0 00-.0274-.3361.3486.3486 0 00-.3006-.154l-1.1845.0416a6.7444 6.7444 0 00-.1873-.2268l.2723-1.153a.3472.3472 0 00-.417-.4172l-1.1532.2724a14.0183 14.0183 0 00-.2278-.1873l.0415-1.1845a.3442.3442 0 00-.49-.328l-1.076.491c-.0872-.0476-.1742-.0952-.2623-.1407l-.1903-1.1673A.3483.3483 0 0016.256.955l-.9597.6905a8.4867 8.4867 0 00-.2855-.086l-.414-1.1066a.3483.3483 0 00-.5781-.1154l-.8069.8666a9.2936 9.2936 0 00-.2936-.0284L12.2946.1683a.3462.3462 0 00-.5892 0l-.6236 1.0073a13.7383 13.7383 0 00-.2936.0284L9.9803.3374a.3462.3462 0 00-.578.1154l-.4141 1.1065c-.0962.0274-.1903.0567-.2855.086L7.744.955a.3483.3483 0 00-.5447.2258L7.009 2.348a9.3574 9.3574 0 00-.2622.1407l-1.0762-.491a.3462.3462 0 00-.49.328l.0416 1.1845a7.9826 7.9826 0 00-.2278.1873L3.8413 3.425a.3472.3472 0 00-.4171.4171l.2713 1.1531c-.0628.075-.1255.1509-.1863.2268l-1.1845-.0415a.3462.3462 0 00-.328.49l.491 1.0761a9.167 9.167 0 00-.1407.2622l-1.1662.1894a.3483.3483 0 00-.2258.5446l.6904.9587a13.303 13.303 0 00-.087.2855l-1.1065.414a.3483.3483 0 00-.1155.5781l.8656.807a9.2936 9.2936 0 00-.0283.2935l-1.0073.6236a.3442.3442 0 000 .5892l1.0073.6236c.008.0982.0182.1964.0283.2936l-.8656.8079a.3462.3462 0 00.1155.578l1.1065.4141c.0273.0962.0567.1914.087.2855l-.6904.9587a.3452.3452 0 00.2268.5447l1.1662.1893c.0456.088.0922.1751.1408.2622l-.491 1.0762a.3462.3462 0 00.328.49l1.1834-.0415c.0618.0769.1235.1528.1873.2277l-.2713 1.1541a.3462.3462 0 00.4171.4161l1.153-.2713c.075.0638.151.1255.2279.1863l-.0415 1.1845a.3442.3442 0 00.49.327l1.0761-.49c.087.0486.1741.0951.2622.1407l.1903 1.1662a.3483.3483 0 00.5447.2268l.9587-.6904a9.299 9.299 0 00.2855.087l.414 1.1066a.3452.3452 0 00.5781.1154l.8079-.8656c.0972.0111.1954.0203.2936.0294l.6236 1.0073a.3472.3472 0 00.5892 0l.6236-1.0073c.0982-.0091.1964-.0183.2936-.0294l.8069.8656a.3483.3483 0 00.578-.1154l.4141-1.1066a8.4626 8.4626 0 00.2855-.087l.9587.6904a.3452.3452 0 00.5447-.2268l.1903-1.1662c.088-.0456.1751-.0931.2622-.1407l1.0762.49a.3472.3472 0 00.49-.327l-.0415-1.1845a6.7267 6.7267 0 00.2267-.1863l1.1531.2713a.3472.3472 0 00.4171-.416l-.2713-1.1542c.0628-.0749.1255-.1508.1863-.2278l1.1845.0415a.3442.3442 0 00.328-.49l-.49-1.076c.0475-.0872.0951-.1742.1407-.2623l1.1662-.1893a.3483.3483 0 00.2258-.5447l-.6904-.9587.087-.2855 1.1066-.414a.3462.3462 0 00.1154-.5781l-.8656-.8079c.0101-.0972.0202-.1954.0283-.2936l1.0073-.6236a.3442.3442 0 000-.5892zm-6.7413 8.3551a.7138.7138 0 01.2986-1.396.714.714 0 11-.2997 1.396zm-.3422-2.3142a.649.649 0 00-.7715.5l-.3573 1.6685c-1.1035.501-2.3285.7795-3.6193.7795a8.7368 8.7368 0 01-3.6951-.814l-.3574-1.6684a.648.648 0 00-.7714-.499l-1.473.3158a8.7216 8.7216 0 01-.7613-.898h7.1676c.081 0 .1356-.0141.1356-.088v-2.536c0-.074-.0536-.0881-.1356-.0881h-2.0966v-1.6077h2.2677c.2065 0 1.1065.0587 1.394 1.2088.0901.3533.2875 1.5044.4232 1.8729.1346.413.6833 1.2381 1.2685 1.2381h3.5716a.7492.7492 0 00.1296-.0131 8.7874 8.7874 0 01-.8119.9526zM6.8369 20.024a.714.714 0 11-.2997-1.396.714.714 0 01.2997 1.396zM4.1177 8.9972a.7137.7137 0 11-1.304.5791.7137.7137 0 011.304-.579zm-.8352 1.9813l1.5347-.6824a.65.65 0 00.33-.8585l-.3158-.7147h1.2432v5.6025H3.5669a8.7753 8.7753 0 01-.2834-3.348zm6.7343-.5437V8.7836h2.9601c.153 0 1.0792.1772 1.0792.8697 0 .575-.7107.7815-1.2948.7815zm10.7574 1.4862c0 .2187-.008.4363-.0243.651h-.9c-.09 0-.1265.0586-.1265.1477v.413c0 .973-.5487 1.1846-1.0296 1.2382-.4576.0517-.9648-.1913-1.0275-.4717-.2704-1.5186-.7198-1.8436-1.4305-2.4034.8817-.5599 1.799-1.386 1.799-2.4915 0-1.1936-.819-1.9458-1.3769-2.3153-.7825-.5163-1.6491-.6195-1.883-.6195H5.4682a8.7651 8.7651 0 014.907-2.7699l1.0974 1.151a.648.648 0 00.9182.0213l1.227-1.1743a8.7753 8.7753 0 016.0044 4.2762l-.8403 1.8982a.652.652 0 00.33.8585l1.6178.7188c.0283.2875.0425.577.0425.8717zm-9.3006-9.5993a.7128.7128 0 11.984 1.0316.7137.7137 0 01-.984-1.0316zm8.3389 6.71a.7107.7107 0 01.9395-.3625.7137.7137 0 11-.9405.3635z" },
  "Go": { color: "#00ADD8", d: "M1.811 10.231c-.047 0-.058-.023-.035-.059l.246-.315c.023-.035.081-.058.128-.058h4.172c.046 0 .058.035.035.07l-.199.303c-.023.036-.082.07-.117.07zM.047 11.306c-.047 0-.059-.023-.035-.058l.245-.316c.023-.035.082-.058.129-.058h5.328c.047 0 .07.035.058.07l-.093.28c-.012.047-.058.07-.105.07zm2.828 1.075c-.047 0-.059-.035-.035-.07l.163-.292c.023-.035.07-.07.117-.07h2.337c.047 0 .07.035.07.082l-.023.28c0 .047-.047.082-.082.082zm12.129-2.36c-.736.187-1.239.327-1.963.514-.176.046-.187.058-.34-.117-.174-.199-.303-.327-.548-.444-.737-.362-1.45-.257-2.115.175-.795.514-1.204 1.274-1.192 2.22.011.935.654 1.706 1.577 1.835.795.105 1.46-.175 1.987-.77.105-.13.198-.27.315-.434H10.47c-.245 0-.304-.152-.222-.35.152-.362.432-.97.596-1.274a.315.315 0 01.292-.187h4.253c-.023.316-.023.631-.07.947a4.983 4.983 0 01-.958 2.29c-.841 1.11-1.94 1.8-3.33 1.986-1.145.152-2.209-.07-3.143-.77-.865-.655-1.356-1.52-1.484-2.595-.152-1.274.222-2.419.993-3.424.83-1.086 1.928-1.776 3.272-2.02 1.098-.2 2.15-.07 3.096.571.62.41 1.063.97 1.356 1.648.07.105.023.164-.117.2m3.868 6.461c-1.064-.024-2.034-.328-2.852-1.029a3.665 3.665 0 01-1.262-2.255c-.21-1.32.152-2.489.947-3.529.853-1.122 1.881-1.706 3.272-1.95 1.192-.21 2.314-.095 3.33.595.923.63 1.496 1.484 1.648 2.605.198 1.578-.257 2.863-1.344 3.962-.771.783-1.718 1.273-2.805 1.495-.315.06-.63.07-.934.106zm2.78-4.72c-.011-.153-.011-.27-.034-.387-.21-1.157-1.274-1.81-2.384-1.554-1.087.245-1.788.935-2.045 2.033-.21.912.234 1.835 1.075 2.21.643.28 1.285.244 1.905-.07.923-.48 1.425-1.228 1.484-2.233z" },
  "PHP": { dark: "#8E94D8", light: "#777BB4", d: "M7.01 10.207h-.944l-.515 2.648h.838c.556 0 .97-.105 1.242-.314.272-.21.455-.559.55-1.049.092-.47.05-.802-.124-.995-.175-.193-.523-.29-1.047-.29zM12 5.688C5.373 5.688 0 8.514 0 12s5.373 6.313 12 6.313S24 15.486 24 12c0-3.486-5.373-6.312-12-6.312zm-3.26 7.451c-.261.25-.575.438-.917.551-.336.108-.765.164-1.285.164H5.357l-.327 1.681H3.652l1.23-6.326h2.65c.797 0 1.378.209 1.744.628.366.418.476 1.002.33 1.752a2.836 2.836 0 0 1-.305.847c-.143.255-.33.49-.561.703zm4.024.715l.543-2.799c.063-.318.039-.536-.068-.651-.107-.116-.336-.174-.687-.174H11.46l-.704 3.625H9.388l1.23-6.327h1.367l-.327 1.682h1.218c.767 0 1.295.134 1.586.401s.378.7.263 1.299l-.572 2.944h-1.389zm7.597-2.265a2.782 2.782 0 0 1-.305.847c-.143.255-.33.49-.561.703a2.44 2.44 0 0 1-.917.551c-.336.108-.765.164-1.286.164h-1.18l-.327 1.682h-1.378l1.23-6.326h2.649c.797 0 1.378.209 1.744.628.366.417.477 1.001.331 1.751zM17.766 10.207h-.943l-.516 2.648h.838c.557 0 .971-.105 1.242-.314.272-.21.455-.559.551-1.049.092-.47.049-.802-.125-.995s-.524-.29-1.047-.29z" },
  "Kotlin": { color: "#7F52FF", d: "M24 24H0V0h24L12 12Z" },
  "Python": { dark: "#4B8BBE", light: "#3776AB", d: "M11.858 0c-.978.005-1.913.088-2.736.234C6.7.662 6.26 1.558 6.26 3.21v2.182h5.725v.727H4.111c-1.664 0-3.121 1-3.577 2.903-.526 2.181-.549 3.542 0 5.82.407 1.694 1.379 2.902 3.043 2.902h1.969v-2.616c0-1.89 1.635-3.557 3.576-3.557h5.72c1.591 0 2.862-1.31 2.862-2.91v-5.45c0-1.553-1.309-2.718-2.863-2.977A18 18 0 0 0 11.858 0M8.762 1.755c.591 0 1.074.491 1.074 1.095 0 .601-.483 1.087-1.074 1.087A1.08 1.08 0 0 1 7.688 2.85c0-.604.48-1.095 1.074-1.095m9.656 4.364v2.543c0 1.971-1.671 3.63-3.577 3.63H9.122c-1.566 0-2.862 1.34-2.862 2.91v5.452c0 1.551 1.349 2.464 2.862 2.91 1.813.532 3.55.628 5.72 0 1.44-.418 2.862-1.258 2.862-2.91V18.47h-5.719v-.727h8.582c1.664 0 2.284-1.16 2.862-2.903.598-1.793.573-3.518 0-5.819-.41-1.656-1.196-2.903-2.862-2.903zm-3.216 13.807a1.08 1.08 0 0 1 1.074 1.088c0 .604-.48 1.094-1.074 1.094-.592 0-1.075-.49-1.075-1.094 0-.601.483-1.088 1.075-1.088" },
  "HTML": { color: "#E34F26", d: "M1.5 0h21l-1.91 21.563L11.977 24l-8.564-2.438L1.5 0zm7.031 9.75l-.232-2.718 10.059.003.23-2.622L5.412 4.41l.698 8.01h9.126l-.326 3.426-2.91.804-2.955-.81-.188-2.11H6.248l.33 4.171L12 19.351l5.379-1.443.744-8.157H8.531z" },
  "CSS": { dark: "#9D75FF", light: "#663399", d: "M0 0v20.16A3.84 3.84 0 0 0 3.84 24h16.32A3.84 3.84 0 0 0 24 20.16V3.84A3.84 3.84 0 0 0 20.16 0Zm14.256 13.08c1.56 0 2.28 1.08 2.304 2.64h-1.608c.024-.288-.048-.6-.144-.84-.096-.192-.288-.264-.552-.264-.456 0-.696.264-.696.84-.024.576.288.888.768 1.08.72.288 1.608.744 1.92 1.296q.432.648.432 1.656c0 1.608-.912 2.592-2.496 2.592-1.656 0-2.4-1.032-2.424-2.688h1.68c0 .792.264 1.176.792 1.176.264 0 .456-.072.552-.24.192-.312.24-1.176-.048-1.512-.312-.408-.912-.6-1.32-.816q-.828-.396-1.224-.936c-.24-.36-.36-.888-.36-1.536 0-1.44.936-2.472 2.424-2.448m5.4 0c1.584 0 2.304 1.08 2.328 2.64h-1.608c0-.288-.048-.6-.168-.84-.096-.192-.264-.264-.528-.264-.48 0-.72.264-.72.84s.288.888.792 1.08c.696.288 1.608.744 1.92 1.296.264.432.408.984.408 1.656.024 1.608-.888 2.592-2.472 2.592-1.68 0-2.424-1.056-2.448-2.688h1.68c0 .744.264 1.176.792 1.176.264 0 .456-.072.552-.24.216-.312.264-1.176-.048-1.512-.288-.408-.888-.6-1.32-.816-.552-.264-.96-.576-1.2-.936s-.36-.888-.36-1.536c-.024-1.44.912-2.472 2.4-2.448m-11.031.018c.711-.006 1.419.198 1.839.63.432.432.672 1.128.648 1.992H9.336c.024-.456-.096-.792-.432-.96-.312-.144-.768-.048-.888.24-.12.264-.192.576-.168.864v3.504c0 .744.264 1.128.768 1.128a.65.65 0 0 0 .552-.264c.168-.24.192-.552.168-.84h1.776c.096 1.632-.984 2.712-2.568 2.688-1.536 0-2.496-.864-2.472-2.472v-4.032c0-.816.24-1.44.696-1.848.432-.408 1.146-.624 1.857-.63" },
  "Next.js": { mono: true, d: "M18.665 21.978C16.758 23.255 14.465 24 12 24 5.377 24 0 18.623 0 12S5.377 0 12 0s12 5.377 12 12c0 3.583-1.574 6.801-4.067 9.001L9.219 7.2H7.2v9.596h1.615V9.251l9.85 12.727Zm-3.332-8.533 1.6 2.061V7.2h-1.6v6.245Z" },
  "React": { dark: "#61DAFB", light: "#0891B2", d: "M14.23 12.004a2.236 2.236 0 0 1-2.235 2.236 2.236 2.236 0 0 1-2.236-2.236 2.236 2.236 0 0 1 2.235-2.236 2.236 2.236 0 0 1 2.236 2.236zm2.648-10.69c-1.346 0-3.107.96-4.888 2.622-1.78-1.653-3.542-2.602-4.887-2.602-.41 0-.783.093-1.106.278-1.375.793-1.683 3.264-.973 6.365C1.98 8.917 0 10.42 0 12.004c0 1.59 1.99 3.097 5.043 4.03-.704 3.113-.39 5.588.988 6.38.32.187.69.275 1.102.275 1.345 0 3.107-.96 4.888-2.624 1.78 1.654 3.542 2.603 4.887 2.603.41 0 .783-.09 1.106-.275 1.374-.792 1.683-3.263.973-6.365C22.02 15.096 24 13.59 24 12.004c0-1.59-1.99-3.097-5.043-4.032.704-3.11.39-5.587-.988-6.38-.318-.184-.688-.277-1.092-.278zm-.005 1.09v.006c.225 0 .406.044.558.127.666.382.955 1.835.73 3.704-.054.46-.142.945-.25 1.44-.96-.236-2.006-.417-3.107-.534-.66-.905-1.345-1.727-2.035-2.447 1.592-1.48 3.087-2.292 4.105-2.295zm-9.77.02c1.012 0 2.514.808 4.11 2.28-.686.72-1.37 1.537-2.02 2.442-1.107.117-2.154.298-3.113.538-.112-.49-.195-.964-.254-1.42-.23-1.868.054-3.32.714-3.707.19-.09.4-.127.563-.132zm4.882 3.05c.455.468.91.992 1.36 1.564-.44-.02-.89-.034-1.345-.034-.46 0-.915.01-1.36.034.44-.572.895-1.096 1.345-1.565zM12 8.1c.74 0 1.477.034 2.202.093.406.582.802 1.203 1.183 1.86.372.64.71 1.29 1.018 1.946-.308.655-.646 1.31-1.013 1.95-.38.66-.773 1.288-1.18 1.87-.728.063-1.466.098-2.21.098-.74 0-1.477-.035-2.202-.093-.406-.582-.802-1.204-1.183-1.86-.372-.64-.71-1.29-1.018-1.946.303-.657.646-1.313 1.013-1.954.38-.66.773-1.286 1.18-1.868.728-.064 1.466-.098 2.21-.098zm-3.635.254c-.24.377-.48.763-.704 1.16-.225.39-.435.782-.635 1.174-.265-.656-.49-1.31-.676-1.947.64-.15 1.315-.283 2.015-.386zm7.26 0c.695.103 1.365.23 2.006.387-.18.632-.405 1.282-.66 1.933-.2-.39-.41-.783-.64-1.174-.225-.392-.465-.774-.705-1.146zm3.063.675c.484.15.944.317 1.375.498 1.732.74 2.852 1.708 2.852 2.476-.005.768-1.125 1.74-2.857 2.475-.42.18-.88.342-1.355.493-.28-.958-.646-1.956-1.1-2.98.45-1.017.81-2.01 1.085-2.964zm-13.395.004c.278.96.645 1.957 1.1 2.98-.45 1.017-.812 2.01-1.086 2.964-.484-.15-.944-.318-1.37-.5-1.732-.737-2.852-1.706-2.852-2.474 0-.768 1.12-1.742 2.852-2.476.42-.18.88-.342 1.356-.494zm11.678 4.28c.265.657.49 1.312.676 1.948-.64.157-1.316.29-2.016.39.24-.375.48-.762.705-1.158.225-.39.435-.788.636-1.18zm-9.945.02c.2.392.41.783.64 1.175.23.39.465.772.705 1.143-.695-.102-1.365-.23-2.006-.386.18-.63.406-1.282.66-1.933zM17.92 16.32c.112.493.2.968.254 1.423.23 1.868-.054 3.32-.714 3.708-.147.09-.338.128-.563.128-1.012 0-2.514-.807-4.11-2.28.686-.72 1.37-1.536 2.02-2.44 1.107-.118 2.154-.3 3.113-.54zm-11.83.01c.96.234 2.006.415 3.107.532.66.905 1.345 1.727 2.035 2.446-1.595 1.483-3.092 2.295-4.11 2.295-.22-.005-.406-.05-.553-.132-.666-.38-.955-1.834-.73-3.703.054-.46.142-.944.25-1.438zm4.56.64c.44.02.89.034 1.345.034.46 0 .915-.01 1.36-.034-.44.572-.895 1.095-1.345 1.565-.455-.47-.91-.993-1.36-1.565z" },
  "Laravel": { color: "#FF2D20", d: "M23.642 5.43a.364.364 0 01.014.1v5.149c0 .135-.073.26-.189.326l-4.323 2.49v4.934a.378.378 0 01-.188.326L9.93 23.949a.316.316 0 01-.066.027c-.008.002-.016.008-.024.01a.348.348 0 01-.192 0c-.011-.002-.02-.008-.03-.012-.02-.008-.042-.014-.062-.025L.533 18.755a.376.376 0 01-.189-.326V2.974c0-.033.005-.066.014-.098.003-.012.01-.02.014-.032a.369.369 0 01.023-.058c.004-.013.015-.022.023-.033l.033-.045c.012-.01.025-.018.037-.027.014-.012.027-.024.041-.034H.53L5.043.05a.375.375 0 01.375 0L9.93 2.647h.002c.015.01.027.021.04.033l.038.027c.013.014.02.03.033.045.008.011.02.021.025.033.01.02.017.038.024.058.003.011.01.021.013.032.01.031.014.064.014.098v9.652l3.76-2.164V5.527c0-.033.004-.066.013-.098.003-.01.01-.02.013-.032a.487.487 0 01.024-.059c.007-.012.018-.02.025-.033.012-.015.021-.03.033-.043.012-.012.025-.02.037-.028.014-.01.026-.023.041-.032h.001l4.513-2.598a.375.375 0 01.375 0l4.513 2.598c.016.01.027.021.042.031.012.01.025.018.036.028.013.014.022.03.034.044.008.012.019.021.024.033.011.02.018.04.024.06.006.01.012.021.015.032zm-.74 5.032V6.179l-1.578.908-2.182 1.256v4.283zm-4.51 7.75v-4.287l-2.147 1.225-6.126 3.498v4.325zM1.093 3.624v14.588l8.273 4.761v-4.325l-4.322-2.445-.002-.003H5.04c-.014-.01-.025-.021-.04-.031-.011-.01-.024-.018-.035-.027l-.001-.002c-.013-.012-.021-.025-.031-.04-.01-.011-.021-.022-.028-.036h-.002c-.008-.014-.013-.031-.02-.047-.006-.016-.014-.027-.018-.043a.49.49 0 01-.008-.057c-.002-.014-.006-.027-.006-.041V5.789l-2.18-1.257zM5.23.81L1.47 2.974l3.76 2.164 3.758-2.164zm1.956 13.505l2.182-1.256V3.624l-1.58.91-2.182 1.255v9.435zm11.581-10.95l-3.76 2.163 3.76 2.163 3.759-2.164zm-.376 4.978L16.21 7.087 14.63 6.18v4.283l2.182 1.256 1.58.908zm-8.65 9.654l5.514-3.148 2.756-1.572-3.757-2.163-4.323 2.489-3.941 2.27z" },
  "Inertia.js": { color: "#9553E9", d: "M6.901 5.331H0L6.669 12 0 18.669h6.901L13.571 12 6.9 5.331zm10.43 0H10.43L17.099 12l-6.67 6.669h6.902L24 12l-6.669-6.669z" },
  "Tailwind": { dark: "#06B6D4", light: "#0284C7", d: "M12.001,4.8c-3.2,0-5.2,1.6-6,4.8c1.2-1.6,2.6-2.2,4.2-1.8c0.913,0.228,1.565,0.89,2.288,1.624 C13.666,10.618,15.027,12,18.001,12c3.2,0,5.2-1.6,6-4.8c-1.2,1.6-2.6,2.2-4.2,1.8c-0.913-0.228-1.565-0.89-2.288-1.624 C16.337,6.182,14.976,4.8,12.001,4.8z M6.001,12c-3.2,0-5.2,1.6-6,4.8c1.2-1.6,2.6-2.2,4.2-1.8c0.913,0.228,1.565,0.89,2.288,1.624 c1.177,1.194,2.538,2.576,5.512,2.576c3.2,0,5.2-1.6,6-4.8c-1.2,1.6-2.6,2.2-4.2,1.8c-0.913-0.228-1.565-0.89-2.288-1.624 C10.337,13.382,8.976,12,6.001,12z" },
  "Three.js": { mono: true, d: "M.38 0a.268.268 0 0 0-.256.332l2.894 11.716a.268.268 0 0 0 .01.04l2.89 11.708a.268.268 0 0 0 .447.128L23.802 7.15a.268.268 0 0 0-.112-.45l-5.784-1.667a.268.268 0 0 0-.123-.035L6.38 1.715a.268.268 0 0 0-.144-.04L.456.01A.268.268 0 0 0 .38 0zm.374.654L5.71 2.08 1.99 5.664zM6.61 2.34l4.864 1.4-3.65 3.515zm-.522.12l1.217 4.926-4.877-1.4zm6.28 1.538l4.878 1.404-3.662 3.53zm-.52.13l1.208 4.9-4.853-1.392zm6.3 1.534l4.947 1.424-3.715 3.574zm-.524.12l1.215 4.926-4.876-1.398zm-15.432.696l4.964 1.424-3.726 3.586zM8.047 8.15l4.877 1.4-3.66 3.527zm-.518.137l1.236 5.017-4.963-1.432zm6.274 1.535l4.965 1.425-3.73 3.586zm-.52.127l1.235 5.012-4.958-1.43zm-9.63 2.438l4.873 1.406-3.656 3.523zm5.854 1.687l4.863 1.403-3.648 3.51zm-.54.04l1.214 4.927-4.875-1.4zm-3.896 4.02l5.037 1.442-3.782 3.638z" },
  "WebGL": { dark: "#EF4444", light: "#990000", d: "M3.489 10.164c-.565.548-.885 1.172-.885 1.835 0 2.167 3.415 3.921 7.631 3.921 2.339 0 4.437-.484 5.837-1.335-1.533 1.426-4.265 2.43-7.385 2.43C3.89 17.015 0 14.769 0 11.999s3.89-5.014 8.689-5.014c3.131.002 5.872 1.009 7.398 2.444-1.399-.856-3.504-1.351-5.852-1.351-2.506 0-4.73.621-6.121 1.579l.785 3.395.971-3.481h.737l.971 3.481.805-3.481h.805L7.953 14.11h-.717l-.991-3.566L5.24 14.11h-.714zm19.839 3.48h-.162v.424h-.142v-.424h-.164v-.122h.468zm.064-.122h.209l.095.364.096-.364H24v.546h-.133v-.415h-.002l-.113.415h-.109l-.115-.415h-.003v.415h-.133zm-5.699.515c-.2.084-.399.126-.601.126-.319 0-.608-.055-.863-.166q-.3825-.1665-.645-.459c-.175-.195-.311-.424-.404-.688-.093-.263-.14-.547-.14-.851 0-.313.047-.601.14-.869.093-.269.226-.502.402-.699.175-.2.39-.355.645-.468s.541-.171.863-.171c.215 0 .421.034.621.098.199.064.381.16.543.284s.295.279.399.463.169.395.193.632h-.874c-.055-.233-.159-.408-.315-.525-.155-.118-.343-.176-.567-.176-.207 0-.382.04-.526.12s-.262.187-.35.322a1.41 1.41 0 0 0-.196.459c-.039.171-.062.348-.062.532 0 .175.02.346.062.512.04.167.107.315.196.448.088.133.206.24.35.32s.319.119.526.119c.303 0 .539-.077.705-.23s.262-.375.29-.668h-.922v-.689h1.75v2.255h-.584l-.093-.472c-.162.21-.344.357-.543.441m2.708-4.14v3.395h2.033v.774h-2.949V9.897zm-9.204 1.585c.109.151.191.337.251.557.053.21.08.452.08.716v.047H9.372c.011.41.164.876.807.876.45 0 .703-.344.719-.537l.002-.042h.592l-.007.051c-.008.075-.051.222-.135.377-.049.086-.104.166-.166.239a1.3 1.3 0 0 1-.248.218c-.071.046-.158.1-.287.139-.148.047-.326.069-.543.069-.415 0-.763-.151-1.007-.434a1.43 1.43 0 0 1-.266-.482c-.06-.182-.091-.386-.091-.601 0-.485.12-.896.348-1.186.125-.158.278-.28.457-.362.191-.086.41-.131.654-.131.218 0 .413.043.581.127.165.082.304.202.415.359m-1.064.047c-.402 0-.741.357-.765.785h1.543c-.046-.528-.302-.785-.778-.785m4.373.388c.058.182.086.381.084.588 0 .19-.022.385-.064.563-.049.206-.122.39-.22.545-.11.178-.252.318-.419.415-.186.109-.408.164-.654.164-.228 0-.426-.057-.585-.173a.89.89 0 0 1-.198-.193v.282h-.561V9.983h.59v1.393c.093-.111.202-.2.324-.262.146-.078.313-.118.497-.12.199 0 .383.04.547.118.158.075.295.184.408.324.109.135.193.297.251.481m-.53.67c0-.2-.013-.459-.111-.672-.12-.26-.335-.384-.654-.384-.3 0-.506.135-.628.417-.084.195-.126.452-.126.785 0 .696.412.942.765.942.244 0 .435-.102.565-.303.125-.191.189-.462.189-.785" },
  "Vite": { color: "#9135FF", d: "M13.056 23.238a.57.57 0 0 1-1.02-.355v-5.202c0-.63-.512-1.143-1.144-1.143H5.148a.57.57 0 0 1-.464-.903l3.777-5.29c.54-.753 0-1.804-.93-1.804H.57a.574.574 0 0 1-.543-.746.6.6 0 0 1 .08-.157L5.008.78a.57.57 0 0 1 .467-.24h14.589a.57.57 0 0 1 .466.903l-3.778 5.29c-.54.755 0 1.806.93 1.806h5.745c.238 0 .424.138.513.322a.56.56 0 0 1-.063.603z" },
  "Jetpack Compose": { color: "#4285F4", d: "M12.135.003a2.577 2.577 0 0 0-1.42.344L2.55 5.06a2.577 2.577 0 0 0-.953.967l3.957 2.17a1.765 1.765 0 0 1 .603-.588l4.951-2.86a1.761 1.761 0 0 1 1.76 0l4.951 2.86a1.753 1.753 0 0 1 .526.46l3.921-2.265a2.577 2.577 0 0 0-.816-.744L13.291.347a2.577 2.577 0 0 0-1.152-.34Zm-.145 4.912a1.36 1.36 0 0 0-.68.182L6.36 7.953a1.345 1.345 0 0 0-.454.435l1.92 1.055a1.05 1.05 0 0 1 .31-.275l3.34-1.928a1.054 1.054 0 0 1 1.051 0l3.336 1.928a1.066 1.066 0 0 1 .238.199l.018-.01-.002-.002 1.877-1.08a1.353 1.353 0 0 0-.373-.322l-4.95-2.86a1.357 1.357 0 0 0-.68-.178Zm10.432 1.149-3.92 2.26a1.757 1.757 0 0 1 .2.812v5.715c0 .627-.332 1.21-.88 1.528l-4.95 2.86a1.761 1.761 0 0 1-.64.214v4.524a2.577 2.577 0 0 0 1.059-.313l8.162-4.713a2.577 2.577 0 0 0 1.289-2.23V7.297a2.577 2.577 0 0 0-.318-1.228Zm-20.937.238a2.577 2.577 0 0 0-.227.99v9.43c0 .918.491 1.767 1.293 2.229l8.162 4.713a2.57 2.57 0 0 0 1.225.336v-4.531a1.761 1.761 0 0 1-.833-.235L6.156 16.38a1.765 1.765 0 0 1-.877-1.528V9.136a1.776 1.776 0 0 1 .131-.676Zm16.67 2.223-1.89 1.092a1.058 1.058 0 0 1 .124.46v3.856c0 .378-.2.72-.526.907l-3.336 1.93a1.04 1.04 0 0 1-.295.107v2.17c.152-.027.304-.078.44-.157l4.949-2.859a1.36 1.36 0 0 0 .68-1.18V9.136a1.36 1.36 0 0 0-.147-.607Zm-12.387.13a1.36 1.36 0 0 0-.088.481v5.715a1.36 1.36 0 0 0 .68 1.18l4.95 2.86c.194.112.412.166.627.177v-2.174a1.054 1.054 0 0 1-.46-.123L8.14 14.843a1.054 1.054 0 0 1-.532-.908v-3.853a.99.99 0 0 1 .077-.38l-.034-.013z" },
  "Expo": { mono: true, d: "M0 20.084c.043.53.23 1.063.718 1.778.58.849 1.576 1.315 2.303.567.49-.505 5.794-9.776 8.35-13.29a.761.761 0 011.248 0c2.556 3.514 7.86 12.785 8.35 13.29.727.748 1.723.282 2.303-.567.57-.835.728-1.42.728-2.046 0-.426-8.26-15.798-9.092-17.078-.8-1.23-1.044-1.498-2.397-1.542h-1.032c-1.353.044-1.597.311-2.398 1.542C8.267 3.991.33 18.758 0 19.77Z" },
  "WebView2": { color: "#00A4EF", d: "M3 4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h18a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2H3zm0 2h18v2.5H3V6zm0 4.5h18V18H3v-7.5zm6.4 1.4L6.8 14.5l2.6 2.6 1.1-1.1-1.5-1.5 1.5-1.5-1.1-1.1zm5.2 0l-1.1 1.1 1.5 1.5-1.5 1.5 1.1 1.1 2.6-2.6-2.6-2.6z" },
  "FastAPI": { color: "#009688", d: "M12 .0387C5.3729.0384.0003 5.3931 0 11.9988c-.001 6.6066 5.372 11.9628 12 11.9625 6.628.0003 12.001-5.3559 12-11.9625-.0003-6.6057-5.3729-11.9604-12-11.96m-.829 5.4153h7.55l-7.5805 5.3284h5.1828L5.279 18.5436q2.9466-6.5444 5.892-13.0896" },
  "REST API": { color: "#6BA539", d: "M21.039 0a2.959 2.959 0 00-2.65 4.274l-6.447 6.447a2.96 2.96 0 101.335 1.336l6.447-6.447A2.959 2.959 0 1021.04 0zM10.628 2.745c-.072 0-.143.003-.214.004-.072.002-.143.002-.215.005-.447.018-.893.064-1.335.138l-.03.005-.185.033-.105.02a7.718 7.718 0 00-.289.062l-.032.008a10.69 10.69 0 00-2.55.95l-.155.089c-.063.034-.125.07-.187.105-.046.027-.093.051-.14.079H5.19l-.01.005-.036.02v.002l.111.184 3.15 5.23a4.168 4.168 0 01.38-.202 4.294 4.294 0 011.628-.413c.071-.004.143-.008.214-.008zm.428.01v6.333c.325.034.647.103.96.209l4.66-4.66c-.173-.12-.348-.237-.528-.347l-.026-.015c-.056-.035-.112-.067-.168-.1l-.098-.056-.099-.055a12.735 12.735 0 00-.171-.092l-.027-.014a10.628 10.628 0 00-1.425-.617c-.69-.241-1.403-.41-2.128-.505l-.089-.012-.09-.01a6.56 6.56 0 00-.17-.019l-.049-.004-.204-.017a6.44 6.44 0 00-.255-.015c-.031-.003-.062-.003-.093-.004zM4.782 4.498a9.92 9.92 0 00-1.36 1.062l4.461 4.461.018.018c.049-.04.098-.078.149-.116l-.011-.018zm-1.67 1.36c-.05.05-.098.103-.147.154l-.149.155c-.33.357-.63.73-.902 1.118l-.039.056a10.588 10.588 0 00-.216.326 10.6 10.6 0 00-1.65 5.276l-.006.215-.003.214h6.317c0-.072.007-.143.01-.214.005-.072.006-.144.013-.215.081-.822.399-1.625.952-2.3.045-.055.096-.106.144-.16.048-.052.093-.107.144-.158zm16.255 1.464l-4.663 4.663c.106.312.175.634.21.959h6.332l-.004-.094a11.579 11.579 0 00-.032-.456l-.005-.052a13.044 13.044 0 00-.026-.241v-.009l-.033-.24v-.009a10.618 10.618 0 00-.327-1.493l-.003-.01a15.839 15.839 0 00-.07-.228l-.01-.03a14.111 14.111 0 00-.069-.204l-.02-.055a5.65 5.65 0 00-.153-.405 7.84 7.84 0 00-.093-.227 16.67 16.67 0 00-.063-.144l-.037-.081a13.776 13.776 0 00-.08-.171l-.024-.052-.096-.194-.014-.027a11.2 11.2 0 00-.112-.212l-.004-.008a10.615 10.615 0 00-.604-.98zm-4.43 6.05c0 .071-.006.142-.01.214-.003.072-.005.143-.012.214a4.29 4.29 0 01-.952 2.301c-.045.055-.096.107-.144.16-.048.053-.093.108-.144.159l4.467 4.467c.051-.051.099-.104.148-.155.05-.052.1-.103.148-.155.331-.358.633-.733.905-1.122l.032-.046.098-.144.085-.13.04-.063a10.597 10.597 0 001.647-5.272c.003-.071.004-.143.006-.214.001-.071.004-.143.004-.214zM.01 13.8l.004.093.01.179.005.076.017.206.005.046c.007.076.015.153.024.228l.003.022a9.605 9.605 0 00.033.248c.072.505.182 1.005.327 1.497l.002.006c.022.077.047.154.071.23l.004.014.005.014a15.737 15.737 0 00.153.439l.03.08.059.148a7.702 7.702 0 00.093.228l.062.14.038.084.078.169.027.054a10.677 10.677 0 00.225.441l.025.043 5.408-3.258.02-.012a4.314 4.314 0 01-.395-1.414h-.025zm.505 2.846l-.206.058.002.005zm6.425-1.052l-5.415 3.262c.083.139.17.273.259.406l.008.014.004.005.008.014h.001c.007.012.014.022.022.032l.001.002v.001a10.634 10.634 0 00.298.417l.006.008a9.963 9.963 0 00.29.368l.033.04c.043.052.086.103.13.153l.057.065.112.127.064.069.029.031.083.09.035.035c.049.051.098.103.149.153L7.58 16.42a3.86 3.86 0 01-.285-.321 4.422 4.422 0 01-.356-.505zm6.416 1.111c-.05.04-.1.079-.15.116l.011.018 3.257 5.407c.151-.099.3-.2.446-.307.315-.232.62-.484.914-.756l-4.46-4.46zm-5.457.003l-.015.015-4.46 4.46a8.966 8.966 0 00.195.176c.022.02.043.04.065.058l.152.13a10.622 10.622 0 00.215.174l.023.017.191.148.008.005c.268.2.547.389.834.564l.03.018.164.097.101.057a5.458 5.458 0 00.27.148c.008.004.016.01.025.013.162.085.327.164.493.24l.158-.385 2.243-5.448.009-.02a4.328 4.328 0 01-.701-.467zm4.951.353c-.061.037-.124.07-.187.104a4.318 4.318 0 01-3.271.336c-.069-.02-.135-.047-.203-.071-.067-.024-.136-.044-.202-.072l-2.242 5.444-.088.213-.075.183v.001l.017.007a.137.137 0 00.019.007l.005.003c.052.021.106.04.159.06.067.027.133.053.2.077l.102.04c.702.247 1.43.42 2.168.518l.087.012.09.01.172.019a7.173 7.173 0 00.252.022c.023.001.048.001.071.003l.184.011.112.005a7.06 7.06 0 00.358.007h.05a10.667 10.667 0 001.793-.15l.185-.034.105-.02.109-.023.18-.04.032-.008a10.684 10.684 0 002.55-.95c.052-.028.104-.06.156-.089.063-.034.125-.07.187-.105.043-.024.087-.047.13-.073h.001l.002-.002.002-.001.002-.001.007-.004.042-.025-.11-.183-.11-.184zm3.262 5.414l-.042.025.042-.024zm-.05.029zm-.005.004h-.002z" },
  "Node.js": { color: "#5FA04E", d: "M11.998,24c-0.321,0-0.641-0.084-0.922-0.247l-2.936-1.737c-0.438-0.245-0.224-0.332-0.08-0.383 c0.585-0.203,0.703-0.25,1.328-0.604c0.065-0.037,0.151-0.023,0.218,0.017l2.256,1.339c0.082,0.045,0.197,0.045,0.272,0l8.795-5.076 c0.082-0.047,0.134-0.141,0.134-0.238V6.921c0-0.099-0.053-0.192-0.137-0.242l-8.791-5.072c-0.081-0.047-0.189-0.047-0.271,0 L3.075,6.68C2.99,6.729,2.936,6.825,2.936,6.921v10.15c0,0.097,0.054,0.189,0.139,0.235l2.409,1.392 c1.307,0.654,2.108-0.116,2.108-0.89V7.787c0-0.142,0.114-0.253,0.256-0.253h1.115c0.139,0,0.255,0.112,0.255,0.253v10.021 c0,1.745-0.95,2.745-2.604,2.745c-0.508,0-0.909,0-2.026-0.551L2.28,18.675c-0.57-0.329-0.922-0.945-0.922-1.604V6.921 c0-0.659,0.353-1.275,0.922-1.603l8.795-5.082c0.557-0.315,1.296-0.315,1.848,0l8.794,5.082c0.57,0.329,0.924,0.944,0.924,1.603 v10.15c0,0.659-0.354,1.273-0.924,1.604l-8.794,5.078C12.643,23.916,12.324,24,11.998,24z M19.099,13.993 c0-1.9-1.284-2.406-3.987-2.763c-2.731-0.361-3.009-0.548-3.009-1.187c0-0.528,0.235-1.233,2.258-1.233 c1.807,0,2.473,0.389,2.747,1.607c0.024,0.115,0.129,0.199,0.247,0.199h1.141c0.071,0,0.138-0.031,0.186-0.081 c0.048-0.054,0.074-0.123,0.067-0.196c-0.177-2.098-1.571-3.076-4.388-3.076c-2.508,0-4.004,1.058-4.004,2.833 c0,1.925,1.488,2.457,3.895,2.695c2.88,0.282,3.103,0.703,3.103,1.269c0,0.983-0.789,1.402-2.642,1.402 c-2.327,0-2.839-0.584-3.011-1.742c-0.02-0.124-0.126-0.215-0.253-0.215h-1.137c-0.141,0-0.254,0.112-0.254,0.253 c0,1.482,0.806,3.248,4.655,3.248C17.501,17.007,19.099,15.91,19.099,13.993z" },
  "Git": { color: "#F03C2E", d: "M13.09 23.549a1.54 1.54 0 0 1-2.18 0L.451 13.089a1.54 1.54 0 0 1 0-2.179l7.191-7.19 2.733 2.733a1.85 1.85 0 0 0 .964 2.326v6.66a1.849 1.849 0 1 0 1.54 0V8.957l2.508 2.508a1.85 1.85 0 1 0 1.09-1.09l-2.634-2.634a1.85 1.85 0 0 0-2.378-2.377L8.73 2.63 10.91.451a1.54 1.54 0 0 1 2.179 0l10.459 10.46a1.54 1.54 0 0 1 0 2.179z" },
  "GitHub Actions": { color: "#2088FF", d: "M10.984 13.836a.5.5 0 0 1-.353-.146l-.745-.743a.5.5 0 1 1 .706-.708l.392.391 1.181-1.18a.5.5 0 0 1 .708.707l-1.535 1.533a.504.504 0 0 1-.354.146zm9.353-.147l1.534-1.532a.5.5 0 0 0-.707-.707l-1.181 1.18-.392-.391a.5.5 0 1 0-.706.708l.746.743a.497.497 0 0 0 .706-.001zM4.527 7.452l2.557-1.585A1 1 0 0 0 7.09 4.17L4.533 2.56A1 1 0 0 0 3 3.406v3.196a1.001 1.001 0 0 0 1.527.85zm2.03-2.436L4 6.602V3.406l2.557 1.61zM24 12.5c0 1.93-1.57 3.5-3.5 3.5a3.503 3.503 0 0 1-3.46-3h-2.08a3.503 3.503 0 0 1-3.46 3 3.502 3.502 0 0 1-3.46-3h-.558c-.972 0-1.85-.399-2.482-1.042V17c0 1.654 1.346 3 3 3h.04c.244-1.693 1.7-3 3.46-3 1.93 0 3.5 1.57 3.5 3.5S13.43 24 11.5 24a3.502 3.502 0 0 1-3.46-3H8c-2.206 0-4-1.794-4-4V9.899A5.008 5.008 0 0 1 0 5c0-2.757 2.243-5 5-5s5 2.243 5 5a5.005 5.005 0 0 1-4.952 4.998A2.482 2.482 0 0 0 7.482 12h.558c.244-1.693 1.7-3 3.46-3a3.502 3.502 0 0 1 3.46 3h2.08a3.503 3.503 0 0 1 3.46-3c1.93 0 3.5 1.57 3.5 3.5zm-15 8c0 1.378 1.122 2.5 2.5 2.5s2.5-1.122 2.5-2.5-1.122-2.5-2.5-2.5S9 19.122 9 20.5zM5 9c2.206 0 4-1.794 4-4S7.206 1 5 1 1 2.794 1 5s1.794 4 4 4zm9 3.5c0-1.378-1.122-2.5-2.5-2.5S9 11.122 9 12.5s1.122 2.5 2.5 2.5 2.5-1.122 2.5-2.5zm9 0c0-1.378-1.122-2.5-2.5-2.5S18 11.122 18 12.5s1.122 2.5 2.5 2.5 2.5-1.122 2.5-2.5zm-13 8a.5.5 0 1 0 1 0 .5.5 0 0 0-1 0zm2 0a.5.5 0 1 0 1 0 .5.5 0 0 0-1 0zm12 0c0 1.93-1.57 3.5-3.5 3.5a3.503 3.503 0 0 1-3.46-3.002c-.007.001-.013.005-.021.005l-.506.017h-.017a.5.5 0 0 1-.016-.999l.506-.017c.018-.002.035.006.052.007A3.503 3.503 0 0 1 20.5 17c1.93 0 3.5 1.57 3.5 3.5zm-1 0c0-1.378-1.122-2.5-2.5-2.5S18 19.122 18 20.5s1.122 2.5 2.5 2.5 2.5-1.122 2.5-2.5z" },
  "Docker": { color: "#6172FF", d: "M20.5 5A2.5 2.5 0 0 0 18 7.5 2.5 2.5 0 0 0 15.5 5H12v2a3 3 0 0 0 3 3h1.5v1.5H15A4.5 4.5 0 0 1 10.5 7V5H4a4 4 0 0 0-4 4v6a4 4 0 0 0 4 4h11a4 4 0 0 0 4-4v-5h2a3 3 0 0 0 3-3V5Z" },
  "MCP": { mono: true, d: "M13.85 0a4.16 4.16 0 0 0-2.95 1.217L1.456 10.66a.835.835 0 0 0 0 1.18.835.835 0 0 0 1.18 0l9.442-9.442a2.49 2.49 0 0 1 3.541 0 2.49 2.49 0 0 1 0 3.541L8.59 12.97l-.1.1a.835.835 0 0 0 0 1.18.835.835 0 0 0 1.18 0l.1-.098 7.03-7.034a2.49 2.49 0 0 1 3.542 0l.049.05a2.49 2.49 0 0 1 0 3.54l-8.54 8.54a1.96 1.96 0 0 0 0 2.755l1.753 1.753a.835.835 0 0 0 1.18 0 .835.835 0 0 0 0-1.18l-1.753-1.753a.266.266 0 0 1 0-.394l8.54-8.54a4.185 4.185 0 0 0 0-5.9l-.05-.05a4.16 4.16 0 0 0-2.95-1.218c-.2 0-.401.02-.6.048a4.17 4.17 0 0 0-1.17-3.552A4.16 4.16 0 0 0 13.85 0m0 3.333a.84.84 0 0 0-.59.245L6.275 10.56a4.186 4.186 0 0 0 0 5.902 4.186 4.186 0 0 0 5.902 0L19.16 9.48a.835.835 0 0 0 0-1.18.835.835 0 0 0-1.18 0l-6.985 6.984a2.49 2.49 0 0 1-3.54 0 2.49 2.49 0 0 1 0-3.54l6.983-6.985a.835.835 0 0 0 0-1.18.84.84 0 0 0-.59-.245" },
  "Supabase": { dark: "#3FCF8E", light: "#059669", d: "M11.9 1.036c-.015-.986-1.26-1.41-1.874-.637L.764 12.05C-.33 13.427.65 15.455 2.409 15.455h9.579l.113 7.51c.014.985 1.259 1.408 1.873.636l9.262-11.653c1.093-1.375.113-3.403-1.645-3.403h-9.642z" },
  "Firebase": { dark: "#FFCA28", light: "#DD2C00", d: "M19.455 8.369c-.538-.748-1.778-2.285-3.681-4.569-.826-.991-1.535-1.832-1.884-2.245a146 146 0 0 0-.488-.576l-.207-.245-.113-.133-.022-.032-.01-.005L12.57 0l-.609.488c-1.555 1.246-2.828 2.851-3.681 4.64-.523 1.064-.864 2.105-1.043 3.176-.047.241-.088.489-.121.738-.209-.017-.421-.028-.632-.033-.018-.001-.035-.002-.059-.003a7.46 7.46 0 0 0-2.28.274l-.317.089-.163.286c-.765 1.342-1.198 2.869-1.252 4.416-.07 2.01.477 3.954 1.583 5.625 1.082 1.633 2.61 2.882 4.42 3.611l.236.095.071.025.003-.001a9.59 9.59 0 0 0 2.941.568q.171.006.342.006c1.273 0 2.513-.249 3.69-.742l.008.004.313-.145a9.63 9.63 0 0 0 3.927-3.335c1.01-1.49 1.577-3.234 1.641-5.042.075-2.161-.643-4.304-2.133-6.371m-7.083 6.695c.328 1.244.264 2.44-.191 3.558-1.135-1.12-1.967-2.352-2.475-3.665-.543-1.404-.87-2.74-.974-3.975.48.157.922.366 1.315.622 1.132.737 1.914 1.902 2.325 3.461zm.207 6.022c.482.368.99.712 1.513 1.028-.771.21-1.565.302-2.369.273a8 8 0 0 1-.373-.022c.458-.394.869-.823 1.228-1.279zm1.347-6.431c-.516-1.957-1.527-3.437-3.002-4.398-.647-.421-1.385-.741-2.194-.95.011-.134.026-.268.043-.4.014-.113.03-.216.046-.313.133-.689.332-1.37.589-2.025.099-.25.206-.499.321-.74l.004-.008c.177-.358.376-.719.61-1.105l.092-.152-.003-.001c.544-.851 1.197-1.627 1.942-2.311l.288.341c.672.796 1.304 1.548 1.878 2.237 1.291 1.549 2.966 3.583 3.612 4.48 1.277 1.771 1.893 3.579 1.83 5.375-.049 1.395-.461 2.755-1.195 3.933-.694 1.116-1.661 2.05-2.8 2.708-.636-.318-1.559-.839-2.539-1.599.79-1.575.952-3.28.479-5.072zm-2.575 5.397c-.725.939-1.587 1.55-2.09 1.856-.081-.029-.163-.06-.243-.093l-.065-.026c-1.49-.616-2.747-1.656-3.635-3.01-.907-1.384-1.356-2.993-1.298-4.653.041-1.19.338-2.327.882-3.379.316-.07.638-.114.96-.131l.084-.002c.162-.003.324-.003.478 0 .227.011.454.035.677.07.073 1.513.445 3.145 1.105 4.852.637 1.644 1.694 3.162 3.144 4.515z" },
  "Figma": { color: "#F24E1E", d: "M15.852 8.981h-4.588V0h4.588c2.476 0 4.49 2.014 4.49 4.49s-2.014 4.491-4.49 4.491zM12.735 7.51h3.117c1.665 0 3.019-1.355 3.019-3.019s-1.355-3.019-3.019-3.019h-3.117V7.51zm0 1.471H8.148c-2.476 0-4.49-2.014-4.49-4.49S5.672 0 8.148 0h4.588v8.981zm-4.587-7.51c-1.665 0-3.019 1.355-3.019 3.019s1.354 3.02 3.019 3.02h3.117V1.471H8.148zm4.587 15.019H8.148c-2.476 0-4.49-2.014-4.49-4.49s2.014-4.49 4.49-4.49h4.588v8.98zM8.148 8.981c-1.665 0-3.019 1.355-3.019 3.019s1.355 3.019 3.019 3.019h3.117V8.981H8.148zM8.172 24c-2.489 0-4.515-2.014-4.515-4.49s2.014-4.49 4.49-4.49h4.588v4.441c0 2.503-2.047 4.539-4.563 4.539zm-.024-7.51a3.023 3.023 0 0 0-3.019 3.019c0 1.665 1.365 3.019 3.044 3.019 1.705 0 3.093-1.376 3.093-3.068v-2.97H8.148zm7.704 0h-.098c-2.476 0-4.49-2.014-4.49-4.49s2.014-4.49 4.49-4.49h.098c2.476 0 4.49 2.014 4.49 4.49s-2.014 4.49-4.49 4.49zm-.097-7.509c-1.665 0-3.019 1.355-3.019 3.019s1.355 3.019 3.019 3.019h.098c1.665 0 3.019-1.355 3.019-3.019s-1.355-3.019-3.019-3.019h-.098z" },
};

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
      const icon = STACK_ICONS[item];
      const iconColor = icon ? (icon.mono ? c.ink : (icon[mode] || icon.color)) : c.ink;
      const el = pillEl(px, ry, item, {
        bg: c.surface,
        stroke: c.border,
        fg: c.ink,
        h: 28,
        rx: 14,
        fontSize: 10.6,
        padL: 9,
        padR: 10,
        charW: 5.5,
        cls: 's',
        weight: '600',
        iconPath: icon ? icon.d : '',
        iconColor,
        iconSize: 12,
        iconGap: 5
      });
      px += el.w + 5;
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
