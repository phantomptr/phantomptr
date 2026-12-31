#!/usr/bin/env node
// The site's numbers, read from GitHub once (here, by .github/workflows/stats.yml every day)
// instead of by every visitor: the unauthenticated API allows 60 calls an hour per address, and
// the page used to spend 7 a visit. One run writes everything that is made from those numbers:
//
//   data/stats.json    stars, downloads, latest releases, the release calendar, the download trend,
//                      downloads by platform, whether the sites answer
//   data/history.json  one row a day: [when, downloads, stars]; the trend is made from it
//   hi                 the site as a terminal card:  curl -L phantomptr.com/hi
//   llms.txt           the site for AI agents (llmstxt.org)
//   feed.xml           every project's releases, and the posts of blog/, in one Atom feed
//   index.html         the three figures in its HTML, for readers without JavaScript
//   data/city-*.svg    the last 90 days of releases as a city, for the top of README.md
//   README.md          the lines between <!-- stats:start --> and <!-- stats:end -->
//
//   node scripts/stats.mjs      rewrite them (GITHUB_TOKEN or GH_TOKEN raises the limit)
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { lists, rules } from "./guest-filter.mjs";

const OWNER = "phantomptr";
const SITE = "https://phantomptr.com";
const PROJECTS = {
  ps5upload: { name: "PS5Upload", url: "https://ps5upload.phantomptr.com/", text: "ps5upload.text" },
  ps4upload: { name: "PS4Upload", url: "https://ps4upload.phantomptr.com/", text: "ps4upload.text" },
  ns2bench: { name: "NS2Bench", url: "https://ns2bench.phantomptr.com/", text: "ns2bench.text" },
  ns2upload: { name: "NS2Upload", url: "https://ns2upload.phantomptr.com/", text: "ns2upload.text" },
  ps5term: { name: "PS5Term", url: "https://ps5term.phantomptr.com/", text: "ps5term.text" },
  ava1: { name: "AVA1", url: "https://github.com/phantomptr/ava1", text: "ava1.text" },
};
const DISCORD_INVITE = "fzK3xddtrM";
const DAY = 86400e3;

const path = (p) => new URL(`../${p}`, import.meta.url);
const read = (p) => readFileSync(path(p), "utf8");
const readJson = (p, fallback) => (existsSync(path(p)) ? JSON.parse(read(p)) : fallback);
const write = (p, text) => writeFileSync(path(p), text);

const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
const get = async (url, headers = {}) => {
  const res = await fetch(url, { headers: { "User-Agent": "site-stats", ...headers } });
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.json();
};
const api = (p) => get(`https://api.github.com/${p}`, { Accept: "application/vnd.github+json", ...(token ? { Authorization: `Bearer ${token}` } : {}) });
/** A number from somewhere that is not GitHub: if it cannot be read today, yesterday's stays. */
const soft = async (was, ask) => {
  try {
    return (await ask()) ?? was ?? null;
  } catch (e) {
    console.warn(`kept the last value: ${e.message}`);
    return was ?? null;
  }
};

const before = readJson("data/stats.json", {});
const now = new Date();
const today = now.toISOString().slice(0, 10);

// ── GitHub: stars, downloads, releases ─────────────────────────────────────

/** What a release file is for: a platform, or null for what nobody installs (the update feed
 *  the apps read, checksums, licenses). The operating systems are asked first: every file of
 *  PS5Upload has "ps5" in its name. */
function platform(name) {
  if (/(^|[-.])(latest|altstore)\.json$|^LICENSE|^NOTICE|LICENSES|NOTICES|SHA256SUMS|\.sha256$|\.sig$/i.test(name)) return null;
  if (/android|\.apk$/i.test(name)) return "android";
  if (/[-_.]ios[-_.]|\.ipa$/i.test(name)) return "ios";
  if (/[-_.]win(dows)?[-_.]|\.exe$|\.msi$/i.test(name)) return "windows";
  if (/[-_.]mac(os)?[-_.]|\.dmg$/i.test(name)) return "mac";
  if (/linux|\.AppImage$|\.deb$|\.rpm$/i.test(name)) return "linux";
  if (/\.pkg$|\.elf$|\.nro$|^PS5Term-|-Play-/i.test(name)) return "console";
  return "other"; // source archives, board firmware
}

