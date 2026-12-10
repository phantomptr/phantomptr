// Live star counts, latest versions and recent activity, read from GitHub when the page loads.
// If GitHub can't be reached the stars stay hidden and the static text in the HTML stays.
// The words come in the visitor's language: English is in the HTML, the others in
// i18n/<code>.json (scripts/site-i18n.mjs checks them). The same mechanism and the same
// languages as ps5upload.phantomptr.com; index.html's <head> picks the language before paint.
"use strict";

const root = document.documentElement;
const $ = (id) => document.getElementById(id);

// ── Language ───────────────────────────────────────────────────────────────

/** The languages, in the same order as the PS5Upload app and site. */
const LANGS = [
  ["en", "English"],
  ["zh-CN", "简体中文"],
  ["zh-TW", "繁體中文"],
  ["hi", "हिन्दी"],
  ["es", "Español"],
  ["ar", "العربية"],
  ["bn", "বাংলা"],
  ["pl", "Polski"],
  ["pt-BR", "Português (Brasil)"],
  ["ru", "Русский"],
  ["ja", "日本語"],
  ["de", "Deutsch"],
  ["fr", "Français"],
  ["ko", "한국어"],
  ["tr", "Türkçe"],
  ["vi", "Tiếng Việt"],
  ["id", "Bahasa Indonesia"],
  ["it", "Italiano"],
  ["th", "ไทย"],
  ["hu", "Magyar"],
  ["fa", "فارسی"],
];
const lang = LANGS.some(([c]) => c === root.lang) ? root.lang : "en";
let words = {};

/** A string in the visitor's language, `en` when it has no translation; {name} takes vars.name. */
function t(key, en, vars = {}) {
  let s = words[key] ?? en;
  for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, v);
  return s;
}

async function loadWords() {
  if (lang === "en") return;
  try {
    const res = await fetch(`/i18n/${lang}.json`);
    if (res.ok) words = await res.json();
  } catch {
    /* stays English */
  }
}

/** Puts the translations into the page: data-i18n is an element's content (which may hold
 *  <strong>, <code>, <a> and <span>), data-i18n-attr is "attribute:key" pairs split by ";". */
function translatePage() {
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const s = words[el.dataset.i18n];
    if (s !== undefined) el.innerHTML = s;
  });
  document.querySelectorAll("[data-i18n-attr]").forEach((el) => {
    for (const pair of el.dataset.i18nAttr.split(";")) {
      const [attr, key] = pair.split(":");
      if (words[key] !== undefined) el.setAttribute(attr, words[key]);
    }
  });
}

const select = $("lang");
if (select) {
  select.innerHTML = LANGS.map(([c, label]) => `<option value="${c}" lang="${c}">${label}</option>`).join("");
  select.value = lang;
  select.addEventListener("change", () => {
    try {
      localStorage.setItem("phantomptr.site.lang", select.value);
    } catch {
      /* private mode: the URL carries it */
    }
    const url = new URL(location.href);
    url.searchParams.set("lang", select.value);
    location.href = url.href;
  });
}

// ── The page ───────────────────────────────────────────────────────────────

/** Resolves once the page has its words; everything below that shows text waits for it. */
const ready = loadWords().then(() => {
  translatePage();
  root.classList.remove("i18n-wait");
});

if ($("year")) $("year").textContent = String(new Date().getFullYear());

// Where PS5Upload's own site lives.

const PS5UPLOAD_SITE = "https://ps5upload.phantomptr.com/";
document.querySelectorAll('[data-site="ps5upload"]').forEach((a) => (a.href = PS5UPLOAD_SITE));

const api = (path) =>
  fetch(`https://api.github.com/${path}`, { headers: { Accept: "application/vnd.github+json" } }).then((r) =>
    r.ok ? r.json() : Promise.reject(new Error(String(r.status))),
  );
/** 1066285 → "1.1M", in the visitor's language. */
const compact = (n) => new Intl.NumberFormat(lang, { notation: "compact", maximumFractionDigits: 1, roundingMode: "floor" }).format(n); // floor: 1.99M is not 2M yet
const stars = (n) => `★ ${compact(n)}`;
const REPOS = { ps5upload: "PS5Upload", ps4upload: "PS4Upload", ns2bench: "NS2Bench", ps5term: "PS5Term", ava1: "AVA1" };
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

/** "Next stop: 2M downloads": how far along the way to the next round number. */
function showMilestone(n) {
  const el = $("milestone");
  if (!el || !n) return;
  const step = n < 1e6 ? 1e5 : 5e5;
  const goal = (Math.floor(n / step) + 1) * step;
  $("milestone-bar").value = n / goal;
  $("milestone-text").textContent = t("milestone", "Next stop: {goal} downloads. {left} to go.", {
    goal: compact(goal),
    left: new Intl.NumberFormat(lang).format(goal - n),
  });
  el.hidden = false;
}

