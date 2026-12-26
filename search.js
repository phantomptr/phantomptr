// Search: one box for everything here (the button in the bar, or Ctrl/Cmd+K). Pages, projects,
// posts, games, tools, the languages, and a few things to do. The posts are read from the blog's
// own page when it first opens, so there is no list of them to keep. Loaded by
// app.js on first use; nothing typed here leaves the browser.
let dialog, input, list, empty, ctx, items = [], hits = [], at = 0;

const plain = (s) => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");

/** How well an entry fits what was typed: every word has to be in it; its name counts most. */
function score(item, words) {
  let sum = 0;
  for (const w of words) {
    const inName = item.name_.indexOf(w);
    if (inName === 0) sum += 12;
    else if (inName > 0) sum += /[\s\-/(]/.test(item.name_[inName - 1]) ? 9 : 5;
    else if (item.more_.includes(w)) sum += 2;
    else return 0;
  }
  return sum + (item.top ? 1 : 0);
}

const add = (group, name, go, more = "", top = false) => items.push({ group, name, go, more, top, name_: plain(name), more_: plain(more) });

async function posts() {
  const read = async (page, to) => {
    const html = await (await fetch(page)).text();
    for (const a of new DOMParser().parseFromString(html, "text/html").querySelectorAll("article.note")) {
      add(ctx.words.blog, a.querySelector("h3").textContent.trim(), to + a.id, a.textContent.replace(/\s+/g, " "));
    }
  };
  await Promise.allSettled([read("/blog/", "/blog/")]);
}

function build() {
  const w = ctx.words;
  add(w.pages, w.home, "/", "home start phantomptr", true);
  add(w.pages, w.projects, "/#projects-title", "projects apps", true);
  add(w.pages, w.play, "/play", "arcade games play trophies", true);
  add(w.pages, w.tools, "/tools", "tools calculator check download status", true);
  add(w.pages, w.blog, "/blog/", "blog posts articles", true);
  add(w.pages, w.work, "/#connect-title", "hire job contact email work", true);
  add(w.pages, w.guestbook, "/#guest-title", "guestbook sign");
  for (const [id, name] of Object.entries(ctx.projects)) {
    const site = id === "ava1" ? "https://github.com/phantomptr/ava1" : `https://${id}.phantomptr.com/?lang=${ctx.lang}`;
    add(w.projects, name, site, `${id} ${document.querySelector(`#${id} > p`)?.textContent ?? ""} download ps5 ps4 switch console`, true);
    add(w.projects, `${name}: GitHub`, `https://github.com/phantomptr/${id}`, `${id} source code github issues releases`);
  }
  for (const [id, name] of [["ps3upload", "PS3Upload"], ["ns2upload", "NS2Upload"]]) add(w.projects, name, `/#${id}`, `${id} ${document.querySelector(`#${id} > p`)?.textContent ?? ""} ps3 switch 2 backup not released yet`);
  for (const [name, hash] of [["Call Stack", "stack"], ["Phantom Flight", "flight"], ["Free Memory", "memory"], ["Heap Crawl", "heap"], [w.daily, "daily"]]) add(w.play, name, `/play#${hash}`, "game arcade play");
  add(w.tools, w.time, "/tools#time", "transfer time speed calculator upload how long gb mb/s");
  add(w.tools, w.file, "/tools#file", "sha256 checksum genuine real malware virus verify download file");
  add(w.tools, w.up, "/tools#up", "status online down sites");
  add(w.actions, w.theme, () => ctx.flip(), "theme dark light mode night day");
  add(w.actions, w.terminal, () => ctx.terminal(), "terminal shell command line");
  add(w.actions, "Discord", "https://discord.gg/fzK3xddtrM", "discord help chat undefinedlab support");
  add(w.actions, w.coffee, "https://ko-fi.com/B0B81S0WUA", "coffee kofi donate support tip");
  add(w.actions, "RSS", "/feed.xml", "rss feed atom follow");
  for (const [code, name] of ctx.langs) add(w.language, name, () => ctx.setLang(code), `language ${code}`);
}

function draw() {
  const words = plain(input.value).split(/\s+/).filter(Boolean);
  hits = words.length
    ? items.map((item) => [score(item, words), item]).filter(([s]) => s).sort((a, b) => b[0] - a[0]).slice(0, 12).map(([, item]) => item)
    : items.filter((item) => item.top || item.group === ctx.words.actions);
  at = 0;
  let group;
  const rows = [];
  hits.forEach((item, i) => {
    if (!words.length && item.group !== group) {
      group = item.group;
      const head = document.createElement("li");
      head.className = "search-group";
      head.role = "presentation";
      head.textContent = group;
      rows.push(head);
    }
    const li = document.createElement("li");
    li.id = `hit-${i}`;
    li.role = "option";
    li.dir = "auto";
    const name = document.createElement("span");
    name.textContent = item.name;
    li.append(name);
    if (words.length) {
      const where = document.createElement("small");
      where.textContent = item.group;
      li.append(where);
    }
    li.addEventListener("click", () => go(item));
    li.addEventListener("pointermove", () => at !== i && mark(i));
    rows.push(li);
  });
  list.replaceChildren(...rows);
  empty.hidden = hits.length > 0;
  mark(0, false);
  list.scrollTop = 0;
}
function mark(i, scroll = true) {
  at = i;
  list.querySelectorAll("[role=option]").forEach((li, k) => {
    li.setAttribute("aria-selected", String(k === at));
    if (k === at && scroll) li.scrollIntoView({ block: "nearest" });
  });
  if (hits.length) input.setAttribute("aria-activedescendant", `hit-${at}`);
  else input.removeAttribute("aria-activedescendant");
}
function go(item) {
  dialog.close();
  if (typeof item.go === "function") return item.go();
  if (/^https:/.test(item.go)) return void window.open(item.go, "_blank", "noopener");
  location.href = item.go;
}

export function openSearch(context) {
  ctx = context;
  if (!dialog) {
    dialog = document.createElement("dialog");
    dialog.className = "search";
    dialog.setAttribute("aria-label", ctx.words.search);
    dialog.innerHTML = `<input type="search" role="combobox" aria-expanded="true" aria-controls="search-list" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go" />
      <ul id="search-list" role="listbox"></ul><p class="search-empty" role="status" hidden></p>`;
    document.body.append(dialog);
    [input, list, empty] = ["input", "ul", "p"].map((s) => dialog.querySelector(s));
    input.placeholder = ctx.words.hint;
    input.setAttribute("aria-label", ctx.words.search);
    list.setAttribute("aria-label", ctx.words.search);
    empty.textContent = ctx.words.none;
    build();
    posts().then(() => dialog.open && input.value && draw());
    input.addEventListener("input", draw);
    input.addEventListener("keydown", (e) => {
      const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (step && hits.length) {
        e.preventDefault();
        mark((at + step + hits.length) % hits.length);
      } else if (e.key === "Enter" && hits[at] && !e.isComposing) {
        e.preventDefault();
        go(hits[at]);
      }
    });
    dialog.addEventListener("click", (e) => e.target === dialog && dialog.close());
  }
  if (dialog.open) return dialog.close();
  input.value = "";
  draw();
  dialog.showModal();
  input.focus();
}