const repos = {};
const platforms = { windows: 0, mac: 0, linux: 0, android: 0, ios: 0, console: 0, other: 0 };
let checks = 0; // downloads of the files nobody installs, mostly the apps asking for updates
const shipped = []; // every release of every project, newest first
for (const name of Object.keys(PROJECTS)) {
  const repo = await api(`repos/${OWNER}/${name}`);
  const releases = [];
  for (let page = 1; ; page++) {
    const batch = await api(`repos/${OWNER}/${name}/releases?per_page=100&page=${page}`);
    releases.push(...batch.filter((r) => !r.draft));
    if (batch.length < 100) break;
  }
  // A download is a file somebody installs. The update feed the apps read at every start
  // (latest.json), checksums and licenses are counted apart: they were half of the old total.
  let downloads = 0;
  for (const r of releases) {
    for (const a of r.assets) {
      const p = platform(a.name);
      if (!p) checks += a.download_count;
      else {
        platforms[p] += a.download_count;
        downloads += a.download_count;
      }
    }
  }
  repos[name] = { stars: repo.stargazers_count, forks: repo.forks_count, downloads, releases: releases.length, latest: releases[0]?.tag_name ?? null };
  for (const r of releases) shipped.push({ repo: name, tag: r.tag_name, at: r.published_at, url: r.html_url, notes: r.body ?? "" });
}
shipped.sort((a, b) => b.at.localeCompare(a.at));

// data/scores.json: the arcade's best scores. The server has them in memory only, so once a day the
// best of what is kept here and what is there now is written down. No answer: they stay as they are.
{
  const { merge } = await import("../scores.js");
  const kept = readJson("data/scores.json", {});
  const now_ = await get("https://hub.phantomptr.com/arcade").catch(() => ({}));
  const all = Object.fromEntries(["stack", "flight", "memory"].map((id) => [id, merge(kept[id], now_[id], id === "memory")]));
  write("data/scores.json", `${JSON.stringify(all)}\n`);
}

// data/releases.json: every release, oldest first, for the city on the homepage (city.js):
// [minutes since 1970, which project, tag].
{
  const names = Object.keys(PROJECTS);
  const list = shipped.map((r) => [Math.floor(Date.parse(r.at) / 60e3), names.indexOf(r.repo), r.tag]).reverse();
  write("data/releases.json", `${JSON.stringify({ projects: names, releases: list })}\n`);
}

