"use strict";
// Queue Too?: the example queue, the matching and the scheduling used by the demo page and the pitch video.
const Pool = (() => {
  const TOPICS = {
    crash: { label: "Crash when deleting a node", color: "#3b82f6", words: "segfault segmentation crash crashes delete deleting remove node list linked pointer null" },
    grader: { label: "Passes locally, fails the autograder", color: "#f59e0b", words: "autograder grader locally local hidden submit submission passes fails failing test tests" },
    slow: { label: "Code is too slow", color: "#a855f7", words: "slow time timeout limit exceeded runtime fast faster complexity big loop nested" },
    setup: { label: "Project will not build", color: "#14b8a6", words: "build compile compiler make makefile install setup version header", answered: "Run the setup script again from the project folder, then open a new terminal. The old window keeps the old settings." },
  };
  // [what they typed, topic or null for a one-on-one question, minutes already waited]
  const QUEUE = [
    ["My list crashes when I delete a node", "crash", 24], ["Passes on my laptop, fails the autograder", "grader", 22], ["Can you look at my design?", null, 21],
    ["Segfault in remove()", "crash", 19], ["Hidden test 4 keeps failing", "grader", 17], ["Time limit exceeded on the big input", "slow", 15],
    ["Null pointer after deleting the head", "crash", 13], ["Question about my grade", null, 11], ["Autograder says 0 but it works locally", "grader", 9],
    ["Why does my loop take so long?", "slow", 7], ["Delete works once, then crashes", "crash", 5], ["Local tests pass, submission fails", "grader", 4], ["Git merge conflict with my partner", null, 2],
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
  function match(text) {
    const w = new Set(text.toLowerCase().split(/[^a-z]+/)); let best = null, score = 0;
    for (const [k, t] of Object.entries(TOPICS)) { const s = t.words.split(" ").filter((x) => w.has(x)).length; if (s > score) { score = s; best = k; } }
    return best;
  }
  // One at a time versus pooled, for everyone in line (average extra minutes until helped, and GSI minutes).
  function compare(list) {
    const n = list.length, o = order(list);
    return { n, oneAvg: ONE * (n - 1) / 2, oneTotal: ONE * n, poolAvg: o.groups.reduce((s, g) => s + g.start * g.people.length, 0) / n, poolTotal: o.total, groups: o.groups };
  }
  return { TOPICS, QUEUE, ONE, GROUP, order, people, match, compare };
})();
