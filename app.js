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
  select.addEventListener("change", () => setLang(select.value));
}
function setLang(code) {
  try {
    localStorage.setItem("phantomptr.site.lang", code);
  } catch {
    /* private mode: the URL carries it */
  }
  const url = new URL(location.href);
  url.searchParams.set("lang", code);
  location.href = url.href;
}

// ── The page ───────────────────────────────────────────────────────────────

/** Resolves once the page has its words; everything below that shows text waits for it. */
const ready = loadWords().then(() => {
  translatePage();
  root.classList.remove("i18n-wait");
});

if ($("year")) $("year").textContent = String(new Date().getFullYear());

/** "winter" in the last weeks of the year, "halloween" around the end of October, "" the rest
 *  of it. ?season=halloween shows one out of season. */
const season = (() => {
  const asked = new URLSearchParams(location.search).get("season");
  if (asked !== null) return asked;
  const now = new Date();
  const [month, day] = [now.getMonth() + 1, now.getDate()];
  if ((month === 12 && day >= 15) || (month === 1 && day === 1)) return "winter";
  if ((month === 10 && day >= 25) || (month === 11 && day === 1)) return "halloween";
  return "";
})();

// Sound: silent until the terminal's "sound on", and kept that way in this browser. A few
// square-wave notes, made here: nothing is downloaded.
const sound = (() => {
  const KEY = "phantomptr.site.sound";
  const TUNES = { catch: [660, 880], trophy: [523, 659, 784, 1047], party: [392, 523, 659, 784, 1047, 1319], plug: [220, 165], done: [523, 784] };
  let on = false;
  let audio;
  try {
    on = localStorage.getItem(KEY) === "on";
  } catch {
    /* no storage: off */
  }
  const play = (tune) => {
    if (!on) return;
    try {
      audio ??= new AudioContext();
      TUNES[tune].forEach((hz, i) => {
        const at = audio.currentTime + i * 0.09;
        const osc = audio.createOscillator();
        const gain = audio.createGain();
        osc.type = "square";
        osc.frequency.value = hz;
        gain.gain.setValueAtTime(0.05, at);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.12);
        osc.connect(gain).connect(audio.destination);
        osc.start(at);
        osc.stop(at + 0.13);
      });
    } catch {
      /* no audio here */
    }
  };
  /** One short tone, for the arcade. */
  const beep = (hz) => {
    TUNES.beep = [hz];
    play("beep");
  };
  return {
    play,
    beep,
    get: () => on,
    set(value) {
      on = value;
      try {
        localStorage.setItem(KEY, on ? "on" : "off");
      } catch {
        /* this page only */
      }
      play("done");
    },
  };
})();

// One line at the bottom of the page for what just happened (a caught ghost, a trophy). They
// take turns; `now` puts a line in front of the ones still waiting. Nothing is said only here:
// the trophies are counted in the footer and listed by the terminal.
const say = (() => {
  const el = document.createElement("div");
  el.className = "toast";
  el.setAttribute("role", "status");
  ready.then(() => document.body.append(el));
  const queue = [];
  let timer;
  const show = () => {
    clearTimeout(timer);
    if (!queue.length) return void el.classList.remove("on");
    el.textContent = queue[0];
    el.classList.add("on");
    timer = setTimeout(() => {
      queue.shift();
      show();
    }, queue.length > 1 ? 2600 : 4500);
  };
  return (text, now = false) => {
    if (now) queue.length = 0;
    queue.push(text);
    if (queue.length === 1) show();
  };
})();

// Trophies: one for each thing there is to find here. Their names are tokens, like the ghost's
// quips, the same in every language; what each one is for is told by the terminal's "trophies".
// They are kept in this browser and nowhere else.
const TROPHIES = {
  shell: ">_",
  eof: "EOF",
  ghost: "*ptr",
  hunter: "free(ghost)",
  konami: "↑↑↓↓←→←→BA",
  polyglot: "i18n",
  copy: "cargo add",
  resume: "resume",
  nf: "0x194",
  segv: "SIGSEGV",
  sudo: "sudo",
  quest: "return 0",
  curl: "curl",
  source: "view-source:",
  daily: "-Wall",
  pad: "P1", // needs a controller, so the last one ("all") does not wait for it
  stack: "push()",
  flight: "fly()",
  memory: "memcmp()",
  real: "sha256",
  streak: "-Werror", // seven days of the daily bug: it takes a week, so "all" does not wait for it either
};
const BONUS = new Set(["pad", "streak"]);
const trophies = (() => {
  const KEY = "phantomptr.site.trophies";
  const got = new Set();
  try {
    for (const id of JSON.parse(localStorage.getItem(KEY)) ?? []) if (id in TROPHIES || id === "all") got.add(id);
  } catch {
    /* no storage, or not a list: none yet */
  }
  const total = Object.keys(TROPHIES).length;
  const count = () => [...got].filter((id) => id !== "all").length;
  const show = () => {
    const btn = $("trophies");
    if (!btn) return;
    const num = new Intl.NumberFormat(lang);
    $("trophies-n").textContent = `${num.format(count())}/${num.format(total)}`;
    // The button is named by the count it shows; the title says what the count is of.
    btn.title = t("trophy.count", "{n} of {total} trophies", { n: num.format(count()), total: num.format(total) });
    btn.hidden = false;
  };
  const tell = (id) => {
    // In the terminal the terminal says it, in its own words; a line under it would not be seen.
    if (document.querySelector("dialog.shell[open]")) dispatchEvent(new CustomEvent("phantomptr:trophy", { detail: id }));
    else say(id === "all" ? t("trophy.all", "Every trophy found. Nothing left to break.") : t("trophy.earned", "Trophy earned: {name}", { name: TROPHIES[id] }));
  };
  const earn = (id) => {
    if (!(id in TROPHIES) || got.has(id)) return;
    got.add(id);
    tell(id);
    dispatchEvent(new Event("phantomptr:earned"));
    sound.play("trophy");
    if (Object.keys(TROPHIES).every((k) => BONUS.has(k) || got.has(k)) && !got.has("all")) {
      got.add("all");
      confetti();
      tell("all");
    }
    try {
      localStorage.setItem(KEY, JSON.stringify([...got]));
    } catch {
      /* private mode: until the page is closed */
    }
    show();
  };
  ready.then(show);
  return { names: TROPHIES, has: (id) => got.has(id), earn: (id) => ready.then(() => earn(id)) };
})();

