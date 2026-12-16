import fs from 'node:fs/promises';

const login = process.env.GITHUB_LOGIN || 'AdhaRafi';
const token = process.env.PROFILE_TOKEN || process.env.GITHUB_TOKEN || '';
const args = new Set(process.argv.slice(2));
const useRestFallback = args.has('--fallback-rest');
const fromCache = args.has('--from-cache');
const forceWrite = args.has('--force');

const outDirUrl = new URL('../assets/generated/', import.meta.url);
const dataUrl = new URL('../assets/generated/data.json', import.meta.url);
const darkSvgUrl = new URL('../assets/generated/activity-dark.svg', import.meta.url);
const lightSvgUrl = new URL('../assets/generated/activity-light.svg', import.meta.url);

const esc = s => String(s).replace(/[&<>"']/g, ch => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;'
}[ch]));

const fmt = n => new Intl.NumberFormat('en-US').format(n);

function theme(mode) {
  return mode === 'light' ? {
    bg: '#f3f0e7',
    line: '#746c57',
    hair: '#c6bfad',
    text: '#302f28',
    muted: '#716d60',
    phosphor: '#385e3b',
    snake: '#2e7d32',
    empty: '#ddd8ca',
    levels: ['#d7ddd0', '#b3c7a8', '#819f78', '#537449']
  } : {
    bg: '#0b0d0b',
    line: '#4b4738',
    hair: '#24271f',
    text: '#c4c8ad',
    muted: '#777c69',
    phosphor: '#9bc67f',
    snake: '#a8ff60',
    empty: '#171b17',
    levels: ['#253026', '#3b5038', '#5f8056', '#91bd78']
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

function renderActivity(data, mode) {
  const c = theme(mode);
  const W = 920;
  const H = 286;
  const days = data.calendar || [];
  const max = Math.max(1, ...days.map(d => d.contributionCount || 0));
  const weekCount = days.length ? Math.max(1, ...days.map(d => d.weekIndex || 0)) + 1 : 53;
  const cell = 10;
  const gap = 3;
  const stepPx = cell + gap;
  const y0 = 71;
  const gridWidth = weekCount * cell + (weekCount - 1) * gap;
  const x0 = Math.max(48, Math.round((W - gridWidth) / 2));

  const snake = buildSnakePath(days, weekCount);
  const animCssParts = [
    `:root{--ce:${c.empty};--c1:${c.levels[0]};--c2:${c.levels[1]};--c3:${c.levels[2]};--c4:${c.levels[3]};--cs:${c.snake}}`,
    `.m{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}`,
    `.label{font-size:11px;letter-spacing:1.35px}`,
    `.small{font-size:12px}.body{font-size:13px}`,
    `.c{shape-rendering:geometricPrecision;fill:var(--ce);animation:none ${snake.durationMs}ms linear infinite}`,
    `.s{shape-rendering:geometricPrecision;fill:var(--cs);animation:none ${snake.durationMs}ms linear infinite}`
  ];

  const activeAnimNames = new Map();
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
          monthSvg += `<text x="${mx}" y="58" fill="${c.muted}" class="m small">${name}</text>`;
          lastMonthX = mx;
        }
      }
      const level = levelFor(day.contributionCount, max);
      const gx = (day.weekIndex || 0) * stepPx;
      const gy = day.weekday * stepPx;
      if (level > 0) {
        const key = `${day.weekIndex || 0},${day.weekday}`;
        const cid = `c${activeCounter++}`;
        activeAnimNames.set(key, { cid, level });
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
        gridSvg += `<rect class="c ${cid}" x="${gx}" y="${gy}" width="${cell}" height="${cell}" rx="1.5"/>`;
      } else {
        gridSvg += `<rect x="${gx}" y="${gy}" width="${cell}" height="${cell}" rx="1.5" fill="${c.empty}"/>`;
      }
    }
  } else {
    for (let w = 0; w < weekCount; w++) {
      for (let d = 0; d < 7; d++) {
        gridSvg += `<rect x="${w * stepPx}" y="${d * stepPx}" width="${cell}" height="${cell}" rx="1.5" fill="${c.empty}"/>`;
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
    animCssParts.push(`@keyframes ${seg.id}{${kf}}.s.${seg.id}{animation-name:${seg.id}}`);
    snakeSvg += `<rect class="s ${seg.id}" x="${seg.x}" y="${seg.y}" width="${seg.size}" height="${seg.size}" rx="${seg.rx}" opacity="${seg.op}"/>`;
  }

  const title = `${data.user.login} rolling year GitHub activity (${mode})`;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}">\n`;
  s += `  <title>${esc(title)}</title>\n`;
  s += `  <style>${animCssParts.join('')}</style>\n`;
  s += `  <rect width="${W}" height="${H}" rx="10" fill="${c.bg}"/>\n`;
  s += `  <rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="9.5" fill="none" stroke="${c.line}"/>\n`;

  const contribText = data.totals.contributions === null
    ? 'SYNC PENDING'
    : `${fmt(data.totals.contributions)} CONTRIBUTIONS`;

  s += `  <text x="22" y="27" fill="${c.muted}" class="m label">ACTIVITY / LAST 12 MONTHS</text>\n`;
  s += `  <text x="898" y="27" text-anchor="end" fill="${c.text}" class="m body">${contribText}</text>\n`;
  s += `  <line x1="22" y1="39" x2="898" y2="39" stroke="${c.hair}"/>\n`;
  s += `  ${monthSvg}\n`;
  s += `  <g transform="translate(${x0},${y0})">${gridSvg}${snakeSvg}</g>\n`;

  const labelX = Math.max(22, x0 - 26);
  s += `  <text x="${labelX}" y="${y0 + 1 * stepPx + 9}" fill="${c.muted}" class="m small">M</text>`;
  s += `<text x="${labelX}" y="${y0 + 3 * stepPx + 9}" fill="${c.muted}" class="m small">W</text>`;
  s += `<text x="${labelX}" y="${y0 + 5 * stepPx + 9}" fill="${c.muted}" class="m small">F</text>\n`;

  const langs = (data.languages || []).slice(0, 5);
  const ly = 203;
  const barX = 22;
  const barW = 876;
  const barH = 11;

  s += `  <line x1="22" y1="173" x2="898" y2="173" stroke="${c.hair}"/>\n`;
  s += `  <text x="22" y="194" fill="${c.muted}" class="m label">CODE MASS / OWN PUBLIC REPOSITORIES</text>\n`;
  s += `  <rect x="${barX}" y="${ly}" width="${barW}" height="${barH}" rx="1.5" fill="${c.empty}"/>\n`;

  let bx = barX;
  for (let i = 0; i < langs.length; i++) {
    const w = barW * (langs[i].percent / 100);
    const fill = i === 0 ? c.phosphor : (i === 1 ? c.levels[2] : (i === 2 ? c.levels[1] : c.line));
    s += `  <rect x="${bx.toFixed(1)}" y="${ly}" width="${Math.max(1, w).toFixed(1)}" height="${barH}" fill="${fill}"/>\n`;
    bx += w;
  }

  let tx = 22;
  for (const [i, l] of langs.entries()) {
    const fill = i === 0 ? c.phosphor : c.text;
    const text = `${l.name} ${l.percent.toFixed(1)}%`;
    s += `  <text x="${tx}" y="243" fill="${fill}" class="m small">${esc(text)}</text>\n`;
    tx += Math.min(185, Math.max(115, 28 + text.length * 7.5));
  }

  const secondary = data.totals.contributions === null
    ? `repositories ${fmt(data.user.repositories)}   followers ${fmt(data.user.followers)}`
    : `commits ${fmt(data.totals.commits)}   PR ${fmt(data.totals.pullRequests)}   issues ${fmt(data.totals.issues)}   reviews ${fmt(data.totals.reviews)}`;
  s += `  <text x="22" y="269" fill="${c.muted}" class="m small">${secondary}</text>\n`;

  return s + '</svg>\n';
}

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

const svgsPresent = (await fileExists(darkSvgUrl)) && (await fileExists(lightSvgUrl));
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
await fs.writeFile(darkSvgUrl, renderActivity(data, 'dark'), 'utf8');
await fs.writeFile(lightSvgUrl, renderActivity(data, 'light'), 'utf8');

console.log(`Generated animated activity SVGs for ${login} (contributions=${data.totals.contributions ?? 'pending'}, langs=${data.languages.length})`);
