// The terminal behind the ">_" button and the "/" key: a small pretend shell over what is on the
// page. Loaded by app.js on first use. It speaks shell, so its own words are English; what it
// prints from the page (about.txt, the project texts) is in the visitor's language.
const PROJECTS = {
  ps5upload: { name: "PS5Upload", url: "https://ps5upload.phantomptr.com/", text: "ps5upload.text" },
  ps4upload: { name: "PS4Upload", url: "https://ps4upload.phantomptr.com/", text: "ps4upload.text" },
  ns2bench: { name: "NS2Bench", url: "https://ns2bench.phantomptr.com/", text: "ns2bench.text" },
  ps5term: { name: "PS5Term", url: "https://ps5term.phantomptr.com/", text: "ps5term.text" },
  ava1: { name: "AVA1", url: "https://github.com/phantomptr/ava1", text: "ava1.text" },
};
const LINKS = {
  github: "https://github.com/phantomptr",
  x: "https://x.com/phantomptr",
  discord: "https://discord.gg/fzK3xddtrM",
  coffee: "https://ko-fi.com/B0B81S0WUA",
  undefinedlab: "https://discord.gg/fzK3xddtrM",
};
const mail = ["phantomptr", "gmail.com"].join("@");
const pageText = (selector, fallback) => document.querySelector(selector)?.textContent.replace(/\s+/g, " ").trim() || fallback;

/** What each trophy is for. Their names are in app.js (TROPHIES), which keeps them. */
const TROPHY_HOW = {
  shell: "Open the terminal.",
  eof: "Read to the bottom of the page.",
  ghost: "Catch the ghost.",
  hunter: "Catch it five times.",
  konami: "Enter the code everyone knows.",
  polyglot: "Read the site in another language.",
  copy: "Copy a command off a card.",
  resume: "Pull the plug on a transfer, and watch it finish anyway.",
  nf: "Find a page that is not there.",
  segv: "Dereference the phantom pointer.",
  sudo: "Ask for more than you are allowed.",
  quest: "Get out of the heap alive (play).",
  curl: "Read the site from a real terminal (curl).",
  source: "Read the source of the page.",
  daily: "Catch the bug of the day (daily).",
  pad: "Plug in a controller. A bonus: not everyone has one.",
  streak: "Take the daily bug seven days in a row. A bonus: it takes a week.",
};
/** The words that open a trophy from somewhere else: the page's source, and the curl card. */
const KNOCKS = { "0xc0ffee": "source", "0x5eb0ff": "curl" };

let dialog, out, input, ctx;
let game = null; // a running "play": it takes the lines until it is over
const history = [];
let at = 0;

function print(text = "", cls = "") {
  const line = document.createElement("div");
  if (cls) line.className = cls;
  line.textContent = text;
  out.append(line);
  return line;
}
function link(label, url) {
  const line = print(`${label}  `);
  const a = document.createElement("a");
  a.href = url;
  a.textContent = url.replace(/^(https?:\/\/|mailto:)/, "").replace(/\/$/, "");
  if (!url.startsWith("mailto:")) a.target = "_blank";
  a.rel = "noopener";
  line.append(a);
}
const num = (n) => new Intl.NumberFormat(ctx.lang).format(n);

const FILES = {
  "about.txt": () => print(pageText(".bio", "Full stack software engineer. Works until it doesn't.")),
  "now.txt": () => {
    print(pageText(".now span", "Shipping."));
    link("the longer version", `${location.origin}/now`);
  },
  "contact.txt": () => COMMANDS.contact(),
  "uses.txt": () => link("what is on the desk", `${location.origin}/uses`),
  "blog.txt": () => link("what broke, and what it measured", `${location.origin}/blog/`),
  "notes.txt": () => link("short posts", `${location.origin}/notes`),
  ".env": () => print("TOKENS=∞   # nice try", "dim"),
};

