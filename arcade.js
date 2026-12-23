// The arcade (/play): three small games in one window. Call Stack (drop each call on the one
// below), Phantom Flight (hold to fly through the city) and Free Memory (find the pairs). They
// are played with one finger, a mouse, a key or a controller's bottom button. Best scores stay in
// this browser. Loaded by app.js on that page.
import { boards, merge, myName, nameOf, otherName, send, ticketFor } from "/scores.js";

const GHOST = new Path2D("M136 250C136 160 190 104 256 104s120 56 120 146v160q-20 30-40 0t-40 0-40 0-40 0-40 0-40 0Z");
const EYES = new Path2D("M212 228v48m-21-36 42 24m-42 0 42-24M300 228v48m-21-36 42 24m-42 0 42-24");
const W = 360; // every game is drawn 360 wide, and as tall as the window allows
let ticket = null; // a promise of the one this game started with
let top = null; // the shared boards, as last seen
let ctx, dialog, stage, canvas, g, H, scale, panel, scoreEl, hint, titleEl, game, raf;

const best = {
  key: (id) => `phantomptr.site.best.${id}`,
  get(id) {
    try {
      return Number(localStorage.getItem(this.key(id))) || null;
    } catch {
      return null;
    }
  },
  /** Keeps a score if it beats the last one. Says whether it did. */
  put(id, n, lower) {
    const was = this.get(id);
    if (!n || (was && (lower ? n >= was : n <= was))) return false;
    try {
      localStorage.setItem(this.key(id), String(n));
    } catch {
      /* private mode: not kept */
    }
    return true;
  },
};

function ghost(x, y, size, tilt = 0) {
  g.save();
  g.translate(x, y);
  g.rotate(tilt);
  g.scale(size / 240, size / 240);
  g.translate(-256, -270);
  const fill = g.createLinearGradient(136, 104, 376, 424);
  fill.addColorStop(0, "#5eb0ff");
  fill.addColorStop(0.55, "#8a7dff");
  fill.addColorStop(1, "#ff6b68");
  g.fillStyle = fill;
  g.fill(GHOST);
  g.strokeStyle = "#0b1120";
  g.lineWidth = 17;
  g.lineCap = "round";
  g.stroke(EYES);
  g.restore();
}
function sky(top, low) {
  const s = g.createLinearGradient(0, 0, 0, H);
  s.addColorStop(0, top);
  s.addColorStop(1, low);
  g.fillStyle = s;
  g.fillRect(0, 0, W, H);
  g.fillStyle = "#fff";
  for (let i = 0; i < 46; i++) {
    g.globalAlpha = 0.2 + ((i * 37) % 60) / 100;
    g.fillRect((i * 97.3) % W, (i * 61.7) % (H * 0.85), 1.4, 1.4);
  }
  g.globalAlpha = 1;
}

