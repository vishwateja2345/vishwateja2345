// Draws the contribution skyline, wide and phone-sized.
// Usage: GITHUB_TOKEN=... node scripts/stats.mjs <login> <output folder>
import { writeFileSync } from "node:fs";

const [login, folder] = process.argv.slice(2);

async function query(text) {
  const response = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { authorization: `Bearer ${process.env.GITHUB_TOKEN}`, "user-agent": "profile-stats" },
    body: JSON.stringify({ query: text, variables: { login } }),
  });
  const body = await response.json();
  if (!response.ok || body.errors) throw new Error(JSON.stringify(body));
  return body.data.user;
}

const { createdAt, repositories } = await query(
  "query($login:String!){user(login:$login){createdAt repositories(first:100,ownerAffiliations:OWNER,isFork:false){nodes{stargazerCount}}}}",
);
const stars = repositories.nodes.reduce((sum, repo) => sum + repo.stargazerCount, 0);
const firstYear = new Date(createdAt).getUTCFullYear();
const now = new Date();
const days = [];
for (let year = firstYear; year <= now.getUTCFullYear(); year++) {
  const to = year === now.getUTCFullYear() ? now.toISOString() : `${year}-12-31T23:59:59Z`;
  const user = await query(
    `query($login:String!){user(login:$login){contributionsCollection(from:"${year}-01-01T00:00:00Z",to:"${to}"){contributionCalendar{weeks{contributionDays{contributionCount}}}}}}`,
  );
  user.contributionsCollection.contributionCalendar.weeks.forEach((week) =>
    week.contributionDays.forEach((day) => days.push(day.contributionCount)),
  );
}

const total = days.reduce((a, b) => a + b, 0);
let longest = 0;
let run = 0;
for (const count of days) {
  run = count ? run + 1 : 0;
  longest = Math.max(longest, run);
}
// Today may still be empty without ending the streak
const settled = days.at(-1) ? days : days.slice(0, -1);
const current = settled.length - 1 - settled.findLastIndex((count) => !count);

