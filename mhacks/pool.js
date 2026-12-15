"use strict";
// Queue Too?: the example queue, the matching and the scheduling used by the demo page and the pitch video.
const Pool = (() => {
  // Example Project 1 questions, written from the assignment spec. "hint" is what the summary would say: an idea, never a solution.
  const TOPICS = {
    frame: { label: "Gateway hangs or cuts off big messages", color: "#3b82f6", strong: "gateway recv socket tcp cut truncated newline partial buffer hang json", weak: "message messages big large long half stuck small read",
      hint: "TCP is a stream, not a list of messages. One read can hold half a message, or two. What in the protocol marks where a message ends?" },
    index: { label: "Map is flipped or cells are off", color: "#f59e0b", strong: "flip flipped origin wall walls rotated mirrored row column index", weak: "map cell cells wrong start negative grid coordinate through",
      hint: "Work one cell by hand: which cell is data[width]? Then try a point left of the origin. Do floor and int treat negative numbers the same way?" },
    heur: { label: "A* path is not the shortest", color: "#a855f7", strong: "heuristic manhattan euclidean shortest admissible optimal astar", weak: "path longer long diagonal slow cost search a",
      hint: "Check two things: how the robot is allowed to move, and whether your heuristic can ever be bigger than the true number of steps left." },
    heap: { label: "How to tell if a heap is valid", color: "#14b8a6", strong: "heap heapify min-heap", weak: "sorted order valid parent child sort",
      hint: "Check every parent against its children, not whether the whole list is in order. A valid heap usually does not look sorted." },
    ids: { label: "Replies go to the wrong client", color: "#ec4899", strong: "client clients reply replies id ids service response", weak: "wrong two other each mixed swapped",
      hint: "Two clients can both pick the same id. What else do you have to remember so that each reply finds its way back?" },
    run: { label: "Works locally, autograder cannot connect", color: "#84cc16", strong: "autograder makefile connect port 9095 locally", weak: "run build make works submit foreground",
      hint: "make run has to stay in the foreground and start everything by itself. Try it from a fresh copy of exactly what you submitted." },
  };
  const ANSWERED = [["heap", 3], ["ids", 2], ["run", 4]];  // already answered before you arrive
  // [what they typed, topic or null for a one-on-one question, minutes already waited]
  const QUEUE = [
    ["My gateway hangs on a big map", "frame", 24], ["My robot drives through walls", "index", 22], ["Can you look at my node design?", null, 21],
    ["JSON error, the message is cut off", "frame", 19], ["The map comes out flipped", "index", 17], ["My A* path is longer than it should be", "heur", 15],
    ["Small messages work, long ones get stuck", "frame", 13], ["Question about my grade", null, 11], ["Wrong cell when the origin is negative", "index", 9],
    ["Manhattan or Euclidean here?", "heur", 7], ["recv only gives me half the message", "frame", 5], ["My path starts in the wrong cell", "index", 4], ["Git merge conflict", null, 2],
  ];
  const ONE = 8, GROUP = 10;  // assumed minutes to answer one person, or one whole pool

  // A binary max-heap: the same structure a best-first search uses to pick what to expand next.
  class Heap {
    constructor() { this.a = []; }
    push(key, item) {
      const a = this.a; let i = a.push({ key, item }) - 1;
      while (i > 0) { const p = (i - 1) >> 1; if (a[p].key >= a[i].key) break; [a[p], a[i]] = [a[i], a[p]]; i = p; }
    }
    pop() {
      const a = this.a, top = a[0], last = a.pop();
      if (a.length) {
        a[0] = last;
        for (let i = 0; ;) {
          let m = i; const l = 2 * i + 1, r = l + 1;
          if (l < a.length && a[l].key > a[m].key) m = l;
          if (r < a.length && a[r].key > a[m].key) m = r;
          if (m === i) break;
          [a[m], a[i]] = [a[i], a[m]]; i = m;
        }
      }
      return top && top.item;
    }
    get size() { return this.a.length; }
  }
  // people: [{topic, waited, pooled}] -> groups in the order the GSI should take them: most total minutes waited first.
  function order(people) {
    const g = new Map();
    people.forEach((p, i) => { const k = p.topic && p.pooled ? p.topic : "solo" + i; if (!g.has(k)) g.set(k, { topic: p.topic, people: [] }); g.get(k).people.push(p); });
    const h = new Heap(); for (const x of g.values()) h.push(x.people.reduce((s, p) => s + p.waited, 0), x);
    const out = []; let t = 0;
    while (h.size) { const x = h.pop(); x.start = t; t += x.people.length > 1 ? GROUP : ONE; out.push(x); }
    return { groups: out, total: t };
  }
  const people = () => QUEUE.map(([text, topic, waited]) => ({ text, topic, waited, pooled: true }));
  const words = (t) => new Set(t.toLowerCase().replace(/a\s*\*/g, " astar ").replace(/a[\s-]star/g, " astar ").split(/[^a-z0-9-]+/).filter(Boolean));
  const has = (w, x) => w.has(x) || w.has(x + "s") || w.has(x + "es");
  // Best topic for a question: a telling word counts 2, a common word 1, and it takes at least 2 to match.
  function match(text) {
    const w = words(text); let best = null, score = 1;
    for (const [k, t] of Object.entries(TOPICS)) {
      const s = 2 * t.strong.split(" ").filter((x) => has(w, x)).length + t.weak.split(" ").filter((x) => has(w, x)).length;
      if (s > score) { score = s; best = k; }
    }
    return best;
  }
  const isPrivate = (text) => /\b(grade|grades|regrade|extension|accommodation|personal|sick|private)\b/i.test(text);
  // One at a time versus pooled, for everyone in line (average extra minutes until helped, and GSI minutes).
  function compare(list) {
    const n = list.length, o = order(list);
    return { n, oneAvg: ONE * (n - 1) / 2, oneTotal: ONE * n, poolAvg: o.groups.reduce((s, g) => s + g.start * g.people.length, 0) / n, poolTotal: o.total, groups: o.groups };
  }
  return { TOPICS, ANSWERED, QUEUE, ONE, GROUP, order, people, match, isPrivate, compare };
})();