/** Counts a figure up to its value once, the first time it is on screen. */
function countUp(el, value) {
  if (reduceMotion || !("IntersectionObserver" in window)) return void (el.textContent = compact(value));
  const io = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    io.disconnect();
    const start = performance.now();
    const step = (now) => {
      const p = Math.min(1, (now - start) / 900);
      el.textContent = compact(Math.round(value * (1 - (1 - p) ** 3)));
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  io.observe(el);
}

// Stars, downloads, versions and the latest releases come from data/stats.json, which
// scripts/stats.mjs rewrites every day (.github/workflows/stats.yml): one same-origin file
// instead of six GitHub API calls a visit. If the file is missing or more than a week old,
// the stars and versions are asked from GitHub as before.
const statsFile = fetch("/data/stats.json")
  .then((r) => (r.ok ? r.json() : null))
  .catch(() => null);

function showRepo(repo, { stars: n, latest, downloads }) {
  const s = $(`stars-${repo}`);
  if (s && n >= 10) s.textContent = stars(n); // a handful of stars says nothing yet
  const v = $(`${repo}-version`);
  if (v && latest) v.textContent = t("projects.latest", "Latest {tag}", { tag: latest });
  const d = $(`downloads-${repo}`);
  if (d && downloads >= 1000) d.textContent = `↓ ${compact(downloads)}`;
}

ready.then(async () => {
  if (!$("projects-title")) return;
  const stats = await statsFile;
  const fresh = stats && Date.now() - Date.parse(stats.generated) < 7 * 86400e3;
  if (stats) {
    for (const [repo, r] of Object.entries(stats.repos)) showRepo(repo, r);
    for (const key of ["downloads", "stars", "releases"]) {
      const el = $(`stat-${key}`);
      if (el && stats.totals[key]) countUp(el, stats.totals[key]);
    }
    showMilestone(stats.totals.downloads);
    const list = $("log-list");
    if (list && stats.log.length) {
      for (const r of stats.log) {
        const li = document.createElement("li");
        const a = document.createElement("a");
        a.href = r.url;
        a.textContent = `${REPOS[r.repo] ?? r.repo} ${r.tag}`;
        const time = document.createElement("time");
        time.dateTime = r.at;
        time.textContent = ago(new Date(r.at));
        li.append(a, time);
        list.append(li);
      }
      $("log").hidden = false;
    }
  }
  if (fresh) return;
  for (const repo of Object.keys(REPOS)) {
    api(`repos/phantomptr/${repo}`)
      .then((r) => showRepo(repo, { stars: r.stargazers_count }))
      .catch(() => {});
    api(`repos/phantomptr/${repo}/releases?per_page=1`)
      .then(([latest]) => latest && showRepo(repo, { latest: latest.tag_name }))
      .catch(() => {});
  }
});

// "cargo add ava1": one click copies it.
document.querySelectorAll("[data-copy]").forEach((btn) => {
  btn.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(btn.dataset.copy);
    } catch {
      return; // no clipboard here: the text is on the page to select
    }
    const state = btn.querySelector(".snippet-state");
    state.textContent = t("copied", "Copied");
    setTimeout(() => (state.textContent = t("copy", "Copy")), 1600);
  });
});

// The email address is assembled here so it isn't sitting in the HTML for scrapers.
// (After the words are in, so the subject line is in the visitor's language too.)
ready.then(() => {
  const el = $("email");
  if (el) {
    const address = `${el.dataset.u}@${el.dataset.d}`;
    el.href = `mailto:${address}?subject=${encodeURIComponent(t("connect.subject", "Working together"))}`;
    el.title = address;
  }
});