const COMMANDS = {
  help() {
    print("Things to try:");
    for (const [cmd, what] of [
      ["whoami", "who runs this place"],
      ["projects", "what I have built"],
      ["open <project>", "ps5upload, ps4upload, ns2bench, ps5term, ava1"],
      ["stats", "stars, downloads, releases"],
      ["ls, cat <file>", "look around"],
      ["contact", "hire me, or say hi"],
      ["coffee", "keep the tokens flowing"],
      ["lang <code>", "read the site in another language"],
      ["trophies", "what there is to find here"],
      ["play", "a short adventure in the heap"],
      ["daily", "one bug a day. Which line is it?"],
      ["top, git log", "the projects, by the numbers"],
      ["theme <mode>", "dark, light or system"],
      ["sound <on|off>", "bleeps, off unless you ask"],
      ["ping [project]", "do the sites answer?"],
      ["curl", "this site, for your real terminal"],
      ["fortune", "wisdom from the trenches"],
      ["neofetch", "because every terminal has one"],
      ["clear, exit", "tidy up, leave"],
    ]) print(`  ${cmd.padEnd(16)} ${what}`);
    print("Some commands are not listed. A phantom pointer has to point somewhere.", "dim");
  },
  whoami() {
    print("phantomptr");
    FILES["about.txt"]();
  },
  projects() {
    for (const [id, p] of Object.entries(PROJECTS)) {
      print(`${p.name}`, "hi");
      print(pageText(`[data-i18n="${p.text}"]`, ""));
      print(`  open ${id}`, "dim");
    }
  },
  open(arg) {
    const url = PROJECTS[arg]?.url ?? LINKS[arg];
    if (!url) return print(`open: ${arg || "what?"}: try ${[...Object.keys(PROJECTS), ...Object.keys(LINKS)].join(", ")}`, "err");
    link("→", url);
    window.open(url, "_blank", "noopener");
  },
  stats() {
    const s = ctx.stats;
    if (!s) return print("stats: GitHub is not answering. Works until it doesn't.", "err");
    print(`${num(s.totals.downloads).padStart(12)}  downloads`);
    print(`${num(s.totals.stars).padStart(12)}  GitHub stars`);
    print(`${num(s.totals.releases).padStart(12)}  releases shipped`);
    print(`as of ${new Date(s.generated).toLocaleDateString(ctx.lang)}`, "dim");
  },
  ls(arg) {
    if (arg === "projects" || arg === "projects/") return print(Object.keys(PROJECTS).join("  "));
    if (arg === "-a" || arg === "-la" || arg === "-al") return print(`.env  ${Object.keys(FILES).filter((f) => f[0] !== ".").join("  ")}  projects/`);
    print(`${Object.keys(FILES).filter((f) => f[0] !== ".").join("  ")}  projects/`);
  },
  cat(arg) {
    if (!arg) return print("cat: which file? Try ls.", "err");
    const name = arg.replace(/^projects\//, "");
    if (FILES[arg]) return FILES[arg]();
    if (PROJECTS[name]) return print(pageText(`[data-i18n="${PROJECTS[name].text}"]`, PROJECTS[name].url));
    print(`cat: ${arg}: No such file or directory`, "err");
  },
  contact() {
    print("Hiring, or need something built? A couple of lines is plenty.");
    link("email  ", `mailto:${mail}`);
    link("x      ", LINKS.x);
    link("github ", LINKS.github);
    link("discord", LINKS.discord);
    print("         UndefinedLab: help, releases and chat for every project", "dim");
  },
  coffee() {
    print("Everything here is free. Coffee for me, or tokens for the AI:");
    link("☕", LINKS.coffee);
  },
  lang(arg) {
    const code = ctx.langs.find((c) => c.toLowerCase() === (arg || "").toLowerCase());
    if (!code) return print(`lang: one of ${ctx.langs.join(" ")}`, arg ? "err" : "");
    try {
      localStorage.setItem("phantomptr.site.lang", code);
    } catch {
      /* the URL carries it */
    }
    const url = new URL(location.href);
    url.searchParams.set("lang", code);
    location.href = url.href;
  },
  neofetch() {
    const s = ctx.stats;
    const info = [
      "phantomptr@web",
      "--------------",
      "OS       the open web",
      "Shell    phantom-sh 0.3",
      "Uptime   works until it doesn't",
      `Projects ${Object.values(PROJECTS).map((p) => p.name).join(", ")}`,
      s ? `Shipped  ${num(s.totals.releases)} releases, ${num(s.totals.downloads)} downloads` : "Shipped  a lot",
      `Speaks   ${ctx.langs.length} languages`,
    ];
    const ghost = ["  .-''-.  ", " /  o o \\ ", " |   ▽  | ", " |      | ", " |/\\/\\/\\| ", "          ", "          ", "          "];
    info.forEach((line, i) => print(`${ghost[i]} ${line}`, i === 0 ? "hi" : ""));
  },
  trophies() {
    const { names, has } = ctx.trophies;
    const ids = Object.keys(names);
    for (const id of ids) print(`${has(id) ? "🏆" : " ·"} ${(has(id) ? names[id] : "???").padEnd(13)} ${TROPHY_HOW[id]}`, has(id) ? "hi" : "dim");
    print(`${ids.filter(has).length} of ${ids.length}${has("all") ? ". Every one that counts. Nothing left to break." : ""}`);
  },
  knock(arg) {
    const id = KNOCKS[(arg || "").toLowerCase()];
    if (!id) return print("knock: nobody home. The words are written down somewhere else.", "dim");
    if (ctx.trophies.has(id)) return print("The door is already open.", "dim");
    print("The door opens.", "hi");
    ctx.trophies.earn(id);
  },
  async play() {
    try {
      const { startQuest } = await import("/quest.js");
      game = startQuest({ print, win: () => ctx.trophies.earn("quest"), over: () => (game = null) });
    } catch {
      print("play: the heap is not answering.", "err");
    }
  },
  async daily() {
    try {
      const { startDaily } = await import("/daily.js");
      game = startDaily({ print, earn: (id) => ctx.trophies.earn(id), over: () => (game = null) });
    } catch {
      print("daily: today's bug got away before you saw it.", "err");
    }
  },
  theme(arg) {
    const mode = (arg || "").toLowerCase();
    if (!["dark", "light", "system"].includes(mode)) return print(`theme: ${ctx.scheme.get()}. One of dark, light, system.`);
    ctx.scheme.set(mode);
    print(mode === "system" ? "Following your computer again." : `Pinned to ${mode}. "theme system" lets go.`);
  },
  top() {
    const s = ctx.stats;
    if (!s) return print("top: GitHub is not answering. Works until it doesn't.", "err");
    print(`${"PROJECT".padEnd(11)}${"RELEASES".padStart(9)}${"DOWNLOADS".padStart(12)}${"STARS".padStart(8)}  LATEST`, "dim");
    for (const [id, r] of Object.entries(s.repos).sort((a, b) => b[1].downloads - a[1].downloads)) {
      print(`${(PROJECTS[id]?.name ?? id).padEnd(11)}${num(r.releases).padStart(9)}${num(r.downloads).padStart(12)}${num(r.stars).padStart(8)}  ${r.latest ?? ""}`);
    }
    print(`${"ghost".padEnd(11)}${"0".padStart(9)}${"0".padStart(12)}${"0".padStart(8)}  hiding`, "dim");
  },
  git(arg) {
    if (arg !== "log") return print(`git: '${arg || ""}' is not a git command here. Try git log.`, "err");
    const s = ctx.stats;
    if (!s) return print("git: GitHub is not answering.", "err");
    for (const r of s.log.filter((x) => /^https:\/\/github\.com\/phantomptr\//.test(x.url))) {
      print(`release ${r.tag} (${PROJECTS[r.repo]?.name ?? r.repo})`, "hi");
      print(`Date:   ${new Date(r.at).toLocaleString(ctx.lang)}`);
      link("       ", r.url);
    }
    link("all of them, as a feed", `${location.origin}/feed.xml`);
  },
  curl() {
    print("That one is for your real terminal:");
    print("  curl -L phantomptr.com/hi", "hi");
    print("It has a word for you to bring back here.", "dim");
  },
  man(arg) {
    if (!arg) return print("What manual page do you want? Try man phantomptr.");
    if (!/^phantom/i.test(arg)) return print(`No manual entry for ${arg}. Nobody wrote it down; that is how it is here.`, "err");
    for (const [head, body] of [
      ["NAME", "phantomptr - full stack software engineer, ships open-source tools"],
      ["SYNOPSIS", "phantomptr [--prototype] [--break] [--fix] [--ship] [--repeat]"],
      ["DESCRIPTION", pageText(".bio", "Works until it doesn't.")],
      ["OPTIONS", "--hire   see contact. Full-time, founding engineer, contract, advising."],
      ["BUGS", "Works until it doesn't. Report them on Discord: open discord."],
      ["SEE ALSO", "projects(1), trophies(1), play(6), coffee(1)"],
    ]) {
      print(head, "hi");
      print(`    ${body}`);
    }
  },
  // A real one, as far as a browser can: it asks each site for its front page and times the answer.
  async ping(arg) {
    const all = ["phantomptr.com", ...Object.values(PROJECTS).map((p) => new URL(p.url).host).filter((h) => h.endsWith(".phantomptr.com"))];
    const hosts = arg ? all.filter((h) => h === arg || h.startsWith(`${arg}.`)) : all;
    if (!hosts.length) return print(`ping: ${arg}: not one of mine. Try ${all.map((h) => h.split(".")[0]).join(", ")}.`, "err");
    for (const host of hosts) {
      const start = performance.now();
      try {
        await fetch(`https://${host}/`, { mode: "no-cors", cache: "no-store" });
        print(`reply from ${host}: time=${Math.round(performance.now() - start)} ms`);
      } catch {
        print(`${host}: no reply. Works until it doesn't.`, "err");
      }
      out.scrollTop = out.scrollHeight;
    }
  },
  sound(arg) {
    const mode = (arg || "").toLowerCase();
    if (mode !== "on" && mode !== "off") return print(`sound: ${ctx.sound.get() ? "on" : "off"}. One of on, off.`);
    ctx.sound.set(mode === "on");
    print(mode === "on" ? "Sound on: catching, trophies, the code. Quiet again with sound off." : "Quiet.");
  },
  make(arg) {
    if (arg === "coffee") return COMMANDS.coffee();
    print(`make: *** No rule to make target '${arg || "all"}'. Stop. (There is a rule for coffee.)`, "err");
  },
  ghostsay(arg, all) {
    const text = all.replace(/^\S+\s*/, "") || "boo";
    print(` ${"_".repeat(text.length + 2)}`);
    print(`< ${text} >`);
    print(` ${"-".repeat(text.length + 2)}`);
    for (const line of ["   \\    .-''''-.", "    \\  /  x  x  \\", "       |    v    |", "       |         |", "       |/\\/\\/\\/\\/|"]) print(line, "hi");
  },
  konami() {
    dispatchEvent(new Event("phantomptr:party"));
    print("Cheat code accepted.", "hi");
  },
  fortune() {
    const all = [
      "There are 2 hard problems: naming things, cache invalidation, and off-by-one errors.",
      "A phantom pointer is just an address with commitment issues.",
      "It compiled on the first try. Be afraid.",
      "The agent said it was done. The agent was not done.",
      "Today's workaround is tomorrow's architecture.",
      "null: the gift that keeps on not giving.",
      "You will soon find a bug. It has already found you.",
      "Weeks of coding can save you hours of planning.",
    ];
    print(all[Math.floor(Math.random() * all.length)]);
  },
  ghost() {
    print("It is on the page, not in here. Close the terminal and look around.", "dim");
  },
  sudo(arg, all) {
    ctx.trophies.earn("sudo");
    if (/hire/.test(all)) return COMMANDS.contact();
    print("phantomptr is not in the sudoers file. This incident will be vibe coded.", "err");
  },
  rm() {
    print("rm: refusing. The last time an agent ran that, we had a long talk.", "err");
  },
  vim() {
    print("You are now in vim. Just kidding, you could never leave.", "dim");
  },
  echo: (arg, all) => print(all.replace(/^echo\s*/, "")),
  date: () => print(new Date().toString()),
  pwd: () => print("/home/phantomptr"),
  history: () => history.forEach((h, i) => print(`${String(i + 1).padStart(3)}  ${h}`)),
  clear: () => out.replaceChildren(),
  exit: () => dialog.close(),
};
Object.assign(COMMANDS, { cowsay: COMMANDS.ghostsay, htop: COMMANDS.top, ps: COMMANDS.top, rss: () => link("feed", `${location.origin}/feed.xml`), bug: COMMANDS.daily, hire: COMMANDS.contact, email: COMMANDS.contact, "?": COMMANDS.help, cd: () => print("There is only here."), emacs: COMMANDS.vim, nano: COMMANDS.vim, quit: COMMANDS.exit });

function run(line) {
  print(`$ ${line}`, "cmd");
  const text = line.trim();
  if (!text) return;
  history.push(text);
  at = history.length;
  if (game) return game(text);
  const [cmd, ...args] = text.split(/\s+/);
  if (/^(\*+\w*ptr\w*|deref.*|\*phantomptr)$/i.test(text)) {
    print("Segmentation fault (core dumped)", "err");
    print("You dereferenced a phantom pointer. That is how most of my projects start.", "dim");
    ctx.trophies.earn("segv");
  } else if (Object.hasOwn(COMMANDS, cmd.toLowerCase())) COMMANDS[cmd.toLowerCase()](args[0], text);
  else print(`phantom-sh: command not found: ${cmd}. Try help.`, "err");
}

function build() {
  dialog = document.createElement("dialog");
  dialog.className = "shell";
  dialog.setAttribute("aria-label", "Terminal");
  dialog.innerHTML = `
    <div class="shell-bar"><span>phantomptr@web: ~</span><button type="button" class="shell-x" aria-label="Close">×</button></div>
    <div class="shell-out" role="log" aria-live="polite"></div>
    <form class="shell-line" method="dialog"><label for="shell-in">$</label>
      <input id="shell-in" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="go" /></form>`;
  document.body.append(dialog);
  out = dialog.querySelector(".shell-out");
  input = dialog.querySelector("input");
  dialog.querySelector(".shell-x").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) dialog.close(); // the backdrop
    else if (!getSelection()?.toString() && !e.target.closest("a")) input.focus();
  });
  dialog.querySelector("form").addEventListener("submit", (e) => {
    e.preventDefault();
    const line = input.value;
    input.value = "";
    run(line);
    out.scrollTop = out.scrollHeight;
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      at = Math.max(0, Math.min(history.length, at + (e.key === "ArrowUp" ? -1 : 1)));
      input.value = history[at] ?? "";
    } else if (e.key === "Tab" && input.value.trim()) {
      e.preventDefault();
      const words = input.value.split(/\s+/);
      const pool = words.length === 1 ? Object.keys(COMMANDS) : [...Object.keys(PROJECTS), ...Object.keys(FILES), ...Object.keys(LINKS), ...ctx.langs];
      const hits = pool.filter((w) => w.startsWith(words.at(-1)));
      if (hits.length === 1) input.value = [...words.slice(0, -1), hits[0]].join(" ") + " ";
    } else if (e.key === "l" && e.ctrlKey) {
      e.preventDefault();
      COMMANDS.clear();
    }
  });
  // A trophy earned while the terminal is open is told here (app.js sends it).
  addEventListener("phantomptr:trophy", (e) => {
    print(e.detail === "all" ? "🏆 every trophy that counts. Nothing left to break." : `🏆 trophy: ${ctx.trophies.names[e.detail]}`, "hi");
    out.scrollTop = out.scrollHeight;
  });
  print("phantom-sh 0.3. Type help, or try whoami. There is a new bug every day: daily.", "dim");
}

/** Opens the terminal; `line` is a command to run in it straight away. */
export async function openShell(context, line) {
  ctx = context;
  if (!dialog) build();
  if (!dialog.open) dialog.showModal();
  input.focus();
  await ctx.trophies.earn("shell");
  if (line) run(line);
  out.scrollTop = out.scrollHeight;
}