// The terminal's "theme": "dark" and "light" pin the scheme, "system" follows the computer
// again. The <meta> carries it (index.html sets it before the first paint, style.css reads it).
const scheme = (() => {
  const KEY = "phantomptr.site.scheme";
  const meta = document.querySelector('meta[name="color-scheme"]');
  const bars = [...document.querySelectorAll('meta[name="theme-color"]')].map((m) => [m, m.content]);
  const apply = (value) => {
    if (!meta) return;
    meta.content = value;
    // A <picture> picks its screenshot by the system's scheme, and the browser's own bar its
    // color: a pinned scheme has to tell them itself.
    document.querySelectorAll("source[data-scheme], source[media*=prefers-color-scheme]").forEach((source) => {
      source.dataset.scheme = "dark";
      source.media = value === "dark" ? "all" : value === "light" ? "not all" : "(prefers-color-scheme: dark)";
    });
    for (const [bar, was] of bars) bar.content = value === "dark" ? "#1e1e20" : value === "light" ? "#f5f5f7" : was;
  };
  if (meta && meta.content !== "light dark") apply(meta.content);
  addEventListener("storage", (e) => e.key === KEY && apply(e.newValue || "light dark")); // another tab changed it
  return {
    get: () => (meta?.content === "dark" || meta?.content === "light" ? meta.content : "system"),
    set(mode) {
      const value = mode === "dark" || mode === "light" ? mode : "light dark";
      try {
        if (value === "light dark") localStorage.removeItem(KEY);
        else localStorage.setItem(KEY, value);
      } catch {
        /* private mode: this page only */
      }
      apply(value);
      dispatchEvent(new Event("phantomptr:scheme"));
    },
  };
})();
/** Is the page dark now, pinned or by the system? */
const isDark = () => (scheme.get() === "system" ? matchMedia("(prefers-color-scheme: dark)").matches : scheme.get() === "dark");
const flipScheme = () => scheme.set(isDark() ? "light" : "dark");
document.querySelectorAll("#orb, #theme").forEach((b) => b.addEventListener("click", flipScheme));