function draw({ W, H, WEEKS, columns, period }) {
  const GROUND = H - 24;
  const top = columns === 4 ? 108 : 172;
  const recent = days.slice(-WEEKS * 7);
  const weeks = Array.from({ length: WEEKS }, (_, i) => recent.slice(i * 7, i * 7 + 7).reduce((a, b) => a + b, 0));
  const peak = Math.max(...weeks, 1);
  const step = (W - 40) / WEEKS;
  const heights = weeks.map((count) => 10 + 150 * (count / peak) ** 0.4);

  const buildings = heights
    .map((height, i) => {
      const x = 20 + i * step;
      const windows = [];
      for (let y = GROUND - height + 7; y < GROUND - 8; y += 9)
        for (const dx of [3, 8.5])
          if ((i * 7 + Math.round(y) * 3 + dx * 2) % 5 > 1.5)
            windows.push(
              `<rect x="${(x + dx).toFixed(1)}" y="${y.toFixed(1)}" width="3" height="4"${(i + Math.round(y)) % 6 ? "" : ` class="w" style="animation-delay:-${i % 5}s"`}/>`,
            );
      return `<rect x="${x.toFixed(1)}" y="${(GROUND - height).toFixed(1)}" width="${(step - 1.5).toFixed(1)}" height="${height.toFixed(1)}" fill="url(#b)"/><g fill="#fde68a">${windows.join("")}</g>`;
    })
    .join("");

  const walk = heights
    .map((height, i) => {
      const y = GROUND - Math.max(height, heights[i + 1] ?? 0);
      return `${((i / (WEEKS - 1)) * 94 + 3).toFixed(2)}%{transform:translate(${(20 + (i + 0.5) * step).toFixed(1)}px,${y.toFixed(1)}px);opacity:1}`;
    })
    .join("");
  const edge = (i, x) => `transform:translate(${x}px,${(GROUND - heights[i]).toFixed(1)}px);opacity:0`;

  const starsInSky = Array.from(
    { length: 46 },
    (_, i) =>
      `<circle cx="${Math.round(((i * 0.7548777) % 1) * W)}" cy="${Math.round(top + ((i * 0.5698403) % 1) * 130)}" r="${i % 4 ? 0.8 : 1.4}"${i % 3 ? "" : ` class="w" style="animation-delay:-${i % 7}s"`}/>`,
  ).join("");

  const cards = [
    [total.toLocaleString("en-US"), `contributions since ${firstYear}`, "#36BCF7"],
    [`${current} ${current === 1 ? "day" : "days"}`, "current streak", "#34d399"],
    [`${longest} days`, "longest streak", "#a78bfa"],
    [stars.toLocaleString("en-US"), "stars earned", "#fbbf24"],
  ]
    .map(([value, label, color], i) => {
      const x = 24 + (i % columns) * (columns === 4 ? 208 : 232);
      const y = 52 + Math.floor(i / columns) * 72;
      return `<text x="${x}" y="${y}" fill="${color}" font-size="32" font-weight="700">${value}</text><text x="${x}" y="${y + 26}" fill="#a5b0d6" font-size="${columns === 4 ? 13 : 14}">${label}</text>`;
    })
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${total} contributions since ${firstYear}, current streak ${current} days, longest streak ${longest} days, ${stars} stars. A cat walks over a skyline whose buildings are my weekly contributions over the past ${period}.">
<style>text{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
.w{animation:w 5s ease-in-out infinite}@keyframes w{50%{opacity:.2}}
.cat{animation:cat 34s linear infinite}@keyframes cat{0%{${edge(0, 6)}}${walk}100%{${edge(WEEKS - 1, W - 6)}}}
.bob{animation:bob .4s ease-in-out infinite alternate}@keyframes bob{to{transform:translateY(-1.5px)}}
.l{animation:l .4s ease-in-out infinite alternate}.l2{animation-delay:-.4s}@keyframes l{from{transform:rotate(-22deg)}to{transform:rotate(22deg)}}
.t{animation:t 1.2s ease-in-out infinite alternate}@keyframes t{from{transform:rotate(-10deg)}to{transform:rotate(14deg)}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}.cat{transform:translate(${(20 + 0.5 * step).toFixed(1)}px,${(GROUND - heights[0]).toFixed(1)}px)}}</style>
<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#0d1230"/><stop offset="1" stop-color="#2a1f5c"/></linearGradient><linearGradient id="b" gradientUnits="userSpaceOnUse" x1="0" y1="${GROUND - 140}" x2="0" y2="${GROUND}"><stop stop-color="#7c5cff"/><stop offset="1" stop-color="#1d3a78"/></linearGradient><clipPath id="p"><rect width="${W}" height="${H}" rx="22"/></clipPath></defs>
<g clip-path="url(#p)"><rect width="${W}" height="${H}" fill="url(#sky)"/><g fill="#fff">${starsInSky}</g><circle cx="${W - 96}" cy="${top + 28}" r="22" fill="#fde9c8"/><circle cx="${W - 87}" cy="${top + 22}" r="19" fill="#17163f"/>
${buildings}<rect y="${GROUND}" width="${W}" height="${H - GROUND}" fill="#070a1c"/><text x="${W / 2}" y="${GROUND + 16}" text-anchor="middle" fill="#a5b0d6" font-size="11">each building is one week of my past ${period}</text>
<g class="cat"><g class="bob" stroke-linecap="round" stroke-linejoin="round"><g transform="translate(0 -8)"><path class="t" style="transform-origin:-13px -8px" d="M-13-8q-12-2-10-15" fill="none" stroke="#0a0b10" stroke-width="4"/><g stroke="#0a0b10" stroke-width="4"><path class="l" style="transform-origin:-9px -2px" d="M-9-2v9"/><path class="l l2" style="transform-origin:-5px -2px" d="M-5-2v9"/><path class="l l2" style="transform-origin:6px -2px" d="M6-2v9"/><path class="l" style="transform-origin:10px -2px" d="M10-2v9"/></g><rect x="-15" y="-13" width="28" height="14" rx="7" fill="#0a0b10"/><path d="M5-21l1-10 7 5h5l6-5 1 11c0 7-4 11-10 11S5-14 5-21z" fill="#0a0b10"/><path d="M8-21h17v2q-1 4-4 4t-4-4q-1 4-4 4t-5-4z" fill="#dfe7ff"/><path d="M7-10l8 3" stroke="#fff" stroke-width="3"/></g></g></g></g>
<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="22" fill="none" stroke="#36BCF7" stroke-opacity=".4"/>${cards}</svg>`;
}

writeFileSync(`${folder}/stats.svg`, draw({ W: 866, H: 360, WEEKS: 52, columns: 4, period: "year" }));
writeFileSync(`${folder}/stats-mobile.svg`, draw({ W: 430, H: 400, WEEKS: 26, columns: 2, period: "six months" }));
console.log({ total, current, longest, stars });
