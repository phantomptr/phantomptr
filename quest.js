// "play" in the terminal: a short text adventure. You are a pointer whose object was just freed;
// find something valid to point at and get back to main() before the collector sweeps you up.
// Loaded by shell.js on first use. Like the rest of the terminal, it speaks English.

const ROOMS = {
  stack: {
    name: "The Stack",
    look: "Frames piled to the ceiling. Yours is on top: main(). A return address is taped to the wall, in someone's hurried handwriting.",
    exits: { down: "heap", north: "kernel" },
  },
  heap: {
    name: "The Heap",
    look: "A warehouse of blocks, some lit, some dark. A chalk outline marks where your object used to be. The allocator sits behind a counter, not looking up.",
    exits: { up: "stack", east: "freelist", west: "rodata", down: "null" },
  },
  freelist: {
    name: "The Free List",
    look: "Freed blocks, standing in a chain, each holding the next one's hand. One of them still has the shape of your object. It would be so easy to point at it again.",
    exits: { west: "heap" },
    items: ["block"],
  },
  rodata: {
    name: ".rodata",
    look: 'A library where nothing can be moved. A string on the shelf says "hello, world". Next to it, chained to the desk, lies the spec.',
    exits: { east: "heap" },
  },
  null: {
    name: "/dev/null",
    look: "Nothing, in every direction. Everything written here is gone. Almost everything: something small glints on the floor.",
    exits: { up: "heap" },
    items: ["size"],
  },
  kernel: {
    name: "Ring 0",
    look: "A door with no handle and a sign: NO USER PROCESSES BEYOND THIS POINT. You try sudo. Nothing here is listening.",
    exits: { south: "stack" },
  },
};
const ITEMS = {
  size: "a size_t, dropped by a function that returned void",
  block: "the freed block that used to be yours",
  object: "a fresh object, all yours, still warm from the allocator",
};
const DIRS = { n: "north", s: "south", e: "east", w: "west", u: "up", d: "down", north: "north", south: "south", east: "east", west: "west", up: "up", down: "down" };
const SWEEP = 30; // moves until the collector comes

/** Starts a game. Returns the function that takes the player's lines until `over` is called. */
export function startQuest({ print, win, over }) {
  let at = "heap";
  let moves = 0;
  const bag = new Set();
  const here = () => ROOMS[at];
  const lying = () => (here().items ?? []).filter((i) => !bag.has(i) && !(i === "size" && bag.has("object")));

  const look = () => {
    print(here().name, "hi");
    print(here().look);
    for (const item of lying()) print(`There is ${ITEMS[item]} here. (take ${item})`);
    print(`Exits: ${Object.keys(here().exits).join(", ")}.`, "dim");
  };
  const end = (lines, won) => {
    lines.forEach(([text, cls]) => print(text, cls));
    print(won ? `Done in ${moves} moves. "play" starts over.` : 'Game over. "play" starts over.', "dim");
    if (won) win();
    over();
  };
  const segv = (why) => end([[why], ["Segmentation fault (core dumped)", "err"]], false);

  const ACTIONS = {
    look,
    help() {
      print("look, go <north|south|east|west|up|down>, take <thing>, use <thing>, read <thing>, talk, inventory, quit");
      print("One letter is enough for a direction, and for look (l) and inventory (i).", "dim");
    },
    inventory() {
      print(bag.size ? `You hold: ${[...bag].map((i) => ITEMS[i]).join("; ")}.` : "You hold nothing. You point at nothing. That is the problem.");
    },
    go(where) {
      const dir = DIRS[where];
      const to = dir && here().exits[dir];
      if (!to) return print(dir ? `You can't go ${dir} from here.` : "Go where? north, south, east, west, up, down.", "err");
      at = to;
      look();
    },
    take(thing) {
      if (!lying().includes(thing)) {
        if (at === "rodata") return print("It is read-only. You can look. (read spec)");
        return print(thing ? `There is no ${thing} to take here.` : "Take what?", "err");
      }
      if (thing === "block") return segv("You point at the block. For a moment it works, and it is just like before. Then someone else allocates it.");
      bag.add(thing);
      print(`Taken: ${ITEMS[thing]}.`);
    },
    read(thing) {
      if (at === "rodata" && thing === "spec") return print('"An allocation needs two things: a size, and someone who will free it. The second one is never there. Bring the first."');
      if (at === "rodata") return print('"hello, world". It has said that since 1978.');
      if (at === "stack") return print('The return address reads: "back to main(). Bring something valid."');
      print("There is nothing to read here.");
    },
    talk() {
      if (at !== "heap") return print("Nobody answers. Memory is like that.");
      if (bag.has("object")) return print('"You have one. Next," says the allocator.');
      print(bag.has("size") ? '"A size. Finally. Put it on the counter." (use size)' : '"malloc of what? I need a size," says the allocator, still not looking up.');
    },
    use(thing) {
      if (!bag.has(thing)) return print(thing ? `You have no ${thing}.` : "Use what?", "err");
      if (thing === "size") {
        if (at !== "heap") return print("A size is only good to someone who allocates. That someone is in the heap.");
        bag.delete("size");
        bag.add("object");
        return print("You put the size on the counter. The allocator stamps a block, lights it, and slides it over: a fresh object. You point at it. It holds.", "hi");
      }
      if (thing === "object") {
        if (at !== "stack") return print("It is yours, and it is valid. The one place that cares is main(), up on the stack.");
        return end([["You hold the object up to the return address. The frame folds itself away."], ["return 0;", "hi"], ["Process exited normally. First time for everything."]], true);
      }
    },
    quit() {
      end([["You leave the process. It will be collected."]], false);
    },
  };
  const ALIASES = { l: "look", i: "inventory", inv: "inventory", get: "take", grab: "take", walk: "go", move: "go", ask: "talk", exit: "quit", q: "quit", "?": "help", return: "use", examine: "read", x: "read" };

  print("HEAP CRAWL", "hi");
  print("You are a pointer. The object you pointed at was just freed. Find something valid to point at, and get back to main() before the collector sweeps you up.");
  print("Type help for the words this place understands, quit to leave.", "dim");
  look();

  return (line) => {
    let [verb, ...rest] = line.toLowerCase().split(/\s+/);
    let noun = rest.filter((w) => !["the", "a", "at", "to", "with"].includes(w))[0];
    if (DIRS[verb]) [verb, noun] = ["go", verb];
    verb = ALIASES[verb] ?? verb;
    if (verb === "use" && !noun && line.toLowerCase().startsWith("return")) noun = "object";
    if (!Object.hasOwn(ACTIONS, verb)) return print("This place does not know that word. Try help.", "err");
    const was = at;
    ACTIONS[verb](noun);
    if (at === was) return; // only walking takes time
    moves++;
    if (moves === SWEEP - 8) print("Far off, something starts sweeping.", "dim");
    if (moves === SWEEP - 3) print("The sweeping is close now.", "dim");
    if (moves >= SWEEP) end([["The collector finds you, unreferenced, and does what collectors do."], ["Swept.", "err"]], false);
  };
}