// data/city-dark.svg and city-light.svg: the homepage's city as a picture, for the GitHub profile.
{
  const [W, H, GROUND, DAYS] = [1200, 340, 316, 90];
  const COLORS = {
    dark: { sky: ["#0a0b2a", "#1a1850", "#6b3f74"], far: "#171640", house: "#0c0d2b", edge: "#3a3b82", ground: "#0a0b22", orb: "#eef0ff", windows: ["#5eb0ff", "#a99bff", "#ff7d86", "#b6e35a", "#5eead4", "#ffc65c"] },
    light: { sky: ["#a9cdfb", "#d5e4fb", "#fbe3d3"], far: "#b7cbf0", house: "#f7faff", edge: "#8ea9dc", ground: "#dfe8f8", orb: "#ffd76a", windows: ["#1a7fe8", "#6a5be0", "#e5404e", "#5a8f00", "#0d9c8a", "#e0930a"] },
  };
  const hash = (n) => {
    const x = Math.sin(n * 127.1 + 11.7) * 43758.5453;
    return x - Math.floor(x);
  };
  const r = (n) => Math.round(n * 10) / 10;
  const names = Object.keys(PROJECTS);
  const last = Math.floor(now / DAY);
  const days = Array.from({ length: DAYS }, () => []);
  for (const rel of [...shipped].reverse()) days[Math.floor(Date.parse(rel.at) / DAY) - last + DAYS - 1]?.push(names.indexOf(rel.repo));
  const col = (W - 40) / DAYS;
  const floor = Math.min(17, (H - 110) / Math.max(...days.map((d) => d.length)));
  for (const [name, c] of Object.entries(COLORS)) {
    const dark = name === "dark";
    const windows = c.windows.map(() => ["", ""]); // for each project: the steady ones, and those that flicker
    let houses = "";
    days.forEach((list, d) => {
      if (!list.length) return;
      const x = 20 + d * col;
      const top = GROUND - list.length * floor - 3;
      houses += `M${r(x)} ${GROUND}V${r(top)}h${r(col - 2)}V${GROUND}z`;
      list.forEach((p, f) => {
        const w = (col - 7) / 2;
        for (const k of [0, 1]) windows[p][hash(d * 31 + f * 7 + k) > 0.86 ? 1 : 0] += `M${r(x + 1.7 + k * (w + 1.6))} ${r(GROUND - (f + 1) * floor + 1.5)}h${r(w)}v${r(floor - 4)}h-${r(w)}z`;
      });
    });
    const stars = dark ? Array.from({ length: 70 }, (_, i) => `<circle cx="${r(hash(i) * W)}" cy="${r(hash(i + 999) * 190)}" r="${r(0.5 + hash(i + 50))}" opacity="${r(0.3 + hash(i + 7) * 0.6)}"/>`).join("") : "";
    const hills = Array.from({ length: 31 }, (_, i) => `M${i * 40 - 6} ${GROUND}v${-r(24 + hash(i * 3) * 80)}h36V${GROUND}z`).join("");
    write(`data/city-${name}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img"><title>A city: one tower a day, one row of windows for every release of the last ${DAYS} days</title><defs><linearGradient id="s" x2="0" y2="1">${c.sky.map((color, i) => `<stop offset="${i / 2}" stop-color="${color}"/>`).join("")}</linearGradient><linearGradient id="g" x2="1" y2="1"><stop stop-color="#5eb0ff"/><stop offset=".55" stop-color="#8a7dff"/><stop offset="1" stop-color="#ff6b68"/></linearGradient><clipPath id="c"><rect width="${W}" height="${H}" rx="18"/></clipPath></defs><style>@media (prefers-reduced-motion:no-preference){.f{animation:f 5s ease-in-out infinite}.f1{animation-delay:-1.7s}.f2{animation-delay:-3.1s}.b{animation:b 4s ease-in-out infinite}}@keyframes f{50%{opacity:.25}}@keyframes b{50%{transform:translateY(-9px)}}</style><g clip-path="url(#c)"><path fill="url(#s)" d="M0 0h${W}v${H}H0z"/><g fill="#fff">${stars}</g><circle cx="1076" cy="66" r="30" fill="${c.orb}"/>${dark ? '<g fill="#c9cdf0"><circle cx="1066" cy="58" r="6"/><circle cx="1084" cy="76" r="8"/></g>' : ""}<path fill="${c.far}" d="${hills}"/><path fill="${c.house}" stroke="${c.edge}" stroke-width=".8" d="${houses}"/>${windows.map(([steady, some], p) => `<path fill="${c.windows[p]}" d="${steady}"/><path class="f f${p % 3}" fill="${c.windows[p]}" d="${some}"/>`).join("")}<path fill="${c.ground}" d="M0 ${GROUND}h${W}v${H - GROUND}H0z"/><g class="b"><g transform="translate(150 34) scale(.2) translate(-120 -90)"><path d="M136 250C136 160 190 104 256 104S376 160 376 250L376 410Q356 440 336 410Q316 380 296 410Q276 440 256 410Q236 380 216 410Q196 440 176 410Q156 380 136 410Z" fill="url(#g)"/><path fill="none" stroke="#0b1120" stroke-width="13" stroke-linecap="round" d="M212 228V276M191 240L233 264M191 264L233 240M300 228V276M279 240L321 264M279 264L321 240"/></g></g></g></svg>\n`);
  }
}

