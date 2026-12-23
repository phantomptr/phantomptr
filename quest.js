// "play" in the terminal: a short text adventure. You are a pointer whose object was just freed;
// get a new one and carry it up to main() before the collector sweeps you up. Every step can be
// played with the buttons (choices), or typed. Loaded by shell.js on first use. Like the rest of
// the terminal, it speaks English.

const ROOMS = {
  stack: {
    name: "The Stack",
    look: "Frames piled to the ceiling. The one on top is main(), and it is waiting for you. A note is taped to the wall.",
    exits: { down: "heap", north: "kernel" },
  },
  heap: {
    name: "The Heap",
    look: "A warehouse of memory blocks. A chalk outline marks where your object used to be. Behind a counter sits the allocator, who hands out new objects.",
    exits: { up: "stack", down: "null", east: "freelist", west: "rodata" },
  },
  freelist: {
    name: "The Free List",
    look: "Deleted blocks, standing in a chain. One of them still has the shape of your old object. It would be so easy to just take it back.",
    exits: { west: "heap" },
    items: ["block"],
  },
  rodata: {
    name: "The Library",
    look: 'Everything here is read-only. A string on the shelf says "hello, world". A book is chained to the desk.',
    exits: { east: "heap" },
  },
  null: {
    name: "/dev/null",
    look: "Nothing, in every direction. Whatever is thrown away ends up here. Something small glints on the floor.",
    empty: "Nothing, in every direction. Now also on the floor.",
    exits: { up: "heap" },
    items: ["size"],
  },
  kernel: {
    name: "The Kernel's Door",
    look: "A door with no handle and a sign: NO USER PROCESSES BEYOND THIS POINT. There is nothing for you here.",
    exits: { south: "stack" },
  },
};
const ITEMS = {
  size: "a size (how big an object should be)",
  block: "your old block, already deleted",
  object: "a new object, all yours",
};
const DIRS = { n: "north", s: "south", e: "east", w: "west", u: "up", d: "down", north: "north", south: "south", east: "east", west: "west", up: "up", down: "down" };
const ARROWS = { up: "↑", down: "↓", north: "↑", south: "↓", east: "→", west: "←" };
const SWEEP = 30; // moves until the collector comes

/** Starts a game. Returns the function that takes the player's lines until `over` is called; it
 *  answers false to a word that is not the game's. Its `choices()` are the buttons to show now,
 *  its `status()` the line above the game. */
