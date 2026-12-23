// Things to try inside a blog post, in place of <div data-toy="...">. In English, like the posts.
const NEED = 75; // ms: what NS2Bench holds every press for
const MISSED = 16;

/** "How long is a press?": hold the button, see how long, and what the console would make of it. */
function press(box) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "toy-press";
  button.textContent = "Press me";
  const said = document.createElement("p");
  said.setAttribute("role", "status");
  said.textContent = "Tap it as fast as you can.";
  const record = document.createElement("p");
  record.className = "muted";
  let from = 0;
  let best = Infinity;
  const down = () => {
    if (from) return;
    from = performance.now();
    button.classList.add("down");
  };
  const up = () => {
    if (!from) return;
    const ms = Math.max(1, Math.round(performance.now() - from));
    from = 0;
    button.classList.remove("down");
    best = Math.min(best, ms);
    const what = ms <= MISSED ? "The Switch 2 would have missed that. Are you a robot?" : ms < 50 ? "The Switch 2 might have missed that. You are fast." : "The Switch 2 would have noticed.";
    said.textContent = `${ms} ms. ${what}`;
    record.textContent = `Your shortest so far: ${best} ms. NS2Bench never goes below ${NEED}.`;
  };
  button.addEventListener("pointerdown", (e) => {
    button.setPointerCapture(e.pointerId);
    down();
  });
  button.addEventListener("pointerup", up);
  button.addEventListener("pointercancel", up);
  button.addEventListener("keydown", (e) => (e.key === " " || e.key === "Enter") && down());
  button.addEventListener("keyup", (e) => (e.key === " " || e.key === "Enter") && up());
  button.addEventListener("blur", up);
  button.addEventListener("contextmenu", (e) => e.preventDefault());
  box.replaceChildren(button, said, record);
}

const TOYS = { press };
export const startToys = () => document.querySelectorAll("[data-toy]").forEach((box) => TOYS[box.dataset.toy]?.(box));