// The newest of each project, so one that ships daily does not fill the list.
const seen = {};
const log = shipped
  .filter((r) => r.repo !== "ava1") // a library: its notes are for who builds with it
  .filter((r) => (seen[r.repo] = (seen[r.repo] ?? 0) + 1) <= 1)
  .slice(0, 4)
  .map(({ repo, tag, at, url, notes }) => ({ repo, tag, at, url, note: gist(notes) }));

/** What a release was about, in its own words: the first bold line of its notes ("- **Play no
 *  longer stutters.** When ..."), or else its first list item, without the Markdown. An item too
 *  long for one line gives way to the sentence the notes open with, if they have one. */
function gist(notes) {
  const text = notes.replace(/\r/g, "").replace(/<!--[\s\S]*?-->/g, "");
  const short = (s) => s.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/[`*_]/g, "").replace(/\s+/g, " ").trim().replace(/[.:,]$/, "");
  const found = text.match(/^\s*[-*] \*\*(.+?)\*\*/m)?.[1] ?? text.match(/^\s*[-*] (.+(?:\n {2,}\S.*)*)/m)?.[1]?.replace(/\n\s+/g, " ").split(/(?<=[.!?]) /)[0];
  if (!found) return null;
  const plain = short(found);
  const opening = short(text.trim().split(/(?<=[.!?])\s/)[0]);
  if (plain.length > 140 && /^[A-Z]/.test(opening) && opening.length <= 140) return opening;
  return plain.length > 140 ? `${plain.slice(0, 139).trimEnd()}…` : plain;
}

// Releases a day for the last 53 weeks (UTC days; only the days something shipped).
const calendar = {};
const since = new Date(now - 371 * DAY).toISOString().slice(0, 10);
for (const r of shipped) {
  const day = r.at.slice(0, 10);
  if (day >= since) calendar[day] = (calendar[day] ?? 0) + 1;
}

const sum = (key) => Object.values(repos).reduce((n, r) => n + r[key], 0);
const totals = { stars: sum("stars"), downloads: sum("downloads"), releases: sum("releases") };

// ── Elsewhere: the Discord server and crates.io ────────────────────────────

const community = {
  discord: await soft(before.community?.discord, async () => (await get(`https://discord.com/api/v10/invites/${DISCORD_INVITE}?with_counts=true`)).approximate_member_count),
  crates: await soft(before.community?.crates, async () => (await get("https://crates.io/api/v1/crates/ava1")).crate.downloads),
};

// Do the sites answer? Asked once a day, so it says "when last checked", not "now".
const SITES = ["phantomptr.com", "ps5upload.phantomptr.com", "ps4upload.phantomptr.com", "ps3upload.phantomptr.com", "ns2bench.phantomptr.com", "ns2upload.phantomptr.com", "ps5term.phantomptr.com"];
const status = { checked: now.toISOString(), sites: {} };
for (const host of SITES) {
  try {
    const res = await fetch(`https://${host}/`, { headers: { "User-Agent": "site-stats" }, signal: AbortSignal.timeout(15000) });
    status.sites[host] = res.ok;
  } catch {
    status.sites[host] = false;
  }
}

// ── The trend: downloads a day, from one row of history a day ──────────────

// One row a day: [when the count was taken, downloads, stars]. A second run on the same day
// replaces the first. The rows start on 2026-12-22: before that day the count took the update
// checks for downloads, so the older rows could not be compared and were dropped.
const history = readJson("data/history.json", []).filter((row) => row[0].slice(0, 10) !== today);
history.push([`${now.toISOString().slice(0, 19)}Z`, totals.downloads, totals.stars]);
history.sort((a, b) => a[0].localeCompare(b[0]));
write("data/history.json", `[\n${history.map((row) => JSON.stringify(row)).join(",\n")}\n]\n`);

// The counts are not taken exactly a day apart (a run by hand, a late runner), so a day's figure
// is the rate between two counts, on the day most of that time fell in. A day with no count
// gets the rate of the counts around it.
const perDay = new Map();
for (let i = 1; i < history.length; i++) {
  const [t0, n0] = [Date.parse(history[i - 1][0]), history[i - 1][1]];
  const [t1, n1] = [Date.parse(history[i][0]), history[i][1]];
  const rate = Math.max(0, Math.round(((n1 - n0) / (t1 - t0)) * DAY));
  for (let at = t0; at < t1; at += DAY) perDay.set(new Date(Math.min(at + DAY / 2, (at + t1) / 2)).toISOString().slice(0, 10), rate);
}
const trend = [...perDay].sort((a, b) => a[0].localeCompare(b[0]));

// When each release of the last 30 days shipped (seconds): the page counts the ones a returning
// visitor has not seen, and the log above only holds the newest few.
const recent = shipped.filter((r) => now - Date.parse(r.at) < 30 * DAY).map((r) => Math.floor(Date.parse(r.at) / 1000));

const stats = { generated: now.toISOString(), totals, repos, community, platforms, checks, status, log, recent, trend: trend.slice(-30), calendar };
write("data/stats.json", `${JSON.stringify(stats, null, 2)}\n`);

// ── The same numbers, for other readers ────────────────────────────────────

const en = readJson("i18n/en.json", {});
const plain = (key) => (en[key] ?? "").replace(/<[^>]+>/g, "");
const num = (n) => new Intl.NumberFormat("en").format(n);
const short = (n) => new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1, roundingMode: "floor" }).format(n);
const headline = `${num(totals.downloads)} downloads · ${num(totals.stars)} stars · ${num(totals.releases)} releases`;