// ── Call Stack ─────────────────────────────────────────────────────────────
const CALLS = ["main()", "init()", "load()", "parse()", "render()", "retry()", "sync()", "hash()", "open()", "read()", "write()", "sleep()", "wake()", "ghost()", "malloc()", "free()", "why()", "todo()", "fixme()", "oops()"];
function stack(done) {
  const h = 34;
  const blocks = [{ x: 80, w: 200 }];
  let now = { x: -200, w: 200, dir: 1 };
  let falling = [];
  let cam = 0;
  let perfect = 0;
  let flash = 0;
  let over = false;
  const color = (i, l = 64) => `hsl(${(212 + i * 7) % 360} 88% ${l}%)`;
  const yOf = (i) => H - 60 - (i + 1) * h + cam;
  const block = (b, i, y) => {
    g.fillStyle = color(i);
    g.beginPath();
    g.roundRect(b.x, y, b.w, h - 3, 6);
    g.fill();
    g.fillStyle = "rgb(255 255 255 / 0.28)";
    g.fillRect(b.x + 6, y + 3, Math.max(0, b.w - 12), 2);
    if (b.w > 74) {
      g.fillStyle = "#0b1120";
      g.font = "650 13px ui-monospace, Menlo, Consolas, monospace";
      g.textAlign = "center";
      g.fillText(CALLS[i % CALLS.length], b.x + b.w / 2, y + 20);
    }
  };
  return {
    press() {
      if (over) return;
      const under = blocks.at(-1);
      const off = now.x - under.x;
      const i = blocks.length;
      if (Math.abs(off) < 5) {
        // Right on it: nothing is lost, and three in a row give some back.
        now.x = under.x;
        perfect++;
        flash = 1;
        if (perfect >= 3) {
          now.w = Math.min(200, now.w + 14);
          now.x = Math.max(8, now.x - 7);
        }
        ctx.beep(520 + Math.min(perfect, 8) * 60);
      } else {
        perfect = 0;
        const x = Math.max(now.x, under.x);
        const right = Math.min(now.x + now.w, under.x + under.w);
        if (right <= x) {
          falling.push({ ...now, i, y: yOf(i), v: 0 });
          over = true;
          now = null;
          return void setTimeout(() => done(blocks.length - 1), 650);
        }
        const cut = off > 0 ? { x: right, w: now.x + now.w - right } : { x: now.x, w: x - now.x };
        falling.push({ ...cut, i, y: yOf(i), v: 0 });
        now.x = x;
        now.w = right - x;
        ctx.beep(260);
      }
      blocks.push({ x: now.x, w: now.w });
      const dir = blocks.length % 2 ? 1 : -1;
      now = { w: now.w, dir, x: dir > 0 ? -now.w : W };
      ctx.score(blocks.length - 1);
    },
    tick(dt) {
      if (now) {
        now.x += now.dir * dt * Math.min(430, 150 + blocks.length * 7);
        if (now.x > W - 20 && now.dir > 0) now.dir = -1;
        if (now.x < -now.w + 20 && now.dir < 0) now.dir = 1;
      }
      const want = Math.max(0, blocks.length * h - H * 0.45);
      cam += (want - cam) * Math.min(1, dt * 6);
      flash = Math.max(0, flash - dt * 2.4);
      falling.forEach((f) => ((f.v += dt * 900), (f.y += f.v * dt)));
      falling = falling.filter((f) => f.y < H + 60);
    },
    draw() {
      sky("#0a0b2a", "#46306f");
      blocks.forEach((b, i) => yOf(i) < H && block(b, i, yOf(i)));
      falling.forEach((f) => block(f, f.i, f.y));
      if (now) block(now, blocks.length, yOf(blocks.length));
      if (flash) {
        const b = blocks.at(-1);
        g.strokeStyle = `rgb(255 255 255 / ${flash})`;
        g.lineWidth = 2;
        g.beginPath();
        g.roundRect(b.x - 5, yOf(blocks.length - 1) - 5, b.w + 10, h + 7, 10);
        g.stroke();
      }
    },
  };
}