// Search over everything here (search.js): the button in the bar, or Ctrl/Cmd+K.
const search = async () => {
  await ready;
  (await import("/search.js")).openSearch({
    lang,
    langs: LANGS,
    projects: REPOS,
    flip: flipScheme,
    terminal: () => terminal(),
    setLang,
    words: {
      search: t("nav.search", "Search"),
      hint: t("search.hint", "Search, or jump anywhere"),
      none: t("search.none", "Nothing found. Try another word."),
      pages: t("search.pages", "Pages"),
      actions: t("search.actions", "Do something"),
      home: t("search.home", "Homepage"),
      projects: t("projects.title", "Projects"),
      play: t("nav.play", "Play"),
      tools: t("nav.tools", "Tools"),
      blog: t("blog.heading", "Blog"),
      work: t("connect.title", "Work with me"),
      notes: t("notes.heading", "Notes"),
      now: t("nowpage.heading", "Now"),
      uses: t("uses.heading", "Uses"),
      guestbook: t("guest.title", "Guestbook"),
      daily: t("daily.btn", "Today's bug"),
      time: t("time.title", "How long will it take?"),
      file: t("file.title", "Is this file the real one?"),
      up: t("up.title", "Are the sites up?"),
      theme: t("nav.theme", "Light or dark"),
      terminal: t("shell.open", "Open the terminal"),
      coffee: t("coffee.btn", "☕ Coffee or tokens"),
      language: t("nav.language", "Language"),
    },
  });
};
$("search")?.addEventListener("click", search);
addEventListener("keydown", (e) => {
  if (e.key.toLowerCase() !== "k" || !(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return;
  e.preventDefault();
  search();
});

// The arcade (play.html, arcade.js): the games, and the cabinet with every trophy.
if ($("cabinet")) {
  ready.then(async () => {
    const [arcade, { TROPHY_HOW }] = await Promise.all([import("/arcade.js"), import("/shell.js")]);
    const num = new Intl.NumberFormat(lang);
    const context = {
      num: (n) => num.format(n),
      beep: sound.beep,
      trophies,
      words: {
        score: t("play.score", "Score: {n}"),
        moves: t("play.moves", "Moves: {n}"),
        best: t("play.best", "Best: {n}"),
        record: t("play.record", "A new record!"),
        share: t("play.share", "Share"),
        copied: t("copied", "Copied"),
        again: t("shell.again", "Play again"),
        none: t("scores.none", "Nobody yet. Be the first."),
        put: t("scores.put", "Put it on the board"),
        other: t("scores.other", "Another name"),
        place: t("scores.place", "You are number {n}!"),
        failed: t("scores.failed", "That did not work. Try again later."),
        how: { stack: t("play.howstack", "Tap, click or press the space bar to drop."), flight: t("play.howflight", "Hold to fly up, let go to sink: a finger, the mouse or the space bar."), memory: t("play.howmemory", "Turn over two cards at a time.") },
      },
    };
    const play = (id) => (arcade.isGame(id) ? arcade.openGame(id, context) : terminal(id === "daily" ? "daily" : "play"));
    document.querySelectorAll("[data-game]").forEach((b) => b.addEventListener("click", () => play(b.dataset.game)));
    const bests = () => {
      for (const id of ["stack", "flight", "memory"]) {
        const n = arcade.bestOf(id);
        if (n) $(`best-${id}`).textContent = context.words.best.replace("{n}", num.format(n));
      }
    };
    const cabinet = () => {
      $("cabinet").replaceChildren(
        ...Object.entries(TROPHIES).map(([id, name]) => {
          const li = document.createElement("li");
          const code = document.createElement("strong");
          const how = document.createElement("span");
          if (trophies.has(id)) li.className = "got";
          code.textContent = name;
          how.textContent = TROPHY_HOW[id];
          li.append(code, how);
          return li;
        }),
      );
      const all = Object.keys(TROPHIES);
      $("cabinet-n").textContent = `${num.format(all.filter(trophies.has).length)}/${num.format(all.length)}`;
    };
    bests();
    cabinet();
    arcade.loadBoards(context);
    addEventListener("phantomptr:best", bests);
    addEventListener("phantomptr:earned", cabinet);
    // /play#stack starts that game: a link to share.
    const asked = location.hash.slice(1);
    if (document.querySelector(`[data-game="${CSS.escape(asked)}"]`)) play(asked);
  });
}

// The tools (tools.html, tools.js).
if ($("time-size")) {
  ready.then(async () =>
    (await import("/tools.js")).startTools({
      lang,
      projects: REPOS,
      ago,
      earn: () => trophies.earn("real"),
      words: {
        resume: t("time.resume", "If the connection drops at 30%, PS5Upload goes on from there: {time} left, not all of it again."),
        checking: t("file.checking", "Checking…"),
        real: t("file.real", "Yes, this is the real one: {file}, from {app} {tag}, released {when}."),
        fake: t("file.fake", "This is not a file from my recent releases. If somebody sent it to you, don’t open it: get the app from its own site."),
        big: t("file.big", "This file is too big to check here."),
        failed: t("file.failed", "GitHub did not answer. Try again in a few minutes."),
        release: t("file.release", "See the release"),
        answers: t("up.answers", "Answered in {ms} ms"),
        silent: t("up.silent", "No answer"),
      },
    }),
  );
}

// Things to try in a blog post (toys.js).
if (document.querySelector("[data-toy]")) import("/toys.js").then(({ startToys }) => startToys());

// How many Play Rooms anybody could join right now, from the projects' own server. Nothing is
// shown when there is none, or no answer.
if ($("rooms-now")) {
  Promise.all([fetch("https://hub.phantomptr.com/now").then((r) => r.json()), ready])
    .then(([{ rooms }]) => {
      if (!(rooms > 0)) return;
      const a = $("rooms-now").firstElementChild;
      a.href = `https://ps5upload.phantomptr.com/rooms/?lang=${lang}`;
      a.textContent = t("rooms.now", "Play Rooms open right now: {n}", { n: new Intl.NumberFormat(lang).format(rooms) });
      $("rooms-now").hidden = false;
    })
    .catch(() => {});
}

// The city of releases (city.js).
if ($("city")) {
  // After the page itself is there and quiet: it is a picture, nobody waits for it.
  const quiet = new Promise((go) => (window.requestIdleCallback ? requestIdleCallback(go, { timeout: 1200 }) : setTimeout(go, 200)));
  Promise.all([import("/city.js"), fetch("/data/releases.json").then((r) => r.json()), ready, quiet])
    .then(([{ startCity }, data]) => {
      const date = new Intl.DateTimeFormat(lang, { month: "long", day: "numeric" });
      $("city-text").textContent = t("city.text", "Every window is a release: {n} since {date}. Point at one.", {
        n: new Intl.NumberFormat(lang).format(data.releases.length),
        date: date.format(data.releases[0][0] * 60e3),
      });
      startCity({
        data,
        box: $("city"),
        canvas: $("city-map"),
        tip: $("city-tip"),
        names: REPOS,
        say: (app, tag, when) => `${app} ${tag}, ${date.format(when)}`,
        still: reduceMotion,
        winter: season === "winter",
        onOpen: () => {},
      });
    })
    .catch(() => {}); // without it the sky is empty, and the page is all there
}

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

/** Downloads a day for the last month, as bars. Under them: the last 7 days, or the bar under the pointer. */
function showTrend(trend) {
  const box = $("trend");
  if (!box || !trend || trend.length < 7) return;
  const num = new Intl.NumberFormat(lang);
  const day = new Intl.DateTimeFormat(lang, { month: "short", day: "numeric", timeZone: "UTC" });
  const max = Math.max(1, ...trend.map(([, n]) => n));
  const week = trend.slice(-7).reduce((n, [, v]) => n + v, 0);
  const rest = t("trend.week", "+{n} downloads in the last 7 days", { n: num.format(week) });
  const bars = $("trend-bars");
  const text = $("trend-text");
  bars.setAttribute("aria-label", `${t("trend.label", "Downloads a day, last {days} days", { days: trend.length })}. ${rest}`);
  bars.replaceChildren(
    ...trend.map(([date, n]) => {
      const bar = document.createElement("i");
      bar.style.setProperty("--h", `${Math.max(3, (n / max) * 100)}%`);
      bar.dataset.say = `${day.format(new Date(date))}: +${num.format(n)}`;
      return bar;
    }),
  );
  text.textContent = rest;
  bars.addEventListener("pointerover", (e) => e.target.dataset.say && (text.textContent = e.target.dataset.say));
  bars.addEventListener("pointerleave", () => (text.textContent = rest));
  box.hidden = false;
}

/** The release calendar: a square a day, a column a week, darker the more was shipped. It goes
 *  back to the first release, or as far as fits; while that is a few weeks, the squares are big. */
function showCalendar(calendar, generated) {
  const box = $("cal");
  if (!box || !calendar || !generated) return;
  const DAY = 86400e3;
  const [map, grid, months, text] = [$("cal-map"), $("cal-grid"), $("cal-months"), $("cal-text")];
  const end = Date.parse(generated.slice(0, 10)); // the last day counted, in UTC like the days
  const num = new Intl.NumberFormat(lang);
  const date = new Intl.DateTimeFormat(lang, { dateStyle: "medium", timeZone: "UTC" });
  const month = new Intl.DateTimeFormat(lang, { month: "short", timeZone: "UTC" });
  const oldest = Date.parse(Object.keys(calendar).sort()[0] ?? generated.slice(0, 10));
  const lastSunday = end - new Date(end).getUTCDay() * DAY;
  const lived = Math.ceil((lastSunday - oldest) / (7 * DAY)) + 1; // weeks since the first release
  let rest = "";
  const draw = () => {
    const room = parseFloat(getComputedStyle(box).width) - parseFloat(getComputedStyle(box).paddingLeft) * 2;
    const weeks = Math.max(8, Math.min(lived, 53, Math.floor((room + 3) / 14))); // squares of 11px at least, 3px apart
    const cell = Math.max(11, Math.min(20, Math.floor((room + 3) / weeks) - 3));
    if (grid.dataset.drawn === `${weeks}:${cell}`) return;
    grid.dataset.drawn = `${weeks}:${cell}`;
    map.style.setProperty("--cell", `${cell}px`);
    const first = lastSunday - (weeks - 1) * 7 * DAY;
    const cells = [];
    const labels = [];
    let total = 0;
    let days = 0;
    for (let at = first, i = 0; at <= end; at += DAY, i++) {
      const n = calendar[new Date(at).toISOString().slice(0, 10)] ?? 0;
      total += n;
      if (n) days++;
      const cell = document.createElement("i");
      cell.dataset.n = n >= 5 ? 4 : n >= 3 ? 3 : n;
      cell.dataset.say = `${date.format(at)} · 🚀 ${num.format(n)}`;
      cells.push(cell);
      // A month is named over the first week that starts in it.
      if (i % 7 === 0 && (i === 0 || new Date(at).getUTCMonth() !== new Date(at - 7 * DAY).getUTCMonth())) {
        const label = document.createElement("span");
        label.textContent = month.format(at);
        label.style.gridColumnStart = i / 7 + 1;
        labels.push(label);
      }
    }
    if (labels[1] && labels[1].style.gridColumnStart - labels[0].style.gridColumnStart < 3) labels.shift(); // no room for both
    grid.replaceChildren(...cells);
    months.replaceChildren(...labels);
    rest = t("cal.summary", "{n} releases in the last {weeks} weeks, on {days} different days.", { n: num.format(total), weeks: num.format(weeks), days: num.format(days) });
    grid.setAttribute("aria-label", rest);
    text.textContent = rest;
  };
  grid.addEventListener("pointerover", (e) => e.target.dataset.say && (text.textContent = e.target.dataset.say));
  grid.addEventListener("pointerleave", () => (text.textContent = rest));
  box.hidden = false;
  draw();
  if ("ResizeObserver" in window) new ResizeObserver(draw).observe(box);
}

/** Downloads of the apps by platform: one thin bar, and under it each part's name and share. */
function showPlatforms(platforms) {
  const box = $("platforms");
  if (!box || !platforms) return;
  const NAMES = { windows: "Windows", mac: "macOS", linux: "Linux", android: "Android", ios: "iPhone", console: "PS5 · PS4" };
  const parts = Object.keys(NAMES).map((key) => [key, platforms[key] ?? 0]).filter(([, n]) => n > 0);
  const total = parts.reduce((n, [, v]) => n + v, 0);
  if (!total) return;
  const share = new Intl.NumberFormat(lang, { style: "percent", maximumFractionDigits: 0 });
  $("platforms-bar").replaceChildren(
    ...parts.map(([key, n]) => {
      const part = document.createElement("i");
      part.dataset.p = key;
      part.style.flexGrow = n;
      return part;
    }),
  );
  $("platforms-key").replaceChildren(
    ...parts.map(([key, n]) => {
      const li = document.createElement("li");
      const swatch = document.createElement("i");
      swatch.dataset.p = key;
      const figure = document.createElement("b");
      figure.textContent = n / total < 0.01 ? `<${share.format(0.01)}` : share.format(n / total);
      li.append(swatch, NAMES[key], figure);
      return li;
    }),
  );
  box.hidden = false;
}

/** The footer's status: did the sites answer the last time the daily run asked? */
function showStatus(status) {
  const el = $("status");
  if (!el || !status?.sites) return;
  const hosts = Object.keys(status.sites);
  const down = hosts.filter((h) => !status.sites[h]);
  el.textContent = down.length ? t("status.down", "🔴 Not working, last I checked: {sites}", { sites: down.join(", ") }) : t("status.up", "🟢 Still working, last I checked");
  el.title = t("status.checked", "{n} of {total} sites answered, {when}", { n: hosts.length - down.length, total: hosts.length, when: ago(new Date(status.checked)) });
  el.hidden = false;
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
  if (d && downloads >= 100) d.textContent = `↓ ${compact(downloads)}`;
}

// When this browser was last here, before this visit (0: never, or it does not say). A visit
// lasts until the site has been left alone for an hour, so a reload is not a return.
const lastVisit = (() => {
  const KEY = "phantomptr.site.seen";
  try {
    const saved = JSON.parse(localStorage.getItem(KEY)) ?? {};
    const at = Number(saved.at) || 0;
    const before = Date.now() - at > 3600e3 ? at : Number(saved.prev) || 0;
    localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), prev: before }));
    return before;
  } catch {
    return 0;
  }
})();