// "Last push: 3 hours ago, to ava1" under the projects, the time in the visitor's language.
const ago = (date) => {
  const s = Math.max(1, (Date.now() - date.getTime()) / 1000);
  const units = [["year", 31536000], ["month", 2592000], ["day", 86400], ["hour", 3600], ["minute", 60]];
  const rtf = new Intl.RelativeTimeFormat(lang, { numeric: "always" });
  for (const [name, secs] of units) {
    const n = Math.floor(s / secs);
    if (n >= 1) return rtf.format(-n, name);
  }
  return rtf.format(-1, "minute");
};
/** The newest public push, asked from GitHub at most once every ten minutes per tab. */
async function lastPush() {
  const KEY = "phantomptr.site.push";
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY));
    if (saved && Date.now() - saved.at < 600e3) return saved.push;
  } catch {
    /* no storage: ask */
  }
  const events = await api("users/phantomptr/events/public?per_page=30");
  const e = events.find((x) => x.type === "PushEvent" && x.public);
  const push = e ? { repo: e.repo.name, when: e.created_at } : null;
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ at: Date.now(), push }));
  } catch {
    /* fine */
  }
  return push;
}
ready.then(() => {
  const el = $("activity");
  if (!el) return;
  lastPush()
    .then((push) => {
      if (!push) return;
      const a = document.createElement("a");
      a.href = `https://github.com/${push.repo}`;
      a.textContent = push.repo.replace(/^phantomptr\//, "");
      // "Last push: {when}, to {repo}." with the repo as a link.
      const [before, after] = t("activity.push", "Last push: {when}, to {repo}.", { when: ago(new Date(push.when)) }).split("{repo}");
      el.replaceChildren(before, a, after ?? "");
      el.hidden = false;
    })
    .catch(() => {});
});

// The terminal: a button in the corner, or "/" anywhere. Its code (shell.js) loads on first use.
{
  const open = async () => {
    try {
      (await import("/shell.js")).openShell({ lang, langs: LANGS.map(([c]) => c), stats: await statsFile });
    } catch {
      /* offline: no terminal */
    }
  };
  ready.then(() => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = $("dock") ? "dock-shell" : "shell-fab";
    btn.textContent = ">_";
    btn.title = t("shell.open", "Open the terminal");
    btn.setAttribute("aria-label", btn.title);
    btn.addEventListener("click", open);
    ($("dock") ?? document.body).append(btn); // the 404 page has no dock
  });
  addEventListener("keydown", (e) => {
    if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target.closest?.("input, select, textarea, dialog, [contenteditable]")) return;
    e.preventDefault();
    open();
  });
}

// 404: the address that was asked for, in the crash line.
if ($("crash-path")) {
  let path = location.pathname;
  try {
    path = decodeURIComponent(path);
  } catch {
    /* a malformed address: shown as it came */
  }
  $("crash-path").textContent = path.slice(0, 60);
}

// The dock: marks the project that is on screen.
if ($("dock") && "IntersectionObserver" in window) {
  const links = [...$("dock").querySelectorAll("a")];
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        const a = links.find((l) => l.hash === `#${e.target.id}`);
        if (e.isIntersecting) a.setAttribute("aria-current", "true");
        else a.removeAttribute("aria-current");
      }
    },
    { rootMargin: "-45% 0px -54% 0px" },
  );
  links.forEach((a) => io.observe($(a.hash.slice(1))));
}

/** A shower of pointers (and one coffee in eight). */
function confetti() {
  if (reduceMotion) return;
  const box = document.createElement("div");
  box.className = "confetti";
  box.setAttribute("aria-hidden", "true");
  for (let i = 0; i < 40; i++) {
    const bit = document.createElement("span");
    bit.textContent = i % 8 === 0 ? "☕" : ["*", "&", "->", "**", "0x"][i % 5];
    bit.style.cssText = `left:${Math.random() * 100}%;--d:${Math.random() * 0.8}s;--x:${Math.random() * 160 - 80}px;--r:${Math.random() * 900 - 450}deg;--c:${["#5eb0ff", "#8a7dff", "#ff6b68", "#5eead4"][i % 4]}`;
    box.append(bit);
  }
  document.body.append(box);
  setTimeout(() => box.remove(), 4200);
}