// ── Phantom Flight ─────────────────────────────────────────────────────────
function flight(done) {
  let y = H * 0.4;
  let v = 0;
  let up = false;
  let x = 0;
  let started = false;
  let over = false;
  let score = 0;
  let next = 0;
  const towers = [];
  const colors = ["#5eb0ff", "#a99bff", "#ff7d86", "#5eead4", "#ffc65c"];
  const add = () => {
    const n = towers.length;
    const gap = Math.max(148, 214 - n * 2.4);
    const mid = 90 + gap / 2 + Math.random() * (H - 220 - gap);
    towers.push({ x: 420 + n * 210, top: mid - gap / 2, low: mid + gap / 2, star: n % 2 === 1, got: false, n });
  };
  for (let i = 0; i < 4; i++) add();
  return {
    press() {
      started = true;
      up = true;
    },
    release() {
      up = false;
    },
    tick(dt) {
      if (!started) return void (y = H * 0.4 + Math.sin(performance.now() / 420) * 7);
      if (over) return void ((v += 1500 * dt), (y += v * dt));
      x += dt * Math.min(235, 142 + score * 2.4);
      v = Math.max(-300, Math.min(340, v + (up ? -1050 : 860) * dt));
      y += v * dt;
      if (towers.at(-1).x - x < W + 220) add();
      for (const t of towers) {
        const tx = t.x - x;
        if (tx > 140 || tx < -20) continue;
        if (t.star && !t.got && Math.hypot(tx + 26 - 92, (t.top + t.low) / 2 - y) < 30) {
          t.got = true;
          ctx.score((score += 2));
          ctx.beep(880);
        }
        if (92 + 13 > tx && 92 - 13 < tx + 52 && (y - 15 < t.top || y + 15 > t.low)) over = true;
      }
      if (towers[next].x - x + 52 < 78) {
        next++;
        ctx.score(++score);
        ctx.beep(480);
      }
      if (y < 24) [y, v] = [24, Math.max(0, v)]; // the top holds you, only the ground is hard
      if (y > H - 40) over = true;
      if (over) {
        v = -260;
        ctx.beep(140);
        setTimeout(() => done(score), 800);
      }
    },
    draw() {
      sky("#0a0b2a", "#7a4574");
      g.fillStyle = "#1c1b4a";
      for (let i = 0; i < 12; i++) {
        const bx = ((i * 58 - x * 0.25) % (12 * 58) + 12 * 58) % (12 * 58) - 58;
        g.fillRect(bx, H - 60 - ((i * 53) % 110), 50, 200);
      }
      for (const t of towers) {
        const tx = t.x - x;
        if (tx > W || tx < -60) continue;
        for (const [from, to] of [[0, t.top], [t.low, H]]) {
          g.fillStyle = "#0c0d2b";
          g.fillRect(tx, from, 52, to - from);
          g.fillStyle = colors[t.n % 5];
          for (let wy = from ? from + 9 : t.top - 17; from ? wy < to - 6 : wy > 4; wy += from ? 17 : -17) {
            for (let k = 0; k < 3; k++) {
              g.globalAlpha = 0.45 + ((t.n * 7 + k * 5 + Math.round(wy)) % 10) / 18;
              g.fillRect(tx + 7 + k * 14, wy, 9, 9);
            }
          }
          g.globalAlpha = 1;
          g.fillStyle = "#fff";
          g.fillRect(tx - 2, from ? from - 1 : to - 2, 56, 3);
        }
        if (t.star && !t.got) {
          g.fillStyle = "#ffd76a";
          g.font = "700 30px ui-monospace, Menlo, Consolas, monospace";
          g.textAlign = "center";
          g.fillText("*", tx + 26, (t.top + t.low) / 2 + 14);
        }
      }
      ghost(92, y, 44, Math.max(-0.4, Math.min(0.5, v / 700)));
    },
  };
}

// ── Free Memory ────────────────────────────────────────────────────────────
function memory(done) {
  const FACES = ["/assets/ps5upload.png", "/assets/ps4upload.svg", "/assets/ns2bench.svg", "/assets/ps5term.svg", "/assets/ava1.svg", "/assets/ghost.svg", "*", "&"];
  const NAMES = ["PS5Upload", "PS4Upload", "NS2Bench", "PS5Term", "AVA1", "ghost", "*", "&"];
  const deck = [...FACES.keys(), ...FACES.keys()];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  const board = document.createElement("div");
  board.className = "pairs";
  let open = [];
  let moves = 0;
  let found = 0;
  const label = (b, i, shown) => b.setAttribute("aria-label", shown ? `${i + 1}: ${NAMES[deck[i]]}` : `${i + 1}`);
  deck.forEach((face, i) => {
    const b = document.createElement("button");
    b.type = "button";
    label(b, i, false);
    const front = document.createElement("span");
    if (FACES[face].length > 1) {
      const img = document.createElement("img");
      img.src = FACES[face];
      img.alt = "";
      front.append(img);
    } else front.textContent = FACES[face];
    b.append(document.createElement("i"), front);
    b.addEventListener("click", () => {
      if (open.length === 2 || b.classList.contains("up")) return;
      b.classList.add("up");
      label(b, i, true);
      ctx.beep(420);
      open.push([b, i]);
      if (open.length < 2) return;
      ctx.score(++moves);
      const [[a, ai], [c, ci]] = open;
      if (deck[ai] === deck[ci]) {
        a.classList.add("found");
        c.classList.add("found");
        open = [];
        ctx.beep(700);
        if (++found === FACES.length) setTimeout(() => done(moves), 700);
      } else
        setTimeout(() => {
          for (const [x, k] of open) {
            x.classList.remove("up");
            label(x, k, false);
          }
          open = [];
        }, 750);
    });
    board.append(b);
  });
  return { board };
}