ready.then(async () => {
  if (!$("projects-title") && !$("log-list")) return; // the homepage, or a page with "Shipped lately" (now)
  const stats = await statsFile;
  const fresh = stats && Date.now() - Date.parse(stats.generated) < 7 * 86400e3;
  if (stats) {
    for (const [repo, r] of Object.entries(stats.repos)) showRepo(repo, r);
    for (const key of ["downloads", "stars", "releases"]) {
      const el = $(`stat-${key}`);
      if (el && stats.totals[key]) countUp(el, stats.totals[key]);
    }
    showMilestone(stats.totals.downloads);
    showTrend(stats.trend);
    // The Discord server's members, and AVA1's downloads from crates.io (it has no installers).
    if ($("discord-count") && stats.community?.discord >= 100) $("discord-count").textContent = compact(stats.community.discord);
    if ($("crates-ava1") && stats.community?.crates >= 100) $("crates-ava1").textContent = `↓ ${compact(stats.community.crates)}`;
    const list = $("log-list");
    if (list && stats.log.length) {
      // What shipped since this browser was last here: a count by the heading, a dot on each.
      const fresh = lastVisit ? (stats.recent ?? stats.log.map((r) => Date.parse(r.at) / 1000)).filter((s) => s * 1000 > lastVisit).length : 0;
      if (fresh && $("log-new")) {
        // Beyond the 30 days the list covers there were more: "150+".
        const more = stats.recent && lastVisit < Date.parse(stats.generated) - 30 * 86400e3 ? "+" : "";
        $("log-new").textContent = t("log.new", "New since your last visit: {n}", { n: new Intl.NumberFormat(lang).format(fresh) + more });
        $("log-new").hidden = false;
      }
      for (const r of stats.log) {
        const li = document.createElement("li");
        if (lastVisit && Date.parse(r.at) > lastVisit) li.className = "fresh";
        const a = document.createElement("a");
        if (!/^https:\/\/github\.com\/phantomptr\//.test(r.url)) continue; // a release is on GitHub, or it is not shown
        a.href = r.url;
        a.textContent = `${REPOS[r.repo] ?? r.repo} ${r.tag}`;
        const time = document.createElement("time");
        time.dateTime = r.at;
        time.textContent = ago(new Date(r.at));
        li.append(a, time);
        // What the release was about, in the words of its own notes (English, like the notes).
        if (r.note) {
          const note = document.createElement("p");
          note.textContent = r.note;
          note.lang = "en";
          note.dir = "ltr";
          li.append(note);
        }
        list.append(li);
      }
      $("log").hidden = false;
    }
    if ($("numbers")) {
      $("numbers").hidden = false; // before the calendar is drawn: it measures its room
      showCalendar(stats.calendar, stats.generated);
      showPlatforms(stats.platforms);
    }
    showStatus(stats.status);
  }
  if (fresh || !$("projects-title")) return;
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
    trophies.earn("copy");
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
// `line` is a command to run in it straight away (the footer's trophies open it with "trophies").
const shellWords = () => ({
  hi: t("shell.hi", "Hi! This is a small terminal for this site."),
  how: t("shell.how", "Press a button below, or type a command. Nothing you do here can break anything."),
  me: t("shell.me", "About me"),
  projects: t("projects.title", "Projects"),
  numbers: t("numbers.title", "By the numbers"),
  daily: t("daily.btn", "Today's bug"),
  play: t("shell.play", "Play a game"),
  contact: t("shell.contact", "Contact"),
  all: t("shell.all", "All commands"),
  type: t("shell.type", "or type a command"),
  again: t("shell.again", "Play again"),
});
const terminal = async (line) => {
  try {
    await (await import("/shell.js")).openShell({ words: shellWords(), lang, langs: LANGS.map(([c]) => c), stats: await statsFile, trophies, scheme, sound }, line);
  } catch {
    /* offline: no terminal */
  }
};
{
  const open = () => terminal();
  $("trophies")?.addEventListener("click", () => terminal("trophies"));
  // The daily bug (daily.js, in the terminal): the footer opens it, and wears a tick once
  // today's has been answered.
  const daily = $("daily");
  if (daily) {
    const pad2 = (n) => String(n).padStart(2, "0");
    const mark = () => {
      const d = new Date();
      let day;
      try {
        day = JSON.parse(localStorage.getItem("phantomptr.site.daily"))?.day;
      } catch {
        /* no storage: never done */
      }
      $("daily-done").hidden = day !== `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
    };
    daily.addEventListener("click", () => terminal("daily"));
    addEventListener("phantomptr:daily", mark);
    ready.then(() => {
      mark();
      daily.hidden = false;
    });
  }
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
  trophies.earn("nf");
}

// Two trophies for looking around: the bottom of the page, and a language chosen by hand.
if ($("dock") && "IntersectionObserver" in window) {
  const io = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    io.disconnect();
    trophies.earn("eof");
  });
  io.observe(document.querySelector(".foot"));
}
try {
  if (localStorage.getItem("phantomptr.site.lang")) trophies.earn("polyglot");
} catch {
  /* no storage */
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
    bit.textContent = i % 8 === 0 ? (season === "halloween" ? "🎃" : "☕") : ["*", "&", "->", "**", "0x"][i % 5];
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
    const QUIPS = season === "halloween" ? ["boo", "0xB00", "trick || treat", "RIP *ptr", "BOO"] : ["*ptr", "0xDEADBEEF", "SIGSEGV", "use-after-free", "free(ghost)"];
    let caught = 0;
    let spots = [];
    let last = null;
    const ghost = document.createElement("button");
    ghost.type = "button";
    ghost.className = "ghost";
    ghost.innerHTML = `<svg viewBox="120 90 272 360" aria-hidden="true"><defs><linearGradient id="ghost-g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#5eb0ff"/><stop offset=".55" stop-color="#8a7dff"/><stop offset="1" stop-color="#ff6b68"/></linearGradient></defs><path d="M136 250C136 160 190 104 256 104s120 56 120 146v160q-20 30-40 0t-40 0-40 0-40 0-40 0-40 0Z" fill="url(#ghost-g)"/><g class="ghost-eyes" fill="none" stroke="#0b1120" stroke-width="15" stroke-linecap="round"><path d="M212 228v48m-21-36 42 24m-42 0 42-24M300 228v48m-21-36 42 24m-42 0 42-24"/></g></svg>`;
    const eyes = ghost.querySelector(".ghost-eyes");
    const speak = (text) => say(text, true);
    // A hat for the last weeks of the year; around Halloween a pointed one, and pumpkin colors.
    if (season === "winter") {
      ghost.firstChild.insertAdjacentHTML("beforeend", `<path d="M150 186C176 92 262 44 336 86c38 22 58 62 60 110-22-44-52-62-86-56Z" fill="#e5484d"/><circle cx="398" cy="204" r="22" fill="#fff"/><path d="M146 196q110-70 196-56" fill="none" stroke="#fff" stroke-width="34" stroke-linecap="round"/>`);
    } else if (season === "halloween") {
      ghost.querySelectorAll("stop").forEach((stop, i) => stop.setAttribute("stop-color", ["#ffb347", "#ff7a1a", "#8a3ffc"][i]));
      ghost.firstChild.insertAdjacentHTML("beforeend", `<path d="M190 168 268 22l62 132Z" fill="#1b1030"/><path d="M140 180q118-52 236-8" fill="none" stroke="#1b1030" stroke-width="30" stroke-linecap="round"/><path d="M206 140q56-20 112-4" fill="none" stroke="#ff7a1a" stroke-width="14"/>`);
    }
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
      sound.play("catch");
      const quip = QUIPS[caught % QUIPS.length];
      caught++;
      if (caught >= TOTAL) {
        caught = 0;
        spots = [];
        home();
        confetti();
        speak(t("ghost.win", "You caught the phantom pointer. It was never null, just shy."));
        trophies.earn("hunter");
      } else {
        hide();
        speak(`${quip} · ${t("ghost.found", "Caught {n} of {total}. It ran off to hide behind a card.", { n: caught, total: TOTAL })}`);
        trophies.earn("ghost");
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
    });
  }
}

// "Which console do you have?": two questions, and then the one app for it, what it needs, and
// the way to get it and to set it up, on the project's own site in the visitor's language.
if ($("find")) {
  const SITES = { PS5Upload: "ps5upload", PS4Upload: "ps4upload", PS5Term: "ps5term", NS2Bench: "ns2bench" };
  const tasks = () => {
    const play = t("find.play", "Play on my computer or phone");
    const friends = t("find.friends", "Play together with friends");
    const files = t("find.files", "Put games and files on it");
    return {
      ps5: [[play, "PS5Upload"], [friends, "PS5Upload"], [files, "PS5Upload"], [t("find.terminal", "Use a terminal on it"), "PS5Term"]],
      ps4: [[play, "PS4Upload"], [friends, "PS4Upload"], [files, "PS4Upload"]],
      switch2: [[t("find.control", "Control it from my computer"), "NS2Bench"], [t("find.agent", "Let an AI agent play or test"), "NS2Bench"]],
    };
  };
  const [box, task, answer] = [$("find-console"), $("find-task"), $("find-answer")];
  const press = (group, one) => group.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b === one)));
  const link = (text, href, cls) => {
    const a = document.createElement("a");
    a.className = cls;
    a.href = href;
    a.textContent = text;
    return a;
  };
  const showAnswer = (app, has) => {
    const p = document.createElement("p");
    const strong = document.createElement("strong");
    const links = document.createElement("div");
    links.className = "actions";
    if (app === "AVA1") {
      strong.textContent = t("find.ava1", "AVA1 sends big files safely from one device to another. It is a library for Rust and C.");
      links.append(link(t("projects.source", "Source on GitHub"), "https://github.com/phantomptr/ava1", "btn primary"), link("docs.rs", "https://docs.rs/ava1", "btn"));
    } else {
      const at = (hash) => `https://${SITES[app]}.phantomptr.com/?lang=${lang}#${hash}`;
      const need = has === "switch2" ? t("find.need2", "No jailbreak needed. You need an HDMI capture card and a small USB board.") : t("find.need", "You need a jailbroken {console}.", { console: has.toUpperCase() });
      strong.textContent = t("find.answer", "{app} does that.", { app });
      p.append(strong, " ", need);
      links.append(link(t("find.get", "Get {app}", { app }), at(app === "PS5Term" ? "guide" : "download"), "btn primary"), link(t("find.how", "How to set it up"), at(app === "NS2Bench" ? "connect" : "guide"), "btn"));
    }
    if (!p.childNodes.length) p.append(strong);
    links.append(link(t("find.help", "Stuck? Ask on Discord"), "https://discord.gg/fzK3xddtrM", "find-help"));
    answer.replaceChildren(p, links);
    answer.scrollIntoView({ block: "nearest" });
  };
  box.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const { has } = b.dataset;
    press(box, b);
    answer.replaceChildren();
    task.hidden = has === "code";
    if (has === "code") return showAnswer("AVA1");
    $("find-tasks").replaceChildren(
      ...tasks()[has].map(([text, app]) => {
        const one = document.createElement("button");
        one.type = "button";
        one.textContent = text;
        one.setAttribute("aria-pressed", "false");
        one.addEventListener("click", () => {
          press($("find-tasks"), one);
          showAnswer(app, has);
        });
        return one;
      }),
    );
    task.scrollIntoView({ block: "nearest" });
  });
}

// The map under the projects: who uses what, and which console it talks to. Pick a box and the
// rest steps back. The wires are drawn between the boxes wherever the layout has put them.
{
  const grid = $("map-grid");
  if (grid) {
    // "from to", and what the wire is called where it has a name: AVA1 is the wire itself.
    const WIRES = ["you ps5upload", "you ps4upload", "you ps5term", "you ns2bench", "friends ps5upload", "agents ns2bench", "ps5upload ps5 AVA1", "ps4upload ps4 AVA1", "ps5term ps5", "ns2bench switch2"].map((w) => w.split(" "));
    const SVG = "http://www.w3.org/2000/svg";
    const wires = $("map-wires");
    const nodes = [...grid.querySelectorAll("[data-node]")];
    const node = (id) => nodes.find((n) => n.dataset.node === id);
    let pinned = null; // chosen with a click
    let shown = null; // under the pointer or the focus, or the pinned one
    const paint = () => {
      const near = new Set(shown ? [shown, ...WIRES.filter(([a, b]) => a === shown || b === shown).flat()] : []);
      grid.classList.toggle("picking", Boolean(shown));
      for (const n of nodes) {
        n.classList.toggle("lit", near.has(n.dataset.node));
        if (n.tagName === "BUTTON") n.setAttribute("aria-pressed", String(n.dataset.node === pinned));
      }
      for (const wire of wires.children) wire.classList.toggle("lit", wire.dataset.ends.split(" ").includes(shown));
    };
    const draw = () => {
      const box = grid.getBoundingClientRect();
      wires.setAttribute("viewBox", `0 0 ${box.width} ${box.height}`);
      wires.replaceChildren();
      for (const [a, b, label] of WIRES) {
        const [from, to] = [node(a).getBoundingClientRect(), node(b).getBoundingClientRect()];
        const forward = from.left < to.left; // right-to-left pages have the columns the other way
        const [x1, x2] = [(forward ? from.right : from.left) - box.left, (forward ? to.left : to.right) - box.left];
        const [y1, y2] = [from.top + from.height / 2 - box.top, to.top + to.height / 2 - box.top];
        const mid = (x1 + x2) / 2;
        const path = document.createElementNS(SVG, "path");
        path.setAttribute("d", `M${x1} ${y1}C${mid} ${y1} ${mid} ${y2} ${x2} ${y2}`);
        path.dataset.ends = `${a} ${b}`;
        wires.append(path);
        if (!label || Math.abs(x2 - x1) < 60) continue; // on a phone there is no room for the name
        const text = document.createElementNS(SVG, "text");
        text.textContent = label;
        text.setAttribute("x", mid);
        text.setAttribute("y", (y1 + y2) / 2 + 4);
        text.dataset.ends = `${a} ${b}`;
        wires.append(text);
      }
      paint();
    };
    const show = (id) => {
      shown = id ?? pinned;
      paint();
    };
    grid.addEventListener("pointerover", (e) => show(e.target.closest("[data-node]")?.dataset.node));
    grid.addEventListener("pointerleave", () => show(null));
    grid.addEventListener("focusin", (e) => show(e.target.closest("[data-node]")?.dataset.node));
    grid.addEventListener("focusout", () => show(null));
    grid.addEventListener("click", (e) => {
      const button = e.target.closest("button[data-node]");
      if (!button) return; // a project's box is a link to its card
      pinned = pinned === button.dataset.node ? null : button.dataset.node;
      show(null);
    });
    ready.then(() => {
      draw();
      if ("ResizeObserver" in window) new ResizeObserver(draw).observe(grid);
    });
  }
}

// The guestbook: the lines people left (data/guestbook.json, which only holds what was read and
// let in: scripts/guestbook.mjs). A line is text, never markup.
if ($("guests")) {
  fetch("/data/guestbook.json")
    .then((r) => (r.ok ? r.json() : []))
    .then((entries) => {
      const list = $("guests");
      for (const entry of entries.slice(0, 30)) {
        if (!/^[a-z\d-]{1,39}$/i.test(entry.login) || typeof entry.text !== "string") continue;
        const li = document.createElement("li");
        const text = document.createElement("p");
        text.textContent = entry.text;
        text.dir = "auto";
        const who = document.createElement("a");
        who.href = `https://github.com/${entry.login}`;
        who.textContent = `@${entry.login}`;
        li.append(text, who);
        list.append(li);
      }
      list.hidden = !list.children.length;
    })
    .catch(() => {});
}

// The AVA1 card shows a transfer: blocks arrive over four lanes, one of them slow. Pull the
// plug and what arrived stays; plug it back in and only the rest is sent; at the end every block
// is checked. A picture of what the card says, not a measurement.
{
  const box = $("lanes");
  if (box) {
    const LANES = [150, 170, 190, 520]; // milliseconds a block, lane by lane
    const [blocks, text, btn] = [$("lanes-blocks"), $("lanes-text"), $("lanes-btn")];
    const cells = Array.from({ length: 48 }, () => blocks.appendChild(document.createElement("i")));
    let state = "done"; // sending, stopped, checking, done
    let timers = [];
    let pulled = false;
    const later = (fn, ms) => timers.push(setTimeout(fn, ms));
    const stop = () => {
      timers.forEach(clearTimeout);
      timers = [];
    };
    const paint = () => {
      const pct = new Intl.NumberFormat(lang).format(Math.round((cells.filter((c) => c.dataset.s === "in" || c.dataset.s === "ok").length / cells.length) * 100));
      text.textContent = {
        sending: t("lanes.sending", "Sending over four lanes: {pct}%", { pct }),
        checking: t("lanes.sending", "Sending over four lanes: {pct}%", { pct }),
        stopped: t("lanes.stopped", "Unplugged at {pct}%. What arrived stays.", { pct }),
        done: t("lanes.done", "Arrived, and every block verified."),
      }[state];
      btn.textContent = { sending: t("lanes.pull", "Pull the plug"), checking: t("lanes.pull", "Pull the plug"), stopped: t("lanes.plug", "Plug it back in"), done: t("lanes.again", "Send again") }[state];
      btn.disabled = state === "checking";
    };
    const lane = (ms) => {
      const cell = cells.find((c) => !c.dataset.s);
      if (!cell) {
        if (state !== "sending" || cells.some((c) => c.dataset.s === "fly")) return; // another lane is still at it
        state = "checking";
        cells.forEach((c, i) =>
          later(() => {
            c.dataset.s = "ok";
            if (i < cells.length - 1) return;
            state = "done";
            sound.play("done");
            if (pulled) trophies.earn("resume");
            paint();
          }, 300 + i * 22),
        );
        return paint();
      }
      cell.dataset.s = "fly";
      later(() => {
        cell.dataset.s = "in";
        paint();
        lane(ms);
      }, ms * (0.7 + Math.random() * 0.6));
    };
    const send = () => {
      state = "sending";
      LANES.forEach(lane);
      paint();
    };
    btn.addEventListener("click", () => {
      stop();
      if (state === "sending") {
        cells.forEach((c) => c.dataset.s === "fly" && (c.dataset.s = "")); // what was on the wire is lost
        state = "stopped";
        pulled = true;
        sound.play("plug");
        paint();
      } else {
        if (state === "done") {
          cells.forEach((c) => (c.dataset.s = ""));
          pulled = false;
        }
        send();
      }
    });
    ready.then(() => {
      cells.forEach((c) => (c.dataset.s = "ok"));
      paint();
      box.hidden = false;
      if (reduceMotion || !("IntersectionObserver" in window)) return; // it rests on "done" until asked
      const io = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) return;
        io.disconnect();
        if (state !== "done") return;
        cells.forEach((c) => (c.dataset.s = ""));
        send();
      }, { threshold: 0.8 });
      io.observe(box);
    });
  }
}

// A controller: plug one in and the page can be walked with it (pad.js, loaded when one appears).
if ($("dock")) {
  addEventListener("gamepadconnected", async () => {
    try {
      (await import("/pad.js")).startPad({ say, terminal, trophies, hello: t("pad.on", "Controller connected. The D-pad walks the projects, the bottom button opens one. And you know the code.") });
    } catch {
      /* offline: no controller */
    }
  });
}

// Counts this page view on the projects' own server: the page and the referring site's name,
// nothing else. No cookie, no id, no third party, and nothing at all when the browser asks not
// to be tracked (Do Not Track or Global Privacy Control).
try {
  const n = navigator;
  const asked = n.globalPrivacyControl === true || n.doNotTrack === "1" || window.doNotTrack === "1";
  if (!asked && location.hostname === "phantomptr.com") {
    const r = document.referrer ? new URL(document.referrer).hostname : "";
    // text/plain is a simple request: no preflight.
    n.sendBeacon("https://hub.phantomptr.com/v", new Blob([JSON.stringify({ p: $("crash-path") ? "other" : location.pathname, r })], { type: "text/plain" }));
  }
} catch {
  /* not counted */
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
    sound.play("party");
    trophies.earn("konami");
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
