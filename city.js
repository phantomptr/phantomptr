// The city at the top of the homepage: one tower a day, one floor for every release, its windows
// in the color of the project. By day or by night, as the page is light or dark; the sun or the
// moon changes that. Point at a window and it says which release it is; press, and it opens.
// Loaded by app.js. The data is data/releases.json (scripts/stats.mjs writes it once a day).
const DAY = 1440; // minutes
const COLORS = {
  night: { ps5upload: "#5eb0ff", ps4upload: "#a99bff", ns2bench: "#ff7d86", ns2upload: "#b6e35a", ps5term: "#5eead4", ava1: "#ffc65c" },
  day: { ps5upload: "#1a7fe8", ps4upload: "#6a5be0", ns2bench: "#e5404e", ns2upload: "#5a8f00", ps5term: "#0d9c8a", ava1: "#e0930a" },
};
/** The same "random" number for the same seed, so the city is the same at every visit. */
const hash = (n) => {
  const x = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
};

export function startCity({ data, box, canvas, tip, names, say, still, winter, fireworks, onOpen }) {
  // Two pictures: the houses, drawn again only when something about them changes, and over them
  // what moves (stars, snow, the light on the newest roof), which is cheap.
  const g = canvas.getContext("2d");
  const sky = document.createElement("canvas");
  sky.setAttribute("aria-hidden", "true");
  canvas.after(sky);
  const s = sky.getContext("2d");
  const { projects, releases } = data;
  const first = Math.floor(releases[0][0] / DAY);
  const last = Math.max(Math.floor(Date.now() / 60e3 / DAY), Math.floor(releases.at(-1)[0] / DAY));
  const days = Array.from({ length: last - first + 1 }, () => []);
  for (const r of releases) days[Math.floor(r[0] / DAY) - first].push(r);

  let W, H, col, floor, ground, shown, from, night, dpr;
  let towers; // every tower, drawn once
  let built = 1; // how much of the year stands yet, 0 to 1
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
    sky.width = W; // snow and stars need no sharper picture than this, and it is drawn often
    sky.height = H;
    ground = H - parseFloat(getComputedStyle(box).getPropertyValue("--ground"));
    shown = Math.min(days.length, Math.floor(W / 8));
    from = days.length - shown;
    col = Math.min(26, W / shown);
    const tallest = Math.max(...days.slice(from).map((d) => d.length));
    const room = parseFloat(getComputedStyle(box).getPropertyValue("--tall"));
    floor = Math.max(7, Math.min(19, Math.floor((room - 24) / tallest)));
    // The page says whether it is light or dark by the color of the city's words.
    night = parseInt(getComputedStyle(box).color.match(/\d+/)[0], 10) > 128;
    stars = night ? Array.from({ length: Math.round((W * H) / 12000) }, (_, i) => [hash(i) * W, hash(i + 999) * (ground - 60), 0.4 + hash(i + 50) * 1.1, hash(i + 7) * 6.3]) : [];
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

  function tower(c, d) {
    const list = days[d];
    const n = list.length;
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
        c.fillRect(a, b, ww, Math.max(2, hh));
      });
      c.globalAlpha = 1;
    }
    if (n > 6) {
      // The tall ones have a mast, with a light on it.
      c.fillStyle = night ? "#23245c" : "#8ea9dc";
      c.fillRect(x + w / 2 - 0.75, top - 17, 1.5, 14);
    }
    if (winter) {
      c.fillStyle = "#fff";
      c.beginPath();
      c.roundRect(x - 1, top - 6, w + 2, 4.5, 2.5);
      c.fill();
    }
  }

  function paint() {
    towers = document.createElement("canvas");
    towers.width = canvas.width;
    towers.height = canvas.height;
    const c = towers.getContext("2d");
    c.scale(dpr, dpr);
    for (let d = from; d < days.length; d++) tower(c, d);
  }

  /** The houses. While the year is being built each tower is as far out of the ground as it got. */
  function houses() {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    far(g);
    if (built >= 1) g.drawImage(towers, 0, 0, W, H);
    else {
      for (let d = from; d < days.length; d++) {
        const part = Math.min(1, Math.max(0, built * 1.6 - (0.6 * (d - from)) / shown));
        const tall = days[d].length * floor + 20;
        const h = tall * part;
        if (h < 1) continue;
        const x = left(d) - 1;
        g.drawImage(towers, x * dpr, (ground - tall) * dpr, (col + 1) * dpr, h * dpr, x, ground - h, col + 1, h);
      }
    }
    if (!lit) return;
    const [d, f] = lit;
    const color = palette()[projects[days[d][f][1]]];
    g.save();
    g.shadowColor = color;
    g.shadowBlur = 16;
    g.fillStyle = night ? "#fff" : color;
    for (const [a, b, w, h] of windowsOf(d, f)) g.fillRect(a - 1, b - 1, w + 2, Math.max(2, h) + 2);
    g.restore();
  }

  const flakes = winter ? Array.from({ length: 70 }, (_, i) => [hash(i), hash(i + 200), 0.6 + hash(i + 400) * 1.6, 0.4 + hash(i + 600)]) : [];
  /** One rocket after another: it climbs for a third of its time, then opens and falls. */
  function rocket(at, k) {
    const n = Math.floor(at) * 3 + k;
    const p = at % 1;
    const colors = Object.values(palette());
    const x = (W < 760 ? 0.1 + hash(n + 70) * 0.8 : 0.5 + hash(n + 70) * 0.45) * W; // not behind the words
    const y = ground * (0.16 + hash(n + 90) * 0.34);
    s.fillStyle = s.strokeStyle = colors[Math.floor(hash(n + 30) * colors.length)];
    if (p < 0.3) {
      s.globalAlpha = 0.9;
      s.fillRect(x - 1, ground - (ground - y) * Math.sin((p / 0.3) * (Math.PI / 2)), 2, 9);
      return;
    }
    const q = (p - 0.3) / 0.7;
    const wide = Math.min(1, 0.45 + W / 2200) * (90 + hash(n + 50) * 70);
    const reach = (to) => wide * (1 - (1 - Math.max(0, to)) ** 3);
    s.lineWidth = 2.6;
    s.lineCap = "round";
    s.globalAlpha = Math.min(1, (1 - q) * 1.7);
    s.beginPath();
    for (let i = 0; i < 48; i++) {
      const a = (i / 24) * Math.PI * 2 + (i < 24 ? 0 : 0.13);
      const ring = i < 24 ? 1 : 0.55;
      const fall = 60 * q * q;
      s.moveTo(x + Math.cos(a) * reach(q - 0.16) * ring, y + Math.sin(a) * reach(q - 0.16) * ring + fall * 0.7);
      s.lineTo(x + Math.cos(a) * reach(q) * ring, y + Math.sin(a) * reach(q) * ring + fall);
    }
    s.stroke();
  }

  function frame(t) {
    s.clearRect(0, 0, W, H);
    s.fillStyle = "#fff";
    for (const [x, y, r, p] of stars) {
      s.globalAlpha = still ? 0.7 : 0.35 + 0.45 * Math.abs(Math.sin(t / 1900 + p));
      s.fillRect(x, y, r, r);
    }
    for (const [x, y, r, v] of flakes) {
      const yy = ((y + (still ? 0 : t * v * 0.00004)) % 1) * ground;
      s.globalAlpha = night ? 0.8 : 0.95;
      s.beginPath();
      s.arc(((x + Math.sin(t / 3000 + y * 9) * 0.01 + 1) % 1) * W, yy, r, 0, 7);
      s.fill();
    }
    if (fireworks) for (const k of [0, 1, 2]) rocket(t / 2700 + k / 3 + 0.2, k);
    // The newest release has a light on the roof.
    const d = days.findLastIndex((list) => list.length);
    s.fillStyle = "#ff6b68";
    s.globalAlpha = built < 1 ? 0 : still ? 0.9 : 0.67 + 0.33 * Math.sin(t / 420);
    s.beginPath();
    s.arc(left(d) + col / 2, ground - days[d].length * floor - 9, 2.4, 0, 7);
    s.fill();
    s.globalAlpha = 1;
    if (Math.abs(leanTo - lean) > 0.01) {
      lean += (leanTo - lean) * 0.12;
      houses();
    }
  }

  // It moves while it can be seen and somebody is there: after half a minute without a sign of
  // life it rests, and a move wakes it. Not at all for who wants things to hold still. A timer,
  // not every frame of the screen: a phone has better things to do.
  const phone = matchMedia("(pointer: coarse)").matches;
  let seen = false;
  let timer = 0;
  let alive = performance.now();
  const loop = () => {
    timer = 0;
    const now = performance.now();
    if (!seen || document.hidden || now - alive > 30e3) return;
    frame(now);
    timer = setTimeout(loop, phone ? 90 : 50);
  };
  const wake = () => {
    alive = performance.now();
    if (still) return void frame(0);
    if (!timer) loop();
  };
  for (const sign of ["pointermove", "pointerdown", "scroll", "keydown"]) addEventListener(sign, wake, { passive: true });
  new IntersectionObserver(([e]) => {
    seen = e.isIntersecting;
    wake();
  }).observe(box);
  document.addEventListener("visibilitychange", wake);

  const again = () => {
    lit = null;
    tip.hidden = true;
    measure();
    houses();
    if (still) frame(0);
  };
  new ResizeObserver(() => (box.clientWidth !== W || box.clientHeight !== H) && again()).observe(box);
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", again);
  addEventListener("phantomptr:scheme", again);

  measure();
  if (still) {
    houses();
    frame(0);
  } else {
    // The one entrance on the page: the year builds itself, day by day.
    built = 0;
    let start;
    const build = (t) => {
      start ??= t;
      built = Math.min(1, (t - start) / 1500);
      houses();
      if (built < 1) requestAnimationFrame(build);
    };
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
    houses();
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
