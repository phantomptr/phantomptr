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
export const TROPHY_HOW = {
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
  stack: "Stack twelve calls in Call Stack.",
  flight: "Score fifteen in Phantom Flight.",
  memory: "Find every pair in Free Memory.",
  real: "Check a real download on the tools page.",
  streak: "Take the daily bug seven days in a row. A bonus: it takes a week.",
};
/** The words that open a trophy from somewhere else: the page's source, and the curl card. */
const KNOCKS = { "0xc0ffee": "source", "0x5eb0ff": "curl" };

let dialog, out, input, label, tray, title, status, ctx;
// A running "play" or "daily": it gets each line first, and answers false to a word it does not
// know, which is then a command like any other. The prompt and the bar say which game it is.
let game = null;
// The buttons above the prompt: [what it says, what it types, "act" when it stands out, its name
// when read out loud]. Nobody should have to know a
// word: a game has its own (choices), some commands offer what comes next, and else it is this.
const menu = () => {
  const w = ctx.words;
  return [
    [w.me, "whoami"],
    [w.projects, "projects"],
    [w.numbers, "stats"],
    [w.daily, "daily"],
    [w.play, "play"],
    [w.contact, "contact"],
    [w.all, "help"],
  ];
};
let next = null;
const setGame = (g) => {
  game = g;
  label.textContent = g?.prompt ?? "$";
  title.textContent = g?.title ?? "phantomptr@web: ~";
};
function drawTray() {
  status.hidden = !game;
  status.textContent = game?.status() ?? "";
  tray.replaceChildren(...(game?.choices() ?? next ?? menu()).map(([text, line, kind, name]) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = text;
    b.dir = "auto";
    if (kind) b.className = kind;
    if (name) b.setAttribute("aria-label", name);
    b.addEventListener("click", (e) => press(line, e));
    return b;
  }));
}
/** A finger gets no keyboard popping up over the terminal; a mouse or a key can go on typing. */
const focusInput = () => matchMedia("(pointer: coarse)").matches || input.focus();
async function press(line, e) {
  await run(line);
  if (e.detail === 0) input.focus(); // pressed with a key: the button is gone, so stay close
  else focusInput();
}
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
/** A command inside the text that can be pressed. One that wants a word is put in the input. */
function pressable(parent, cmd, wants) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "cmd-link";
  b.textContent = cmd;
  b.addEventListener("click", (e) => {
    if (!wants) return press(cmd, e);
    input.value = `${cmd} `;
    input.focus();
  });
  parent.append(b);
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
  "arcade.txt": () => link("six small games", `${location.origin}/play`),
  "tools.txt": () => link("small things that answer one question", `${location.origin}/tools`),
  "notes.txt": () => link("short posts", `${location.origin}/notes`),
  ".env": () => print("TOKENS=∞   # nice try", "dim"),
};

