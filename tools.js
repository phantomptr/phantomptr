// The tools (/tools). How long a transfer takes; whether a downloaded file is the real one (its
// SHA-256 against the ones GitHub keeps for every release file: only the hash's project is asked
// for, the file itself stays here); and whether the sites answer right now. Loaded by app.js.
const $ = (id) => document.getElementById(id);

export function startTools({ words: w, lang, projects, ago, earn }) {
  // ── How long will it take ──
  const [size, speed] = [$("time-size"), $("time-speed")];
  const num = new Intl.NumberFormat(lang, { maximumFractionDigits: 0 });
  const unit = (n, u) => new Intl.NumberFormat(lang, { style: "unit", unit: u, unitDisplay: "long", maximumFractionDigits: 0 }).format(n);
  const long = (s) => {
    if (s < 90) return unit(Math.max(1, Math.round(s)), "second");
    const m = Math.round(s / 60);
    if (m < 60) return unit(m, "minute");
    return `${unit(Math.floor(m / 60), "hour")} ${m % 60 ? unit(m % 60, "minute") : ""}`.trim();
  };
  const GB = [1, 2, 5, 10, 20, 30, 40, 50, 60, 80, 100, 120, 150, 200, 300, 500, 1000];
  const presets = [...document.querySelectorAll("[data-speed]")];
  const count = () => {
    const gb = GB[size.value];
    const mb = Number(speed.value);
    const secs = (gb * 1000) / mb;
    $("time-size-now").textContent = `${num.format(gb)} GB`;
    $("time-speed-now").textContent = `${num.format(mb)} MB/s`;
    $("time-answer").textContent = long(secs);
    $("time-resume").textContent = w.resume.replace("{time}", long(secs * 0.7));
    for (const b of presets) {
      const takes = (gb * 1000) / b.dataset.speed;
      b.setAttribute("aria-pressed", String(b.dataset.speed === speed.value));
      b.querySelector("b").textContent = long(takes);
      b.querySelector("rect").style.width = `${(100 * 11) / b.dataset.speed}%`; // against the slowest
    }
  };
  size.max = GB.length - 1;
  size.value = GB.indexOf(50);
  for (const el of [size, speed]) el.addEventListener("input", count);
  presets.forEach((b) =>
    b.addEventListener("click", () => {
      speed.value = b.dataset.speed;
      count();
    }),
  );
  count();

  // ── Is this file the real one ──
  const [drop, pick, out] = [$("file-drop"), $("file-pick"), $("file-answer")];
  const tell = (kind, text, link) => {
    out.className = `file-answer ${kind}`;
    const say = document.createElement("span");
    say.textContent = text;
    out.replaceChildren(say);
    // The ghost has seen the file too, and it shows.
    const face = { yes: "ok", no: "bug" }[kind];
    if (face) {
      const ghost = new Image(34, 45);
      ghost.src = `/assets/ghost-${face}.svg`;
      ghost.alt = "";
      out.prepend(ghost);
    }
    if (!link) return;
    const a = document.createElement("a");
    a.href = link;
    a.textContent = w.release;
    say.append(" ", a);
  };
  const api = async (path) => {
    const res = await fetch(`https://api.github.com/repos/phantomptr/${path}`, { headers: { Accept: "application/vnd.github+json" } });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(String(res.status));
    return res.json();
  };
  let turn = 0;
  const check = async (file) => {
    const mine = ++turn;
    if (file.size > 1.5e9) return tell("unsure", w.big);
    tell("busy", w.checking);
    try {
      const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
      const sum = `sha256:${[...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
      // The name says where to look first; a renamed file is looked for in every project.
      const id = Object.keys(projects).find((p) => file.name.toLowerCase().includes(p));
      const version = file.name.match(/\d+\.\d+\.\d+/)?.[0];
      const found = (releases) => {
        for (const r of releases) for (const a of r?.assets ?? []) if (a.digest === sum) return [r, a];
      };
      let hit;
      if (id && version) hit = found(await Promise.all([api(`${id}/releases/tags/v${version}`), api(`${id}/releases/tags/${version}`)]));
      if (!hit) hit = found((await Promise.all((id ? [id] : Object.keys(projects)).map((p) => api(`${p}/releases?per_page=30`)))).flat());
      if (mine !== turn) return;
      if (hit) {
        const [r, a] = hit;
        const app = projects[r.html_url.split("/")[4]];
        tell("yes", w.real.replace("{file}", a.name).replace("{app}", app).replace("{tag}", r.tag_name).replace("{when}", ago(new Date(r.published_at))), r.html_url);
        earn();
      } else tell("no", w.fake);
    } catch {
      if (mine === turn) tell("unsure", w.failed);
    }
  };
  pick.addEventListener("change", () => pick.files[0] && check(pick.files[0]));
  for (const type of ["dragover", "dragenter"])
    drop.addEventListener(type, (e) => {
      e.preventDefault();
      drop.classList.add("over");
    });
  for (const type of ["dragleave", "drop"]) drop.addEventListener(type, () => drop.classList.remove("over"));
  drop.addEventListener("drop", (e) => {
    e.preventDefault();
    if (e.dataTransfer.files[0]) check(e.dataTransfer.files[0]);
  });

  // ── Are the sites up ──
  const rows = [...document.querySelectorAll("#up-list li")];
  const ask = () =>
    rows.forEach(async (li) => {
      const say = li.querySelector("span");
      li.className = "";
      say.textContent = "…";
      const from = performance.now();
      try {
        await fetch(`https://${li.dataset.host}/`, { mode: "no-cors", cache: "no-store", signal: AbortSignal.timeout(9000) });
        li.className = "yes";
        say.textContent = w.answers.replace("{ms}", num.format(performance.now() - from));
      } catch {
        li.className = "no";
        say.textContent = w.silent;
      }
    });
  $("up-again").addEventListener("click", ask);
  ask();
}