const GAMES = {
  stack: { name: "Call Stack", make: stack, trophy: ["stack", 12] },
  flight: { name: "Phantom Flight", make: flight, trophy: ["flight", 15] },
  memory: { name: "Free Memory", make: memory, trophy: ["memory", 1], lower: true },
};

function size() {
  const room = stage.getBoundingClientRect();
  scale = room.width / W;
  H = room.height / scale;
  const dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = room.width * dpr;
  canvas.height = room.height * dpr;
  g.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
}
function start(id) {
  cancelAnimationFrame(raf);
  const { name, make, lower } = GAMES[id];
  const w = ctx.words;
  panel.hidden = true;
  titleEl.textContent = name;
  hint.textContent = w.how[id];
  const show = (n) => (scoreEl.textContent = (lower ? w.moves : w.score).replace("{n}", ctx.num(n)));
  ctx.score = show;
  show(0);
  stage.querySelector(".pairs")?.remove();
  size();
  ticket = ticketFor(id);
  const now = make((n) => finish(id, n));
  game = now;
  canvas.hidden = !!now.board;
  if (now.board) {
    stage.prepend(now.board);
    now.board.querySelector("button").focus();
    return;
  }
  stage.focus();
  let before = performance.now();
  let pad = false;
  const loop = (t) => {
    if (game !== now) return;
    raf = requestAnimationFrame(loop);
    const down = [...(navigator.getGamepads?.() ?? [])].some((p) => p?.buttons[0]?.pressed);
    if (down !== pad) (pad = down) ? now.press() : now.release?.();
    now.tick(Math.min(0.034, (t - before) / 1000)); // a slow moment is not a jump
    before = t;
    now.draw();
  };
  raf = requestAnimationFrame(loop);
}
function finish(id, n) {
  if (!dialog.open || !game) return;
  game = null;
  const { name, lower, trophy } = GAMES[id];
  const w = ctx.words;
  const record = best.put(id, n, lower);
  if (lower || n >= trophy[1]) ctx.trophies.earn(trophy[0]);
  const text = (lower ? w.moves : w.score).replace("{n}", ctx.num(n));
  const button = (label, cls, act) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = `btn ${cls}`;
    b.textContent = label;
    b.addEventListener("click", () => act(b));
    return b;
  };
  const big = document.createElement("p");
  big.className = "arcade-big";
  big.textContent = text;
  const small = document.createElement("p");
  small.textContent = record ? w.record : !best.get(id) ? "" : w.best.replace("{n}", ctx.num(best.get(id) ?? n));
  const row = document.createElement("div");
  row.className = "actions center";
  const again = button(w.again, "primary", () => start(id));
  row.append(
    again,
    button(w.share, "", async (b) => {
      const said = `${name}: ${text}. https://phantomptr.com/play#${id}`;
      try {
        if (matchMedia("(pointer: coarse)").matches && navigator.share) return await navigator.share({ text: said });
        await navigator.clipboard.writeText(said);
        b.textContent = w.copied;
      } catch {
        /* closed, or not allowed */
      }
    }),
  );
  panel.replaceChildren(big, small, row);
  offer(id, n, button);
  panel.hidden = false;
  // Whoever was still holding the key when it ended did not mean "again".
  setTimeout(() => !panel.hidden && again.focus(), 600);
  dispatchEvent(new Event("phantomptr:best"));
}

/** A score that belongs on the shared board can be put there, under a ghost name; only when the
 *  player says so. */