const COMMANDS = {
  help() {
    print("Press a command, or type it.");
    for (const [head, rows] of [
      ["Get to know me", [["whoami", "", "who I am"], ["projects", "", "what I have built"], ["stats", "", "stars, downloads, releases"], ["contact", "", "hire me, or say hi"], ["coffee", "", "support the projects"]]],
      ["Play", [["daily", "", "find the wrong line, one bug a day"], ["play", "", "a small adventure"], ["trophies", "", "what is hidden on this site"], ["fortune", "", "wisdom from the trenches"]]],
      ["Look around", [["open", "<project>", "open a project's site"], ["ls", "", "list the files here"], ["cat", "<file>", "read one of them"], ["top", "", "the projects, by the numbers"], ["git log", "", "the latest releases"], ["ping", "", "are the sites up?"], ["curl", "", "this site in your own terminal"], ["neofetch", "", "because every terminal has one"]]],
      ["Settings", [["lang", "<code>", "another language, like: lang de"], ["theme", "<mode>", "dark, light or system"], ["sound", "<on|off>", "sounds, off unless you ask"], ["clear", "", "empty the screen"], ["exit", "", "close the terminal"]]],
    ]) {
      print(head, "hi");
      for (const [cmd, wants, what] of rows) {
        const [left, right] = [document.createElement("span"), document.createElement("span")];
        pressable(left, cmd, wants);
        if (wants) left.append(` ${wants}`);
        right.textContent = what;
        print("", "row").append(left, right);
      }
    }
    print("A few more are not listed. You will find them.", "dim");
  },
  whoami() {
    print("phantomptr");
    FILES["about.txt"]();
  },
  projects() {
    for (const [id, p] of Object.entries(PROJECTS)) {
      print(`${p.name}`, "hi");
      print(pageText(`[data-i18n="${p.text}"]`, ""));
      pressable(print("  "), `open ${id}`);
    }
    next = [...Object.entries(PROJECTS).map(([id, p]) => [`Open ${p.name}`, `open ${id}`]), ["Back", "menu"]];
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
      setGame(startQuest({ print, win: () => ctx.trophies.earn("quest"), over: () => (setGame(null), (next = [[ctx.words.again, "play", "act"], ...menu().filter(([, l]) => l !== "play")])) }));
    } catch {
      print("play: the heap is not answering.", "err");
    }
  },
  async daily() {
    try {
      const { startDaily } = await import("/daily.js");
      setGame(startDaily({ print, earn: (id) => ctx.trophies.earn(id), over: () => setGame(null) }));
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

/** The command that was probably meant: one or two letters away, swapped ones included. */
function near(word) {
  const far = (a, b) => {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
    for (let j = 0; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) {
      for (let j = 1; j <= b.length; j++) {
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] !== b[j - 1]));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
    return d[a.length][b.length];
  };
  const [best] = Object.keys(COMMANDS).map((c) => [far(word, c), c]).sort((a, b) => a[0] - b[0]);
  return best[0] <= (word.length > 4 ? 2 : 1) ? best[1] : null;
}

/** Runs a line, shows it from its first line on, and draws the buttons for what can come next. */
async function run(line) {
  next = null;
  if (line !== "menu") {
    const asked = print(`${label.textContent} ${line}`, "cmd");
    await answer(line);
    out.scrollTop += asked.getBoundingClientRect().top - out.getBoundingClientRect().top - 8;
  }
  drawTray();
}
function answer(line) {
  const text = line.trim();
  if (!text) return;
  history.push(text);
  at = history.length;
  if (game && game(text) !== false) return;
  const [cmd, ...args] = text.split(/\s+/);
  if (/^(\*+\w*ptr\w*|deref.*|\*phantomptr)$/i.test(text)) {
    print("Segmentation fault (core dumped)", "err");
    print("You dereferenced a phantom pointer. That is how most of my projects start.", "dim");
    ctx.trophies.earn("segv");
  } else if (Object.hasOwn(COMMANDS, cmd.toLowerCase())) return COMMANDS[cmd.toLowerCase()](args[0], text);
  else if (game) print(game.unknown, "err");
  else {
    print(`There is no command called ${cmd}.`, "err");
    const meant = near(cmd.toLowerCase());
    if (meant) pressable(print("Did you mean "), meant);
    else print("Use the buttons below, or type help to see everything.", "dim");
  }
}

function build() {
  dialog = document.createElement("dialog");
  dialog.className = "shell";
  dialog.setAttribute("aria-label", "Terminal");
  dialog.tabIndex = -1;
  dialog.innerHTML = `
    <div class="shell-bar"><span class="shell-title">phantomptr@web: ~</span><button type="button" class="shell-x" aria-label="Close">×</button></div>
    <div class="shell-status" hidden></div>
    <div class="shell-out" role="log" aria-live="polite" tabindex="0" aria-label="Output"></div>
    <div class="shell-tray" role="group" aria-label="What you can do"></div>
    <form class="shell-line" method="dialog"><label for="shell-in">$</label>
      <input id="shell-in" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="go" /></form>`;
  document.body.append(dialog);
  out = dialog.querySelector(".shell-out");
  input = dialog.querySelector("input");
  label = dialog.querySelector("label");
  tray = dialog.querySelector(".shell-tray");
  title = dialog.querySelector(".shell-title");
  status = dialog.querySelector(".shell-status");
  dialog.querySelector(".shell-x").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) dialog.close(); // the backdrop
    else if (!getSelection()?.toString() && !e.target.closest("a, button")) input.focus();
  });
  dialog.querySelector("form").addEventListener("submit", (e) => {
    e.preventDefault();
    const line = input.value;
    input.value = "";
    run(line);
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
    print(e.detail === "all" ? "🏆 every trophy that counts. Nothing left to break." : `🏆 You found a trophy: ${ctx.trophies.names[e.detail]} (${TROPHY_HOW[e.detail]})`, "hi");
    out.scrollTop = out.scrollHeight;
  });
  print(ctx.words.hi, "hi").dir = "auto";
  print(ctx.words.how).dir = "auto";
  input.placeholder = ctx.words.type;
  drawTray();
}

/** Opens the terminal; `line` is a command to run in it straight away. */
export async function openShell(context, line) {
  ctx = context;
  if (!dialog) build();
  if (!dialog.open) dialog.showModal();
  if (matchMedia("(pointer: coarse)").matches) dialog.focus(); // no keyboard over it yet
  else input.focus();
  await ctx.trophies.earn("shell");
  if (line) await run(line);
}
