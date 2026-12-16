import fs from 'node:fs/promises';

const login = process.env.GITHUB_LOGIN || 'AdhaRafi';
const token = process.env.PROFILE_TOKEN || process.env.GITHUB_TOKEN || '';
const args = new Set(process.argv.slice(2));
const useRestFallback = args.has('--fallback-rest');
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
    empty: '#ddd8ca',
    levels: ['#d7ddd0', '#b3c7a8', '#819f78', '#537449']
  } : {
    bg: '#0b0d0b',
    line: '#4b4738',
    hair: '#24271f',
    text: '#c4c8ad',
    muted: '#777c69',
    phosphor: '#9bc67f',
    empty: '#171b17',
    levels: ['#253026', '#3b5038', '#5f8056', '#91bd78']
  };
}

function levelFor(count, max) {
  if (!count || count <= 0) return 0;
  const ratio = count / Math.max(1, max);
  if (ratio <= 0.25) return 1;
  if (ratio <= 0.5) return 2;
  if (ratio <= 0.75) return 3;
  return 4;
}

function svgStart(w, h, c, title) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(title)}">
  <title>${esc(title)}</title>
  <rect width="${w}" height="${h}" rx="10" fill="${c.bg}"/>
  <rect x="0.5" y="0.5" width="${w - 1}" height="${h - 1}" rx="9.5" fill="none" stroke="${c.line}"/>
  <style>
    .m{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
    .label{font-size:11px;letter-spacing:1.35px}
    .small{font-size:12px}.body{font-size:13px}
  </style>`;
}

function renderActivity(data, mode) {
  const c = theme(mode);
  const W = 920;
  const H = 286;
  let s = svgStart(W, H, c, `${data.user.login} rolling year GitHub activity (${mode})`);

  const contribText = data.totals.contributions === null
    ? 'SYNC PENDING'
    : `${fmt(data.totals.contributions)} CONTRIBUTIONS`;

  s += `<text x="22" y="27" fill="${c.muted}" class="m label">ACTIVITY / LAST 12 MONTHS</text>`;
  s += `<text x="898" y="27" text-anchor="end" fill="${c.text}" class="m body">${contribText}</text>`;
  s += `<line x1="22" y1="39" x2="898" y2="39" stroke="${c.hair}"/>`;

  const days = data.calendar || [];
  const max = Math.max(1, ...days.map(d => d.contributionCount || 0));
  const weekCount = days.length ? Math.max(1, ...days.map(d => d.weekIndex || 0)) + 1 : 53;
  const cell = 10;
  const gap = 3;
  const y0 = 71;
  const gridWidth = weekCount * cell + (weekCount - 1) * gap;
  const x0 = Math.max(48, Math.round((W - gridWidth) / 2));

  if (days.length) {
    const seen = new Set();
    let lastMonthX = -999;
    for (const day of days) {
      const m = day.date.slice(0, 7);
      const mx = x0 + (day.weekIndex || 0) * (cell + gap);
      if (!seen.has(m)) {
        seen.add(m);
        if (mx - lastMonthX >= 28 && mx <= x0 + gridWidth - 18) {
          const name = new Date(day.date + 'T00:00:00Z').toLocaleString('en', { month: 'short', timeZone: 'UTC' });
          s += `<text x="${mx}" y="58" fill="${c.muted}" class="m small">${name}</text>`;
          lastMonthX = mx;
        }
      }
      const level = levelFor(day.contributionCount, max);
      const fill = level === 0 ? c.empty : c.levels[level - 1];
      const x = x0 + (day.weekIndex || 0) * (cell + gap);
      const y = y0 + day.weekday * (cell + gap);
      s += `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="1.5" fill="${fill}"/>`;
    }
  } else {
    for (let w = 0; w < weekCount; w++) {
      for (let d = 0; d < 7; d++) {
        const x = x0 + w * (cell + gap);
        const y = y0 + d * (cell + gap);
        s += `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="1.5" fill="${c.empty}"/>`;
      }
    }
    s += `<text x="${Math.round(W / 2)}" y="119" text-anchor="middle" fill="${c.muted}" class="m small">heatmap updates automatically on first GitHub Actions run</text>`;
  }

  const labelX = Math.max(22, x0 - 26);
  s += `<text x="${labelX}" y="${y0 + 1 * (cell + gap) + 9}" fill="${c.muted}" class="m small">M</text>`;
  s += `<text x="${labelX}" y="${y0 + 3 * (cell + gap) + 9}" fill="${c.muted}" class="m small">W</text>`;
  s += `<text x="${labelX}" y="${y0 + 5 * (cell + gap) + 9}" fill="${c.muted}" class="m small">F</text>`;

  const langs = (data.languages || []).slice(0, 5);
  const ly = 203;
  const barX = 22;
  const barW = 876;
  const barH = 11;

  s += `<line x1="22" y1="173" x2="898" y2="173" stroke="${c.hair}"/>`;
  s += `<text x="22" y="194" fill="${c.muted}" class="m label">CODE MASS / OWN PUBLIC REPOSITORIES</text>`;
  s += `<rect x="${barX}" y="${ly}" width="${barW}" height="${barH}" rx="1.5" fill="${c.empty}"/>`;

  let bx = barX;
  for (let i = 0; i < langs.length; i++) {
    const w = barW * (langs[i].percent / 100);
    const fill = i === 0 ? c.phosphor : (i === 1 ? c.levels[2] : (i === 2 ? c.levels[1] : c.line));
    s += `<rect x="${bx.toFixed(1)}" y="${ly}" width="${Math.max(1, w).toFixed(1)}" height="${barH}" fill="${fill}"/>`;
    bx += w;
  }

  let tx = 22;
  for (const [i, l] of langs.entries()) {
    const fill = i === 0 ? c.phosphor : c.text;
    const text = `${l.name} ${l.percent.toFixed(1)}%`;
    s += `<text x="${tx}" y="243" fill="${fill}" class="m small">${esc(text)}</text>`;
    tx += Math.min(185, Math.max(115, 28 + text.length * 7.5));
  }

  const secondary = data.totals.contributions === null
    ? `repositories ${fmt(data.user.repositories)}   followers ${fmt(data.user.followers)}`
    : `commits ${fmt(data.totals.commits)}   PR ${fmt(data.totals.pullRequests)}   issues ${fmt(data.totals.issues)}   reviews ${fmt(data.totals.reviews)}`;
  s += `<text x="22" y="269" fill="${c.muted}" class="m small">${secondary}</text>`;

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
if (token) {
  data = await fetchGraphQLData();
} else if (useRestFallback) {
  data = await fetchRestFallbackData();
} else {
  throw new Error('GITHUB_TOKEN or PROFILE_TOKEN is required (or pass --fallback-rest for initial placeholder)');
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

await fs.writeFile(dataUrl, JSON.stringify(data, null, 2) + '\n', 'utf8');
await fs.writeFile(darkSvgUrl, renderActivity(data, 'dark'), 'utf8');
await fs.writeFile(lightSvgUrl, renderActivity(data, 'light'), 'utf8');

console.log(`Generated activity SVGs for ${login} (contributions=${data.totals.contributions ?? 'pending'}, langs=${data.languages.length})`);