// The phantom pointer: the ghost from the branding, watching the mouse from beside the avatar.
// Catch it and it hides behind one of the cards below; catch it five times to win.
{
  const intro = document.querySelector(".intro");
  if (intro && $("dock")) {
    const TOTAL = 5;
    const QUIPS = ["*ptr", "0xDEADBEEF", "SIGSEGV", "use-after-free", "free(ghost)"];
    let caught = 0;
    let spots = [];
    let last = null;
    const ghost = document.createElement("button");
    ghost.type = "button";
    ghost.className = "ghost";
    ghost.innerHTML = `<svg viewBox="120 90 272 360" aria-hidden="true"><defs><linearGradient id="ghost-g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#5eb0ff"/><stop offset=".55" stop-color="#8a7dff"/><stop offset="1" stop-color="#ff6b68"/></linearGradient></defs><path d="M136 250C136 160 190 104 256 104s120 56 120 146v160q-20 30-40 0t-40 0-40 0-40 0-40 0-40 0Z" fill="url(#ghost-g)"/><g class="ghost-eyes" fill="none" stroke="#0b1120" stroke-width="15" stroke-linecap="round"><path d="M212 228v48m-21-36 42 24m-42 0 42-24M300 228v48m-21-36 42 24m-42 0 42-24"/></g></svg>`;
    const eyes = ghost.querySelector(".ghost-eyes");
    const say = document.createElement("div");
    say.className = "toast";
    say.setAttribute("role", "status");
    let sayTimer;
    const speak = (text) => {
      say.textContent = text;
      say.classList.add("on");
      clearTimeout(sayTimer);
      sayTimer = setTimeout(() => say.classList.remove("on"), 4500);
    };
    const home = () => {
      ghost.classList.remove("hiding");
      intro.append(ghost);
    };
    const hide = () => {
      if (!spots.length) {
        spots = [...document.querySelectorAll("article.card, #connect")].filter((c) => c !== last);
        for (let i = spots.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [spots[i], spots[j]] = [spots[j], spots[i]];
        }
      }
      last = spots.pop();
      ghost.classList.add("hiding");
      last.prepend(ghost);
    };
    ghost.addEventListener("click", (e) => {
      const quip = QUIPS[caught % QUIPS.length];
      caught++;
      if (caught >= TOTAL) {
        caught = 0;
        spots = [];
        home();
        confetti();
        speak(t("ghost.win", "You caught the phantom pointer. It was never null, just shy."));
      } else {
        hide();
        speak(`${quip} · ${t("ghost.found", "Caught {n} of {total}. It ran off to hide behind a card.", { n: caught, total: TOTAL })}`);
      }
      if (e.detail === 0) ghost.focus(); // by keyboard: the focus follows it
    });
    let queued = false;
    addEventListener("pointermove", (e) => {
      if (queued || reduceMotion) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        const r = ghost.getBoundingClientRect();
        const dx = e.clientX - (r.left + r.width / 2);
        const dy = e.clientY - (r.top + r.height / 3);
        const far = Math.hypot(dx, dy) || 1;
        eyes.style.transform = `translate(${(dx / far) * 22}px, ${(dy / far) * 22}px)`;
      });
    }, { passive: true });
    ready.then(() => {
      ghost.title = t("ghost.label", "Catch the ghost");
      ghost.setAttribute("aria-label", ghost.title);
      home();
      document.body.append(say);
    });
  }
}

// For whoever opens the console.
console.log("%c*phantomptr%c  Segmentation fault (core dumped). Just kidding. Press / for the terminal.", "color:#8a7dff;font-weight:bold", "");

// Konami code. You know the one.
{
  const code = ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "b", "a"];
  let pos = 0;
  const party = () => {
    document.body.classList.remove("party");
    void document.body.offsetWidth; // restart the animation
    document.body.classList.add("party");
    confetti();
    const el = $("tagline");
    if (el) {
      el.dataset.locked = "1"; // stops the typing loop below
      el.textContent = t("konami", "Cheat code accepted. Infinite tokens unlocked. (Not really.)");
    }
  };
  addEventListener("keydown", (e) => {
    pos = e.key === code[pos] ? pos + 1 : e.key === code[0] ? 1 : 0;
    if (pos !== code.length) return;
    pos = 0;
    party();
  });
  addEventListener("phantomptr:party", party); // the terminal's "konami"
}

// Taglines that type themselves out, one at a time: once around, then it rests on the first.
const taglines = () => [
  t("tagline.0", "Works until it doesn't."),
  t("tagline.1", "Full stack. Full send."),
  t("tagline.2", "Prompt, build, break, fix, ship, repeat."),
  t("tagline.3", "It works on my machine. And my agent's."),
  t("tagline.4", "Turning caffeine into commits since forever."),
  t("tagline.5", "Vibe coding: 10% typing, 90% 'hmm, interesting'."),
];
const taglineEl = $("tagline");
if (taglineEl && !reduceMotion) {
  let i = 0;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  (async () => {
    await ready;
    await sleep(2800);
    const TAGLINES = taglines();
    const locked = () => taglineEl.dataset.locked === "1";
    for (let n = 0; n < TAGLINES.length && !locked(); n++) {
      const next = TAGLINES[(i = (i + 1) % TAGLINES.length)];
      while (taglineEl.textContent.length && !locked()) {
        taglineEl.textContent = taglineEl.textContent.slice(0, -1);
        await sleep(28);
      }
      for (const ch of next) {
        if (locked()) break;
        taglineEl.textContent += ch;
        await sleep(ch === " " ? 90 : 48);
      }
      await sleep(3600);
    }
    taglineEl.nextElementSibling.classList.add("done"); // the cursor stops blinking
  })();
}