async function offer(id, n, button) {
  const w = ctx.words;
  const { lower } = GAMES[id];
  const mine = await ticket;
  if (!mine || !n || panel.hidden) return;
  const board = top?.[id] ?? [];
  if (board.length === 10 && !(lower ? n < board[9][0] : n > board[9][0])) return;
  let who = myName();
  const box = document.createElement("div");
  box.className = "arcade-offer";
  const name = document.createElement("strong");
  name.textContent = nameOf(who);
  const row = document.createElement("div");
  row.className = "actions center";
  row.append(
    button(w.put, "", async () => {
      row.querySelectorAll("button").forEach((b) => (b.disabled = true));
      try {
        const said = await send(mine, n, who);
        const all = merge(top?.[id], said.boards[id], lower);
        top = { ...top, [id]: all };
        const place = all.findIndex(([, x]) => x === who) + 1;
        box.replaceChildren(name, document.createTextNode(` ${place ? w.place.replace("{n}", ctx.num(place)) : ""}`));
        showBoards();
      } catch {
        box.replaceChildren(document.createTextNode(w.failed));
      }
    }),
    button(w.other, "", () => (name.textContent = nameOf((who = otherName())))),
  );
  box.append(name, row);
  panel.append(box);
}

function showBoards() {
  for (const id of Object.keys(GAMES)) {
    const list = document.getElementById(`board-${id}`);
    const rows = (top?.[id] ?? []).map(([n, who]) => {
      const li = document.createElement("li");
      const name = document.createElement("span");
      const score = document.createElement("b");
      name.textContent = nameOf(who);
      name.lang = "en";
      score.textContent = ctx.num(n);
      li.append(name, score);
      return li;
    });
    if (!rows.length) {
      const li = document.createElement("li");
      li.className = "none";
      li.textContent = ctx.words.none;
      rows.push(li);
    }
    list.replaceChildren(...rows);
  }
}
/** Fills the boards on the page. */
export async function loadBoards(context) {
  ctx = context;
  top = await boards((id) => !!GAMES[id].lower);
  showBoards();
}

export const bestOf = (id) => best.get(id);
export const isGame = (id) => Object.hasOwn(GAMES, id);

export function openGame(id, context) {
  ctx = context;
  if (!dialog) {
    dialog = document.createElement("dialog");
    dialog.className = "arcade";
    dialog.innerHTML = `<div class="arcade-bar"><strong></strong><span class="arcade-score" role="status"></span><button type="button" class="shell-x" aria-label="Close">×</button></div>
      <div class="arcade-stage" tabindex="0" role="application"><canvas></canvas><div class="arcade-panel" hidden></div></div><p class="arcade-hint"></p>`;
    document.body.append(dialog);
    [titleEl, scoreEl, stage, canvas, panel, hint] = ["strong", ".arcade-score", ".arcade-stage", "canvas", ".arcade-panel", ".arcade-hint"].map((s) => dialog.querySelector(s));
    g = canvas.getContext("2d");
    dialog.querySelector(".shell-x").addEventListener("click", () => dialog.close());
    dialog.addEventListener("close", () => {
      game = null;
      if (location.hash) history.replaceState(null, "", location.pathname + location.search);
    });
    const inPanel = (e) => e.target.closest(".arcade-panel, .pairs, .arcade-bar");
    stage.addEventListener("pointerdown", (e) => {
      if (inPanel(e)) return;
      e.preventDefault();
      stage.setPointerCapture(e.pointerId);
      game?.press?.();
    });
    for (const end of ["pointerup", "pointercancel"]) stage.addEventListener(end, () => game?.release?.());
    const keys = new Set([" ", "ArrowUp", "Enter"]);
    dialog.addEventListener("keydown", (e) => {
      if (!keys.has(e.key) || !game?.press || inPanel(e)) return;
      e.preventDefault();
      if (!e.repeat) game.press();
    });
    dialog.addEventListener("keyup", (e) => keys.has(e.key) && game?.release?.());
    addEventListener("resize", () => dialog.open && size());
  }
  dialog.setAttribute("aria-label", GAMES[id].name);
  stage.setAttribute("aria-label", GAMES[id].name);
  if (!dialog.open) dialog.showModal();
  start(id);
}