// hi: for curl. GitHub Pages serves a file with no extension as bytes, which is what curl prints.
{
  const esc = (code) => `\x1b[${code}m`;
  const rgb = (r, g, b) => esc(`38;2;${r};${g};${b}`);
  const [bold, dim, off, teal] = [esc(1), esc(2), esc(0), rgb(94, 234, 212)];
  const stops = [[94, 176, 255], [138, 125, 255], [255, 107, 104]]; // the ghost's gradient
  const mix = (p) => {
    const [a, b] = p < 0.5 ? [stops[0], stops[1]] : [stops[1], stops[2]];
    const q = p < 0.5 ? p * 2 : p * 2 - 1;
    return rgb(...a.map((v, i) => Math.round(v + (b[i] - v) * q)));
  };
  const ghost = ["   .-''''-.   ", "  /  x  x  \\  ", "  |         |  ", "  |    ▽    |  ", "  |         |  ", "  |/\\/\\/\\/\\/|  "].map((l) => l.padEnd(16));
  const side = [`${bold}phantomptr${off}`, `${dim}Works until it doesn't.${off}`, "", headline, `${dim}as of ${today}${off}`, ""];
  const lines = ["", ...ghost.map((g, i) => `${mix(i / (ghost.length - 1))}${g}${off}${side[i]}`), ""];
  for (const [id, p] of Object.entries(PROJECTS)) {
    lines.push(`  ${teal}${p.name.padEnd(10)}${off} ${(repos[id].latest ?? "").padEnd(11)} ${p.url.replace(/\/$/, "")}`);
  }
  lines.push("", `  ${bold}Shipped lately${off}`);
  for (const r of log) lines.push(`  ${dim}${r.at.slice(0, 10)}${off}  ${PROJECTS[r.repo].name} ${r.tag}`);
  lines.push(
    "",
    `  ${bold}Hiring, or need something built?${off}`,
    `  ${SITE}/#connect · https://x.com/phantomptr`,
    `  https://discord.gg/${DISCORD_INVITE}${community.discord ? ` ${dim}(${num(community.discord)} in UndefinedLab)${off}` : ""}`,
    "",
    `  ${dim}The rest, with a ghost to catch: ${SITE}${off}`,
    `  ${dim}Its terminal (press /) knows a word from here:${off} knock 0x5eb0ff`,
    "",
  );
  write("hi", `${lines.join("\n")}\n`);
}

