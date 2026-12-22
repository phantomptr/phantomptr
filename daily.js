// "daily" in the terminal: one small piece of C a day, with one line that has to change.
// Everyone gets the same one on the same date (their own date), one answer each, and the days
// in a row are counted in this browser only. `line` is the line to change, counted from 1;
// where a fix on another line is just as good, it is a list, the usual answer first. Loaded by shell.js on first use. Like the rest of
// the terminal, it speaks English.

const BUGS = [
  {
    code: ["char *name = malloc(32);", 'strcpy(name, "ghost");', "free(name);", 'printf("%s\\n", name);'],
    line: [4, 3],
    why: "name was freed on the line before. Reading it now is a use after free: it may print ghost, print rubbish, or crash. A pointer like that is a phantom pointer.",
    fix: "print it before free(name), not after",
  },
  {
    code: ["int a[8];", "for (int i = 0; i <= 8; i++)", "    a[i] = i * i;"],
    line: [2, 1],
    why: "a has the places 0 to 7. With <= the loop also writes a[8], one past the end.",
    fix: "for (int i = 0; i < 8; i++)",
  },
  {
    code: ["void clear(int *buf) {", "    memset(buf, 0, sizeof(buf));", "}"],
    line: 2,
    why: "buf is a pointer here, so sizeof(buf) is the size of a pointer (8 bytes), not of what it points at. Most of the buffer stays as it was.",
    fix: "pass the length in: memset(buf, 0, n * sizeof *buf);",
  },
  {
    code: ["char *greet(void) {", '    char msg[16] = "hello";', "    return msg;", "}"],
    line: [2, 3],
    why: "msg lives in this call's stack frame, and the frame is gone when the function returns. The caller gets a pointer to memory that the next call writes over.",
    fix: 'static char msg[16] = "hello";  (or malloc it, or let the caller pass a buffer)',
  },
  {
    code: ["int fd = open(path, O_RDONLY);", "if (fd = -1) {", '    perror("open");', "    return 1;", "}"],
    line: 2,
    why: "One = assigns. fd becomes -1, -1 counts as true, and every open looks like it failed.",
    fix: "if (fd == -1) {",
  },
  {
    code: ["char *copy(const char *s) {", "    char *out = malloc(strlen(s));", "    strcpy(out, s);", "    return out;", "}"],
    line: 2,
    why: "strlen does not count the 0 byte that ends a string, but strcpy writes it. The copy is one byte longer than the block.",
    fix: "char *out = malloc(strlen(s) + 1);",
  },
  {
    code: ["long total(const int *a, size_t n) {", "    long sum = 0;", "    for (size_t i = n - 1; i >= 0; i--)", "        sum += a[i];", "    return sum;", "}"],
    line: 3,
    why: "size_t has no negative numbers, so i >= 0 is always true. After 0 comes a very large number, and a[i] is far outside the array.",
    fix: "for (size_t i = n; i-- > 0;)",
  },
  {
    code: ["int mid(int lo, int hi) {", "    return (lo + hi) / 2;", "}"],
    line: 2,
    why: "For two large numbers lo + hi does not fit in an int. This one sat in a well-known binary search for years before anyone hit it.",
    fix: "return lo + (hi - lo) / 2;",
  },
  {
    code: ["int age;", 'printf("age? ");', 'scanf("%d", age);'],
    line: 3,
    why: "scanf needs to know where to put the number, and it was given the number instead. It writes to whatever address age happens to hold.",
    fix: 'scanf("%d", &age);',
  },
  {
    code: ["int sum;", "for (int i = 0; i < n; i++)", "    sum += a[i];", "return sum;"],
    line: 1,
    why: "sum starts as whatever was in that memory before. It often is 0 in a test and something else in front of a user.",
    fix: "int sum = 0;",
  },
  {
    code: ["#define SQUARE(x) x * x", "int area = SQUARE(w + 1);"],
    line: 1,
    why: "A macro pastes text. SQUARE(w + 1) becomes w + 1 * w + 1, which is 2w + 1.",
    fix: "#define SQUARE(x) ((x) * (x))",
  },
  {
    code: ["const char *cmd = argv[1];", 'if (cmd == "help")', "    usage();"],
    line: 2,
    why: "== compares the two addresses, not the letters. They are different strings in memory even when they read the same.",
    fix: 'if (strcmp(cmd, "help") == 0)',
  },
  {
    code: ["buf = realloc(buf, n * 2);", "if (!buf)", "    return -1;"],
    line: 1,
    why: "When realloc fails it returns NULL and leaves the old block alone. Writing that NULL over buf loses the only pointer to it: a leak, on the day memory ran out.",
    fix: "char *more = realloc(buf, n * 2);  then check more before buf = more;",
  },
  {
    code: ["char c;", "while ((c = getchar()) != EOF)", "    putchar(c);"],
    line: 1,
    why: "getchar returns an int so that EOF can be told from every real byte. In a char either the loop never ends, or it stops at the first byte 0xFF.",
    fix: "int c;",
  },
  {
    code: ["int i = 0;", "while (i < n);", "    total += price[i++];"],
    line: 2,
    why: "The ; ends the loop right there. Its body is empty, i never changes, and the program hangs before the line that looks like the body.",
    fix: "while (i < n)",
  },
  {
    code: ["char line[128];", "fgets(line, sizeof line, stdin);", "printf(line);"],
    line: 3,
    why: "The text somebody typed is used as the format. With %s or %n in it, printf reads or writes memory it was never given.",
    fix: 'printf("%s", line);',
  },
  {
    code: ["int a[4] = {1, 2, 3, 4};", "for (size_t i = 0; i < sizeof(a); i++)", '    printf("%d\\n", a[i]);'],
    line: 2,
    why: "sizeof(a) is the size in bytes, 16, not the 4 numbers. The loop prints 12 things that are not in the array.",
    fix: "for (size_t i = 0; i < sizeof(a) / sizeof(a[0]); i++)",
  },
  {
    code: ["int len(struct str *s) {", "    int n = s->len;", "    if (s == NULL)", "        return 0;", "    return n;", "}"],
    line: 2,
    why: "s is read before it is checked. A compiler may also reason that s cannot be NULL after that line, and take the check out.",
    fix: "check first: if (s == NULL) return 0; then return s->len;",
  },
  {
    code: ["int *squares(int n) {", "    int *out = malloc(n);", "    for (int i = 0; i < n; i++)", "        out[i] = i * i;", "    return out;", "}"],
    line: 2,
    why: "malloc counts bytes. This is room for n bytes, and the loop writes n ints, four times as much.",
    fix: "int *out = malloc(n * sizeof *out);",
  },
  {
    code: ["if (flags & MASK == 0)", "    reset();"],
    line: 1,
    why: "== is done before &. This asks whether MASK is 0 and then ANDs flags with the answer.",
    fix: "if ((flags & MASK) == 0)",
  },
  {
    code: ["pthread_mutex_lock(&m);", "if (queue_empty(q))", "    return NULL;", "item = pop(q);", "pthread_mutex_unlock(&m);"],
    line: 3,
    why: "The early return leaves with the lock still held. The next thread that wants it waits forever.",
    fix: "unlock before it: { pthread_mutex_unlock(&m); return NULL; }",
  },
  {
    code: ["char pw[16];", "gets(pw);", "check(pw);"],
    line: 2,
    why: "gets cannot know that pw holds 16 bytes and writes as many as arrive. It was taken out of the language for this.",
    fix: "fgets(pw, sizeof pw, stdin);",
  },
  {
    code: ["int done = 3, total = 4;", "double pct = done / total * 100;"],
    line: [2, 1],
    why: "done / total is a division of two ints, so it is 0 before anything is multiplied. 75% done reads as 0.",
    fix: "double pct = 100.0 * done / total;",
  },
  {
    code: ["double x = 0.1 + 0.2;", "if (x == 0.3)", '    puts("math works");'],
    line: 2,
    why: "0.1, 0.2 and 0.3 have no exact form in binary. The sum is 0.30000000000000004, and == wants every bit the same.",
    fix: "if (fabs(x - 0.3) < 1e-9)",
  },
  {
    code: ['char s[] = "phantom";', "memcpy(s + 1, s, 6);"],
    line: 2,
    why: "The two ranges overlap, and memcpy is free to copy in any order when they do. It may copy a byte it has already written over.",
    fix: "memmove(s + 1, s, 6);",
  },
];

