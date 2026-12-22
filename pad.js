// A controller on the page. The D-pad (or the left stick) walks the projects, the bottom button
// opens the one it is on, the right one goes back to the top, Options opens the terminal. The
// code everyone knows works here too, and it rumbles. Loaded by app.js when a controller appears.
const CODE = ["up", "up", "down", "down", "left", "right", "left", "right", "b", "a"];
const BUTTONS = { 0: "a", 1: "b", 9: "start", 12: "up", 13: "down", 14: "left", 15: "right" }; // the standard layout
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

let running = false;
let greeted = false;

/** The keys that are down on the first controller that is connected, and that controller. */
function read() {
  const pad = [...navigator.getGamepads()].find((p) => p?.connected);
  const down = new Set();
  if (!pad) return { pad, down };
  for (const [i, key] of Object.entries(BUTTONS)) if (pad.buttons[i]?.pressed) down.add(key);
  const [x = 0, y = 0] = pad.axes;
  if (y < -0.6) down.add("up");
  if (y > 0.6) down.add("down");
  if (x < -0.6) down.add("left");
  if (x > 0.6) down.add("right");
  return { pad, down };
}

export function startPad({ say, hello, terminal, trophies }) {
  if (!greeted) {
    greeted = true;
    say(hello);
    trophies.earn("pad");
  }
  if (running) return;
  running = true;

  const stops = [document.querySelector(".intro"), ...document.querySelectorAll("article.card"), document.getElementById("connect")].filter(Boolean);
  let at = 0;
  let pos = 0; // how far into the code
  let held = new Set();

  const go = (to) => {
    stops[at].classList.remove("pad-at");
    at = Math.max(0, Math.min(stops.length - 1, to));
    if (at > 0) stops[at].classList.add("pad-at");
    stops[at].scrollIntoView({ block: at ? "center" : "start", behavior: reduceMotion ? "auto" : "smooth" });
  };
  const press = (key, pad) => {
    const shell = document.querySelector("dialog.shell[open]");
    const inCode = key === CODE[pos];
    const quiet = inCode && pos >= 8; // the code's "B, A" are not "top, open"
    pos = inCode ? pos + 1 : key === CODE[0] ? 1 : 0;
    if (pos === CODE.length) {
      pos = 0;
      shell?.close();
      dispatchEvent(new Event("phantomptr:party"));
      pad.vibrationActuator?.playEffect?.("dual-rumble", { duration: 400, strongMagnitude: 0.7, weakMagnitude: 0.7 })?.catch?.(() => {});
      return;
    }
    if (quiet) return;
    if (shell) return void (key === "b" && shell.close()); // the terminal is for a keyboard
    if (key === "up" || key === "left") go(at - 1);
    else if (key === "down" || key === "right") go(at + 1);
    else if (key === "b") go(0);
    else if (key === "start") terminal();
    else if (key === "a" && at > 0) stops[at].querySelector(".btn.primary")?.click();
  };
  const tick = () => {
    const { pad, down } = read();
    if (!pad) {
      // Unplugged: the page is the mouse's again. Plugging it back in starts over.
      stops[at].classList.remove("pad-at");
      running = false;
      return;
    }
    for (const key of down) if (!held.has(key)) press(key, pad);
    held = down;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
