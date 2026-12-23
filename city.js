// The city at the top of the homepage: one tower a day, one floor for every release, its windows
// in the color of the project. By day or by night, as the page is light or dark; the sun or the
// moon changes that. Point at a window and it says which release it is; press, and it opens.
// Loaded by app.js. The data is data/releases.json (scripts/stats.mjs writes it once a day).
const DAY = 1440; // minutes
const COLORS = {
  night: { ps5upload: "#5eb0ff", ps4upload: "#a99bff", ns2bench: "#ff7d86", ps5term: "#5eead4", ava1: "#ffc65c" },
  day: { ps5upload: "#1a7fe8", ps4upload: "#6a5be0", ns2bench: "#e5404e", ps5term: "#0d9c8a", ava1: "#e0930a" },
};
/** The same "random" number for the same seed, so the city is the same at every visit. */
const hash = (n) => {
  const x = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
};

export function startCity({ data, box, canvas, tip, names, say, still, winter, onOpen }) {
  const g = canvas.getContext("2d");
  const { projects, releases } = data;
  const first = Math.floor(releases[0][0] / DAY);
  const last = Math.max(Math.floor(Date.now() / 60e3 / DAY), Math.floor(releases.at(-1)[0] / DAY));
  const days = Array.from({ length: last - first + 1 }, () => []);
  for (const r of releases) days[Math.floor(r[0] / DAY) - first].push(r);

  let W, H, col, floor, ground, shown, from, night, dpr;
  let still_; // the city without what moves, drawn once
  let stars = [];
  let lit = null; // the release under the pointer: [day, floor]
  let lean = 0; // how far the far hills follow the pointer
  let leanTo = 0;

  const palette = () => COLORS[night ? "night" : "day"];
  const left = (d) => (d - from) * col + (W - shown * col) / 2;

  function measure() {
    W = box.clientWidth;
    H = box.clientHeight;
    dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ground = H - parseFloat(getComputedStyle(box).getPropertyValue("--ground"));
    shown = Math.min(days.length, Math.floor(W / 8));
    from = days.length - shown;
    col = Math.min(26, W / shown);
    const tallest = Math.max(...days.slice(from).map((d) => d.length));
    const room = parseFloat(getComputedStyle(box).getPropertyValue("--tall"));
    floor = Math.max(7, Math.min(19, Math.floor((room - 24) / tallest)));
    // The page says whether it is light or dark by the color of the city's words.
    night = parseInt(getComputedStyle(box).color.match(/\d+/)[0], 10) > 128;
    stars = night ? Array.from({ length: Math.round((W * H) / 9000) }, (_, i) => [hash(i) * W, hash(i + 999) * (ground - 60), 0.4 + hash(i + 50) * 1.1, hash(i + 7) * 6.3]) : [];
    paint();
  }

  /** The hills and the houses behind: only shapes, no data. */
  function far(c) {
    for (const [layer, tall, tone] of [[0, 0.62, night ? "#1c1b4a" : "#c3d5f5"], [1, 0.42, night ? "#171640" : "#aec5ee"]]) {
      c.fillStyle = tone;
      const w = layer ? 34 : 52;
      for (let i = -2; i * w < W + 80; i++) {
        const h = (0.35 + hash(i * 3 + layer * 71) * 0.65) * floor * 14 * tall;
        const x = i * w + lean * (layer ? 10 : 5);
        c.fillRect(x, ground - h, w - 3 + layer, h);
        if (hash(i + layer * 13) > 0.72) c.fillRect(x + w / 2 - 1, ground - h - 14, 2, 14);
      }
    }
  }

  function windowsOf(d, f) {
    const x = left(d) + 1;
    const w = col - 2;
    const y = ground - (f + 1) * floor;
    const two = w >= 11;
    const ww = two ? (w - 7) / 2 : Math.max(2, w - 4);
    const xs = two ? [x + 2.5, x + w - 2.5 - ww] : [x + (w - ww) / 2];
    return xs.map((wx) => [wx, y + 2, ww, floor - 4.5]);
  }

  function tower(c, d, upTo = Infinity) {
    const list = days[d];
    const n = Math.min(list.length, upTo);
    if (!n) return;
    const x = left(d) + 1;
    const w = col - 2;
    const top = ground - n * floor;
    c.fillStyle = night ? "#0c0d2b" : "#f7faff";
    c.fillRect(x, top - 3, w, n * floor + 3);
    c.fillStyle = night ? "#23245c" : "#8ea9dc";
    c.fillRect(x, top - 3, w, 1.5);
    if (!night) c.fillRect(x + w - 1, top - 3, 1, n * floor + 3);
    for (let f = 0; f < n; f++) {
      c.fillStyle = palette()[projects[list[f][1]]];
      windowsOf(d, f).forEach(([a, b, ww, hh], k) => {
        c.globalAlpha = night ? 0.62 + hash(d * 31 + f * 7 + k) * 0.38 : 0.85;
        c.beginPath();
        c.roundRect(a, b, ww, Math.max(2, hh), 1);
        c.fill();
      });
      c.globalAlpha = 1;
    }
    if (n === list.length && n > 6) {
      // The tall ones have a mast, with a light on it.
      c.fillStyle = night ? "#23245c" : "#8ea9dc";
      c.fillRect(x + w / 2 - 0.75, top - 17, 1.5, 14);
    }
    if (winter && n === list.length) {
      c.fillStyle = "#fff";
      c.beginPath();
      c.roundRect(x - 1, top - 6, w + 2, 4.5, 2.5);
      c.fill();
    }
  }

  function paint(built = Infinity) {
    still_ = document.createElement("canvas");
    still_.width = canvas.width;
    still_.height = canvas.height;
    const c = still_.getContext("2d");
    c.scale(dpr, dpr);
    for (let d = from; d < days.length; d++) tower(c, d, Math.max(0, built - (d - from) * 0.35));
  }

  const flakes = winter ? Array.from({ length: 70 }, (_, i) => [hash(i), hash(i + 200), 0.6 + hash(i + 400) * 1.6, 0.4 + hash(i + 600)]) : [];
  function frame(t) {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    for (const [x, y, r, p] of stars) {
      g.globalAlpha = still ? 0.7 : 0.35 + 0.45 * Math.abs(Math.sin(t / 1900 + p));
      g.fillStyle = "#fff";
      g.fillRect(x, y, r, r);
    }
    g.globalAlpha = 1;
    lean += (leanTo - lean) * 0.06;
    far(g);
    g.drawImage(still_, 0, 0, W, H);
    // The newest release has a light on the roof.
    for (let d = days.length - 1; d >= from; d--) {
      if (!days[d].length) continue;
      const pulse = still ? 0.8 : 0.5 + 0.5 * Math.sin(t / 420);
      g.fillStyle = "#ff6b68";
      g.globalAlpha = 0.35 + pulse * 0.65;
      g.beginPath();
      g.arc(left(d) + col / 2, ground - days[d].length * floor - 9, 2.4, 0, 7);
      g.fill();
      g.globalAlpha = 1;
      break;
    }
    if (lit) {
      const [d, f] = lit;
      const color = palette()[projects[days[d][f][1]]];
      g.save();
      g.shadowColor = color;
      g.shadowBlur = 16;
      g.fillStyle = night ? "#fff" : color;
      for (const [a, b, w, h] of windowsOf(d, f)) g.fillRect(a - 1, b - 1, w + 2, Math.max(2, h) + 2);
      g.restore();
    }
    g.fillStyle = "#fff";
    for (const [x, y, r, v] of flakes) {
      const yy = ((y + (still ? 0 : t * v * 0.00004)) % 1) * ground;
      g.globalAlpha = night ? 0.8 : 0.95;
      g.beginPath();
      g.arc(((x + Math.sin(t / 3000 + y * 9) * 0.01 + 1) % 1) * W, yy, r, 0, 7);
      g.fill();
    }
    g.globalAlpha = 1;
  }

  // It draws while it can be seen, thirty times a second; once, for who wants things to hold still.
  let seen = false;
  let going = false;
  let before = 0;
  const loop = (t) => {
    if (!seen || document.hidden) return void (going = false);
    requestAnimationFrame(loop);
    if (t - before < 32) return;
    before = t;
    frame(t);
  };
  const wake = () => {
    if (still) return void frame(0);
    if (going || !seen || document.hidden) return;
    going = true;
    requestAnimationFrame(loop);
  };
  new IntersectionObserver(([e]) => {
    seen = e.isIntersecting;
    wake();
  }).observe(box);
  document.addEventListener("visibilitychange", wake);

  const again = () => {
    lit = null;
    tip.hidden = true;
    measure();
    if (still) frame(0);
  };
  new ResizeObserver(() => (box.clientWidth !== W || box.clientHeight !== H) && again()).observe(box);
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", again);
  addEventListener("phantomptr:scheme", again);

  measure();
  if (still) frame(0);
  else {
    // The one entrance on the page: the year builds itself, day by day.
    const start = performance.now();
    const all = shown * 0.35 + 16;
    const build = (t) => {
      const p = Math.min(1, (t - start) / 1700);
      paint(p < 1 ? all * p : Infinity);
      if (p < 1) requestAnimationFrame(build);
    };
    paint(0);
    requestAnimationFrame(build);
  }

  // ── Pointing ──
  const hero = box.parentElement;
  const at = (e) => {
    const r = canvas.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    const d = Math.floor((x - (W - shown * col) / 2) / col) + from;
    const f = Math.floor((ground - y) / floor);
    return days[d]?.[f] && d >= from ? [d, f] : null;
  };
  const urlOf = ([, p, tag]) => `https://github.com/phantomptr/${projects[p]}/releases/tag/${encodeURIComponent(tag)}`;
  const show = (hit) => {
    if (hit?.join() === lit?.join()) return;
    lit = hit;
    hero.style.cursor = hit ? "pointer" : "";
    tip.hidden = !hit;
    if (hit) {
      const r = days[hit[0]][hit[1]];
      tip.textContent = say(names[projects[r[1]]], r[2], new Date(r[0] * 60e3));
      tip.href = urlOf(r);
      const half = tip.offsetWidth / 2 + 8;
      tip.style.left = `${Math.max(half, Math.min(W - half, left(hit[0]) + col / 2))}px`;
      tip.style.top = `${ground - (hit[1] + 1) * floor - 12}px`;
    }
    if (still) frame(0);
  };
  const other = (e) => e.target.closest("a, button, select, input");
  hero.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    leanTo = -(e.clientX / innerWidth - 0.5) * 2;
    if (e.target !== tip) show(other(e) ? null : at(e));
  });
  hero.addEventListener("pointerleave", () => show(null));
  hero.addEventListener("click", (e) => {
    if (other(e)) return;
    const hit = at(e);
    show(hit);
    if (!hit) return;
    onOpen();
    // A finger has to see what it is on first: the label it brings up is the link.
    if (e.pointerType === "mouse") window.open(tip.href, "_blank", "noopener");
  });
}