const KEY = "phantomptr.site.daily";
const FIRST = 20808; // 21 Dec 2026, as days since 1970: that day's is #1
const pad2 = (n) => String(n).padStart(2, "0");
/** A date in the visitor's own calendar, and how many days it is since 1970. */
const dayOf = (d) => ({ key: `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`, no: Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400e3) });

/** What this browser remembers: the last day played, and the counts. */
export function dailyState() {
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(KEY)) ?? {};
  } catch {
    /* no storage: nothing remembered */
  }
  const today = dayOf(new Date());
  const yesterday = dayOf(new Date(Date.now() - 86400e3));
  const streak = saved.day === today.key || saved.day === yesterday.key ? (saved.streak ?? 0) : 0;
  return { today, played: saved.day === today.key, right: !!saved.right, streak, best: saved.best ?? 0, caught: saved.caught ?? 0 };
}

const days = (n) => `${n} day${n === 1 ? "" : "s"}`;

export function startDaily({ print, earn, over }) {
  const state = dailyState();
  const number = Math.max(1, state.today.no - FIRST + 1);
  const bug = BUGS[((state.today.no % BUGS.length) + BUGS.length) % BUGS.length];
  const lines = [].concat(bug.line);
  const tally = (s) => print(`${days(s.streak)} in a row, best ${s.best}. Caught ${s.caught} so far.`, "dim");

  if (state.played) {
    print(`You have had today's (#${number}): ${state.right ? "caught" : "it got away"}.`);
    tally(state);
    print("The next one is here after midnight.", "dim");
    over();
    return null;
  }

  print(`bug #${number}. One line has to change. Which one?`, "hi");
  bug.code.forEach((text, i) => print(`  ${i + 1}  ${text}`));
  print(`A line number (1 to ${bug.code.length}). One answer a day; q leaves it for later.`, "dim");

  return (text) => {
    if (/^(q|quit|exit)$/i.test(text)) {
      print("It will still be here today.", "dim");
      return over();
    }
    const n = Number(text);
    if (!Number.isInteger(n) || n < 1 || n > bug.code.length) return print(`A line number, 1 to ${bug.code.length}.`, "dim");
    const right = lines.includes(n);
    print(right ? `Caught. Line ${n}.` : `It got away. It was line ${lines[0]}.`, right ? "hi" : "err");
    print(bug.why);
    print(`  fix: ${bug.fix}`, "dim");
    const streak = state.streak + 1;
    const next = { day: state.today.key, right, streak, best: Math.max(state.best, streak), caught: state.caught + (right ? 1 : 0) };
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* private mode: it counts until the page is closed */
    }
    tally(next);
    print(`phantomptr.com bug #${number}: ${right ? "caught" : "got away"}, ${days(streak)} in a row`, "dim");
    dispatchEvent(new CustomEvent("phantomptr:daily"));
    if (right) earn("daily");
    if (streak >= 7) earn("streak");
    over();
  };
}