export function startQuest({ print, win, over }) {
  let at = "heap";
  let moves = 0;
  let talked = false; // the allocator said what it needs: its button can step back
  const bag = new Set();
  const here = () => ROOMS[at];
  const lying = () => (here().items ?? []).filter((i) => !bag.has(i) && !(i === "size" && bag.has("object")));

  const look = () => {
    print(here().name, "hi");
    print(here().items && !lying().length && here().empty ? here().empty : here().look);
    for (const item of lying()) print(`You see: ${ITEMS[item]}.`);
  };
  const end = (lines, won) => {
    lines.forEach(([text, cls]) => print(text, cls));
    print(won ? `You won, in ${moves} moves.` : "Game over.", won ? "hi" : "dim");
    if (won) win();
    over();
  };

  const ACTIONS = {
    look,
    help() {
      print("The buttons below are everything you can do right now. The same in words:");
      print("up, down, north, south, east, west; take, use, read, talk, look, inventory, hint, quit", "dim");
      print("The terminal's own commands work here too.", "dim");
    },
    hint() {
      if (bag.has("object")) return print(at === "stack" ? "Give the object to main(). That is all." : "You have the object. Carry it up to main(), on the Stack.");
      if (bag.has("size")) return print(at === "heap" ? "Give the size to the allocator." : "You have the size. Bring it to the allocator, in the Heap.");
      print(at === "null" ? "Take the size that lies here." : "The allocator needs to know a size. Somebody dropped one in /dev/null, below the Heap.");
    },
    inventory() {
      print(bag.size ? `You carry ${[...bag].map((i) => ITEMS[i]).join("; ")}.` : "You carry nothing.");
    },
    go(where) {
      const dir = DIRS[where];
      const to = dir && here().exits[dir];
      if (!to) return print(dir ? `You can't go ${dir} from here.` : "Go where? up, down, north, south, east or west.", "err");
      at = to;
      look();
    },
    take(thing) {
      thing ??= lying()[0];
      if (!lying().includes(thing)) return print(thing ? `There is no ${thing} to take here.` : "There is nothing to take here.", "err");
      if (thing === "block") {
        return end([["You take your old block back. For a moment everything is as it was. Then the allocator gives the same block to somebody else."], ["Segmentation fault (core dumped)", "err"], ["That is a use after free: the block was deleted, so it was not yours any more.", "dim"]], false);
      }
      bag.add(thing);
      print(`You take ${ITEMS[thing]}. The allocator will want this.`);
    },
    read(thing) {
      if (at === "rodata" && thing !== "string") return print('The book says: "To get an object, tell the allocator its size."');
      if (at === "rodata") return print('"hello, world". It has said that since 1978.');
      if (at === "stack") return print('The note says: "Bring me a new object and we can all go home. main()"');
      print("There is nothing to read here.");
    },
    talk() {
      if (at !== "heap") return print("There is nobody to talk to here.");
      if (bag.has("object")) return print('"You have your object. Take it up to main()," says the allocator.');
      if (bag.has("size")) return print('"You found a size! Give it here," says the allocator.');
      talked = true;
      print('"A new object? Sure, but how big? I need a size," says the allocator. "Somebody dropped one in /dev/null, down there."');
    },
    use(thing) {
      thing ??= [...bag][0];
      if (!bag.has(thing)) return print(thing ? `You have no ${thing}.` : "You carry nothing to use.", "err");
      if (thing === "size") {
        if (at !== "heap") return print("Only the allocator can do something with a size, in the Heap.");
        bag.delete("size");
        bag.add("object");
        return print("The allocator reads the size, stamps a block and slides it over: a new object, and it is yours. Now bring it up to main().", "hi");
      }
      if (at !== "stack") return print("main() is waiting for it, up on the Stack.");
      end([["You hand the object to main(). It fits."], ["return 0;", "hi"]], true);
    },
    quit() {
      end([["You leave the process."]], false);
    },
  };
  const ALIASES = { l: "look", i: "inventory", inv: "inventory", get: "take", grab: "take", walk: "go", move: "go", ask: "talk", give: "use", exit: "quit", q: "quit", "?": "help", return: "use", examine: "read", x: "read" };

  print("HEAP CRAWL", "hi");
  print("A small adventure. You are a pointer: the part of a program that points at an object. Somebody just deleted your object.");
  print("Your goal: get a new object, and bring it up to main().", "hi");
  print("Use the buttons below, or type. If you are stuck, press Hint.", "dim");
  print();
  look();

  const play = (line) => {
    let [verb, ...rest] = line.toLowerCase().split(/\s+/);
    let noun = rest.filter((w) => !["the", "a", "an", "my", "at", "to", "with"].includes(w))[0];
    if (DIRS[verb]) [verb, noun] = ["go", verb];
    verb = ALIASES[verb] ?? verb;
    if (!Object.hasOwn(ACTIONS, verb)) return false;
    const was = at;
    ACTIONS[verb](noun);
    if (at === was) return; // only walking takes time
    moves++;
    if (moves >= SWEEP) end([["You ran out of moves. The garbage collector finds you and sweeps you up.", "err"]], false);
    else if (moves === SWEEP - 8) print("Far off, something starts sweeping. The garbage collector is coming.", "err");
  };
  return Object.assign(play, {
    prompt: "heap>",
    title: "Heap Crawl, a game",
    unknown: "The game does not know that word. The buttons below show what you can do.",
    status: () => `Goal: ${bag.has("object") ? "bring the object up to main()" : "get a new object, then bring it to main()"} · ${SWEEP - moves} moves left`,
    /** [what the button says, what it types, "act" for what matters here, its name when
     *  read out loud] */
    choices() {
      const all = [];
      if (at === "heap" && bag.has("size")) all.push(["Give the size to the allocator", "use size", "act"]);
      else if (at === "heap") all.push(["Talk to the allocator", "talk", talked ? "" : "act"]);
      if (at === "stack") all.push(bag.has("object") ? ["Give the object to main()", "use object", "act"] : ["Read the note", "read note", "act"]);
      if (at === "rodata") all.push(["Read the book", "read book", "act"]);
      for (const item of lying()) all.push([item === "block" ? "Take your old block" : `Take the ${item}`, `take ${item}`, "act"]);
      for (const [dir, to] of Object.entries(here().exits)) all.push([`${ARROWS[dir]} ${ROOMS[to].name}`, dir, "", `Go ${dir}: ${ROOMS[to].name}`]);
      all.push(["Hint", "hint"], ["Leave", "quit", "", "Leave the game"]);
      return all;
    },
  });
}