// llms.txt: what an AI agent should know about this site, in Markdown.
write(
  "llms.txt",
  `# PhantomPtr

> PhantomPtr is a full stack software engineer who ships free, open-source tools for game consoles (PS5, PS4, Nintendo Switch 2) and builds them with AI in fast cycles. Tagline: works until it doesn't.

As of ${today}: ${headline}.

## Projects

${Object.entries(PROJECTS)
  .map(([id, p]) => `- [${p.name}](${p.url}): ${plain(p.text)} Latest release: ${repos[id].latest ?? "none yet"}. Source: https://github.com/${OWNER}/${id}`)
  .join("\n")}

## Not released yet (source only, no downloads)

- [PS3Upload](https://ps3upload.phantomptr.com/): ${plain("ps3upload.text")} Source: https://github.com/${OWNER}/ps3upload

## Shipped lately

${log.map((r) => `- ${r.at.slice(0, 10)}: [${PROJECTS[r.repo].name} ${r.tag}](${r.url})`).join("\n")}

## Work with me

${plain("connect.lead")} Full-time roles, founding or early engineer at a startup, contract and consulting, and advising on AI-assisted development.

- Email: the "Email me" button at ${SITE}/#connect (the address is not written out here, to keep it from scrapers)
- X: https://x.com/phantomptr
- GitHub: https://github.com/${OWNER}
- Discord (UndefinedLab, help and releases for every project): https://discord.gg/${DISCORD_INVITE}

## More

- [Play](${SITE}/play): six small games and a trophy cabinet
- [Tools](${SITE}/tools): how long a transfer takes, whether a downloaded file is the real one (SHA-256 against the GitHub releases), whether the sites are up
- [Blog](${SITE}/blog/): longer posts about the projects: what broke, how it was fixed, with measurements and sources

## Machine-readable

- [Numbers](${SITE}/data/stats.json): stars, downloads, releases, the release calendar and the download trend, rewritten daily
- [Every release and note, one Atom feed](${SITE}/feed.xml)
- [The site as a terminal card](${SITE}/hi): \`curl -L phantomptr.com/hi\`
`,
);

// feed.xml: the 30 newest releases of all the projects, and the 10 newest blog posts.
{
  const x = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  // XML 1.0 has no place for most control characters, and release notes are pasted text.
  const text = (s) => x(s.replace(/[^\t\n\r\x20-\uD7FF\uE000-\uFFFD]/g, ""));
  const releases = shipped.slice(0, 30).map((r) => {
    // Release notes open with a table of downloads; the feed wants the words after it.
    const notes = r.notes
      .replace(/\r/g, "")
      .split("\n")
      .filter((line) => !line.startsWith("|"))
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
    // The headline of the release, as the homepage shows it; without one, its notes with the
    // comments and headings taken out (they are markup for GitHub, not words for a reader).
    const said = notes.replace(/<!--[\s\S]*?-->/g, "").replace(/^#+ .*$/gm, "").replace(/\n{2,}/g, "\n").trim();
    const xml = `  <entry>
    <id>${x(r.url)}</id>
    <title>${x(`${PROJECTS[r.repo].name} ${r.tag}`)}</title>
    <link href="${x(r.url)}" />
    <updated>${r.at}</updated>
    <category term="${r.repo}" />
    <summary>${text(gist(r.notes) ?? (said.length > 300 ? `${said.slice(0, 300)}…` : said || `${PROJECTS[r.repo].name} ${r.tag}`))}</summary>
  </entry>`;
    return { at: r.at, xml };
  });
  // The posts: each <article> of blog/index.html, with its first paragraph as the summary. The words
  // are HTML already, so only the tags are taken out and the rest is escaped once.
  const words = (html) => html.replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
  const written = (page, to) => [...read(page).matchAll(/<article class="card note" id="([^"]+)">([\s\S]*?)<\/article>/g)].slice(0, 10).map(([, id, html]) => {
    const at = `${html.match(/<time datetime="([\d-]+)"/)[1]}T00:00:00Z`;
    const url = `${SITE}${to}${id}`;
    const xml = `  <entry>
    <id>${url}</id>
    <title>${text(words(html.match(/<h3>([\s\S]*?)<\/h3>/)[1]))}</title>
    <link href="${url}" />
    <updated>${at}</updated>
    <category term="note" />
    <summary>${text(words(html.match(/<p>([\s\S]*?)<\/p>/)[1]))}</summary>
  </entry>`;
    return { at, xml };
  });
  const notes = [...written("blog/index.html", "/blog/")];
  const entries = [...releases, ...notes].sort((a, b) => b.at.localeCompare(a.at));
  write(
    "feed.xml",
    `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <id>${SITE}/feed.xml</id>
  <title>PhantomPtr: releases and posts</title>
  <subtitle>Releases of ${Object.values(PROJECTS).map((p) => p.name).join(", ")}, and short posts</subtitle>
  <link href="${SITE}/" />
  <link rel="self" href="${SITE}/feed.xml" />
  <updated>${entries[0]?.at ?? now.toISOString()}</updated>
  <author><name>PhantomPtr</name><uri>${SITE}/</uri></author>
${entries.map((e) => e.xml).join("\n")}
</feed>
`,
  );
}

// index.html: the figures a reader without JavaScript sees (app.js puts the live ones over them).
{
  const page = read("index.html");
  let next = page;
  for (const key of ["downloads", "stars", "releases"]) {
    const figure = new RegExp(`(<dd id="stat-${key}">)[^<]*(</dd>)`);
    if (!figure.test(next)) throw new Error(`index.html: no figure for ${key}`);
    next = next.replace(figure, `$1${short(totals[key])}$2`);
  }
  if (next !== page) write("index.html", next);
}

// README.md (the GitHub profile): the numbers and the newest releases, between two markers.
{
  const readme = read("README.md");
  const block = `<!-- stats:start -->\n**${short(totals.downloads)} downloads · ${short(totals.stars)} stars · ${num(totals.releases)} releases.** Shipped lately: ${log
    .slice(0, 4)
    .map((r) => `[${PROJECTS[r.repo].name} ${r.tag}](${r.url})`)
    .join(" · ")}\n<!-- stats:end -->`;
  const next = readme.replace(/<!-- stats:start -->[\s\S]*?<!-- stats:end -->/, block);
  if (next !== readme) write("README.md", next);
}

console.log(`stars ${totals.stars}, downloads ${totals.downloads}, releases ${totals.releases}, ${Object.keys(calendar).length} days with a release, ${history.length} days of history`);

// ── The people who gave something: PS5Upload keeps the one list for all projects. ──
// A name with an obscene word in it is counted as anonymous. The order is by name, never by gift.
// Without an answer the last list stays.
try {
  const res = await fetch("https://raw.githubusercontent.com/phantomptr/ps5upload/main/client/src/data/supporters.json", { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(String(res.status));
  const { names, anonymous } = await res.json();
  if (!Array.isArray(names) || !names.length || !names.every((n) => typeof n === "string") || !Number.isInteger(anonymous)) throw new Error("not the list");
  const judge = rules(await lists());
  const shown = names.filter((n) => !judge(n)).sort(new Intl.Collator("en", { sensitivity: "base", numeric: true }).compare);
  const hidden = names.length - shown.length;
  write("data/supporters.json", `${JSON.stringify({ names: shown, anonymous: anonymous + hidden }, null, 2)}\n`);
  console.log(`${shown.length} supporters, ${hidden} counted as anonymous`);
} catch (e) {
  console.log(`supporters: ${e.message}, the last list stays`);
}
