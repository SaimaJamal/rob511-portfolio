"use strict";
// Queue Too? demo: a pretend office hours video call with a working question sidebar.
// Grouping, matching and ordering come from pool.js. One real second is one minute of office hours.
{
  const root = document.getElementById("demo"), T = Pool.TOPICS;
  const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
  const btn = (text, fn, cls) => { const b = el("button", cls || "", text); b.type = "button"; b.onclick = fn; return b; };
  const many = (n, one, more) => `${n} ${n === 1 ? one : more || one + "s"}`;
  let S, live = [], sig = "";
  function fresh(cls) {
    let n = 0; const C = Pool.CLASSES[cls];
    S = { cls, people: Pool.people(cls).map((p) => ({ ...p, no: ++n })), done: C.answered.map(([topic, n]) => ({ topic, n })), tab: "ask", gsi: false, consent: null, run: false, clock: 0, ask: null, me: null,
      now: { topic: null, people: [{ no: ++n, text: "Debugging one-on-one" }], left: 5, all: 5 }, after: null, note: "", noteT: 0, no: n, later: [] };
  }
  const label = (g) => g.topic && T[g.topic] ? T[g.topic].label : g.people[0].text;
  const color = (p) => p.topic && T[p.topic] && p.pooled ? T[p.topic].color : "#8b9099";
  const groups = () => Pool.order(S.people).groups;
  const say = (t) => { S.note = t; S.noteT = 6; };
  const answered = (topic) => topic && S.done.find((d) => d.topic === topic);
  const inPool = (topic) => topic ? S.people.filter((p) => p.topic === topic && p.pooled && !p.me).length : 0;
  const wait = (topic, pooled) => {  // minutes until a new question like this would be reached
    const y = { topic, pooled, waited: 0, text: "" }; return (S.now ? S.now.left : 0) + Pool.order([...S.people, y]).groups.find((g) => g.people.includes(y)).start;
  };
  const myGroup = () => groups().find((g) => g.people.includes(S.me));

  function ask(text) {
    text = text.trim(); if (!text) return;
    const priv = Pool.isPrivate(text); S.ask = { text, topic: priv ? null : Pool.match(text, S.cls), priv, seen: false }; S.after = null; S.run = true; render(true);
  }
  function join(pooled) {
    let topic = S.ask.topic;
    if (!topic && pooled) { topic = "new" + S.clock; T[topic] = { label: S.ask.text, color: "#22d3ee", cls: S.cls, strong: "", weak: "", hint: "Your instructor's answer would be summarized here." }; S.later.push({ at: S.clock + 4, topic }); }
    if (topic && pooled && T[topic] && !topic.startsWith("new")) S.later.push({ at: S.clock + 3, topic });
    S.me = { no: "you", me: true, text: S.ask.text, topic, pooled, waited: 0 }; S.people.push(S.me); S.ask = null; render(true);
  }
  function leave(t) { S.people = S.people.filter((p) => p !== S.me); S.me = null; S.ask = S.after = null; say(t); render(true); }
  function start() {
    const g = groups()[0]; if (!g) { S.now = null; return; }
    S.people = S.people.filter((p) => !g.people.includes(p)); const all = g.people.length > 1 ? Pool.GROUP : Pool.ONE;
    S.now = { topic: g.people[0].pooled ? g.topic : null, people: g.people, left: all, all };
    if (g.people.includes(S.me)) { say("It's your turn!"); S.tab = "ask"; }
  }
  function finish() {
    const g = S.now; if (!g) return start();
    if (g.topic) { const d = answered(g.topic); if (d) d.n += g.people.length; else S.done.unshift({ topic: g.topic, n: g.people.length, isNew: true }); }
    if (S.me && g.people.includes(S.me)) { S.after = { text: S.me.text, topic: g.topic, n: g.people.length }; S.me = null; }
    start();
  }
  function tick() {
    if (S.noteT && !--S.noteT) S.note = "";
    if (S.run && !S.gsi && (S.now || S.people.length)) {
      S.clock++; S.people.forEach((p) => p.waited++);
      S.later = S.later.filter((l) => {
        if (l.at > S.clock) return true;
        if (S.me && S.people.includes(S.me) && S.me.topic === l.topic) { S.people.push({ no: ++S.no, text: "Same question here!", topic: l.topic, pooled: true, waited: 0 }); say("Someone just joined your pool. Your group moves up faster now."); }
        return false;
      });
      if (S.now) { if (--S.now.left <= 0) finish(); } else start();
    }
    render(false);
  }

  // ---- drawing: rebuild only when something structural changed, so typing and clicks are never interrupted ----
  const text = (tag, cls, fn) => { const e = el(tag, cls); const u = () => { const t = fn(); if (e.textContent !== t) e.textContent = t; }; live.push(u); u(); return e; };
  function askTab() {
    const out = [], bubble = (...k) => el("div", "msg", ...k), P = (t, c) => el("p", c || "", t);
    if (S.consent === null) {
      const choose = (v) => () => { S.consent = v; S.run = true; render(true); };
      out.push(bubble(P("Hi! I'm Queue Too? I look for people with the same question, so nobody waits alone."), P("This session can be recorded to write a summary for the class. The recording is deleted within 24 hours, and no names are kept. Is that OK with you?"),
        el("div", "acts", btn("Yes, that's fine", choose(true), "main"), btn("No, leave me out of the recording", choose(false)))));
      return out;
    }
    if (S.me) {
      const turn = S.now && S.now.people.includes(S.me), b = bubble(); out.push(el("div", "msg mine", S.me.text), b);
      if (turn) b.append(P("It's your turn. The GSI is answering " + (S.now.people.length > 1 ? `your whole pool of ${S.now.people.length} right now.` : "you one-on-one right now.")));
      else {
        b.append(text("p", "", () => { const k = groups().findIndex((x) => x.people.includes(S.me)), g = groups()[k]; if (!g) return ""; return (g.people.length > 1 ? `You're in a pool of ${g.people.length}. ` : "You're in the queue. ") + (k ? `${many(k, "conversation")} ahead of you after this one.` : "You're next!"); }),
          text("p", "dim", () => { const g = myGroup(); return g ? `About ${(S.now ? S.now.left : 0) + g.start} minutes to go` : ""; }),
          el("div", "acts", btn("See where I am in the queue", () => { S.tab = "queue"; render(true); }), btn("Never mind, I figured it out", () => leave("Nice! You left the queue."))));
      }
      return out;
    }
    if (S.after) {
      const a = S.after, b = bubble(P(a.n > 1 ? `Answered once, for all ${a.n} of you. Did that help?` : "Did that help?"));
      if (a.topic) b.append(el("p", "q", T[a.topic].hint));
      b.append(el("div", "acts", btn("Yes, I get it now", () => leave("Great! The summary is in the Answered tab."), "main"), btn("Not quite, I want 1-on-1 time", () => { S.ask = { text: a.text, topic: null }; S.after = null; join(false); })));
      out.push(b); return out;
    }
    if (S.ask) {
      const a = S.ask, was = answered(a.topic), n = inPool(a.topic), b = bubble(); out.push(el("div", "msg mine", a.text), b);
      const change = btn("Ask something else", () => { S.ask = null; render(true); });
      if (a.priv) b.append(P("That sounds personal, so I won't pool it or put it in the summary."), el("div", "acts", btn(`Wait for 1-on-1 (about ${wait(null, false)} min)`, () => join(false), "main"), change));
      else if (a.topic && T[a.topic].info) b.append(P("Quick one! No need to wait in line for this."), el("p", "q", T[a.topic].hint),
        el("div", "acts", btn(T[a.topic].notify ? "Tell me when it's up" : "Got it, thanks", () => leave(T[a.topic].notify ? "OK! You'll get a message when it's posted." : "Answered in seconds, no queue."), "main"), btn(`I still need a person (about ${wait(null, false)} min)`, () => join(false)), change));
      else if (was && !a.seen) b.append(P(`Good news: this was already answered today, for ${many(was.n, "person", "people")}.`), el("p", "q", T[a.topic].hint),
        el("div", "acts", btn("That helps, I don't need to wait", () => leave("Solved without waiting!"), "main"), btn("I'm still stuck", () => { a.seen = true; render(true); }), change));
      else if (n) b.append(P(`Your question matches ${many(n, "other person", "other people")}: ${T[a.topic].label}. Want to join the pool and get it answered together?`),
        el("div", "acts", btn(`Join the pool (about ${wait(a.topic, true)} min)`, () => join(true), "main"), btn(`Stay in the queue for 1-on-1 (about ${wait(null, false)} min)`, () => join(false)), change));
      else b.append(P(a.seen ? "No problem. You can wait for the GSI." : "Nobody else has asked this yet. If you start a pool, anyone who asks the same thing can join you."),
        el("div", "acts", btn(`Start a pool (about ${wait("solo", true)} min)`, () => join(true), "main"), btn(`Wait for 1-on-1 (about ${wait(null, false)} min)`, () => join(false)), change));
      return out;
    }
    const i = el("input"), hint = el("p", "hint"), f = el("form", "", i, Object.assign(el("button", "main", "Ask"), { type: "submit" }));
    i.placeholder = "What are you stuck on?"; i.setAttribute("aria-label", "What are you stuck on?"); i.maxLength = 120; hint.setAttribute("aria-live", "polite");
    i.oninput = () => {
      const t = Pool.isPrivate(i.value) ? null : Pool.match(i.value, S.cls), n = inPool(t);
      hint.textContent = t && T[t].info ? `✓ Quick answer ready: ${T[t].label}` : answered(t) ? `✓ Already answered today: ${T[t].label}` : n ? `${many(n, "person is", "people are")} asking about this: ${T[t].label}` : "";
    };
    f.onsubmit = (e) => { e.preventDefault(); ask(i.value); };
    out.push(bubble(P("What do you need? I can answer quick course questions right away. For the rest, I'll check whether it was already answered or someone else is asking too.")), f, hint, el("p", "dim", "Or try one of these:"),
      el("div", "chips2", ...Pool.CLASSES[S.cls].tries.map((t) => btn(t, () => ask(t)))));
    return out;
  }
  function queueTab() {
    const gs = groups(), out = [el("p", "dim", gs.length ? `${many(S.people.length, "person", "people")} waiting, but only ${many(gs.length, "conversation")}. Next up is whoever has waited the most minutes in total.` : "The queue is empty.")];
    gs.forEach((g, k) => {
      const total = () => g.people.reduce((s, p) => s + p.waited, 0), d = el("div", "pool" + (g.people.includes(S.me) ? " me" : "")), p0 = g.people[0]; d.style.borderLeftColor = color(p0);
      d.append(el("b", "", `${k + 1}. ${p0.me && g.people.length === 1 ? "You" : g.people.length > 1 ? label(g) : Pool.isPrivate(p0.text) ? "Private question" : p0.text}`),
        text("span", "dim", () => `${g.people.length > 1 ? `${g.people.length} people` : "1-on-1"} · ${total()} min waited in total`));
      if (S.gsi && !k) d.append(el("br"), btn(g.people.length > 1 ? `Answer all ${g.people.length} at once` : "Answer", () => { finish(); render(true); }, "main"));
      out.push(d);
    });
    return out;
  }
  function doneTab() {
    const out = [el("p", "dim", "Answered so far. After office hours, this becomes the FAQ on Piazza, once the instructor has checked it.")];
    S.done.forEach((d, k) => { const x = el("details", "", el("summary", "", T[d.topic].label), el("p", "", T[d.topic].hint), el("p", "dim", `Answered once for ${many(d.n, "person", "people")}`)); x.open = !k; out.push(x); });
    out.push(el("p", "dim", "Quick course questions"));
    Object.values(T).filter((t) => t.info && (!t.cls || t.cls === S.cls)).forEach((t) => out.push(el("details", "", el("summary", "", t.label), el("p", "", t.hint))));
    return out;
  }
  function render(force) {
    const gs = groups(), now = S.now, s = JSON.stringify([S.cls, S.tab, S.gsi, S.consent, S.run, S.note, S.ask, S.after, S.me && S.me.text, now && now.people.map((p) => p.no), gs.map((g) => g.people.map((p) => p.no)), S.done.length]);
    if (!force && s === sig) { live.forEach((u) => u()); return; }
    const typed = root.querySelector(".side input"), keep = !force && typed ? { v: typed.value, f: document.activeElement === typed, s: typed.selectionStart } : null, old = root.querySelector(".body"), scroll = !force && old ? old.scrollTop : 0;
    sig = s; live = [];
    const rec = el("span", "rec" + (S.consent !== null ? " on" : ""), S.consent === null ? "Not recording" : S.consent ? "Recording, deleted within 24 h" : "Recording others, not you");
    const pick = el("span", "pick", ...Object.entries(Pool.CLASSES).map(([k, c]) => { const b = btn(c.tab, () => { fresh(k); render(true); }); b.setAttribute("aria-pressed", S.cls === k); return b; }));
    const top = el("div", "top", el("b", "", Pool.CLASSES[S.cls].title), pick, rec, text("span", "rec", () => `${S.clock} min`));
    const talk = now ? now.people : [], you = talk.includes(S.me), sp = el("div", "speaker" + (now ? " live" : "")), inner = el("div", "", el("div", "face", "GSI"));
    if (now) {
      const bar = el("i"); live.push(() => { bar.style.width = 100 * (1 - now.left / now.all) + "%"; }); bar.style.width = 100 * (1 - now.left / now.all) + "%";
      inner.append(el("p", "big", you ? "Answering you" + (talk.length > 1 ? ` and ${many(talk.length - 1, "other person", "other people")}` : "") : talk.length > 1 ? `Answering ${talk.length} people at once` : "Helping one person"),
        el("p", "dim", now.topic ? T[now.topic].label : "One-on-one question"), el("div", "prog", bar));
    } else inner.append(el("p", "big", "Queue clear!"), el("p", "dim", "Everyone has been helped."));
    sp.append(inner, el("span", "tag", "GSI"));
    const all = [...talk, ...S.people].slice(0, 21), tiles = el("div", "tiles", ...all.map((p) => { const d = el("i"); d.style.background = color(p); return el("div", "tile" + (talk.includes(p) ? " talk" : "") + (p.me ? " you" : ""), el("span", "", d, p.me ? "You" : "Student")); }));
    if (!S.me) { const d = el("i"); d.style.background = "#fb923c"; tiles.append(el("div", "tile you", el("span", "", d, "You"))); }
    const tab = (k, t) => { const b = btn(t, () => { S.tab = k; render(true); }); b.setAttribute("role", "tab"); b.setAttribute("aria-selected", S.tab === k); return b; };
    const tabs = el("div", "tabs", ...(S.gsi ? [] : [tab("ask", "Ask")]), tab("queue", `Queue (${gs.length})`), tab("done", `Answered (${S.done.length})`)); tabs.setAttribute("role", "tablist");
    const body = el("div", "body", ...(S.tab === "ask" ? askTab() : S.tab === "queue" ? queueTab() : doneTab())), toast = el("div", "toast", S.note); toast.setAttribute("role", "status");
    const bar2 = el("div", "bar2", btn(S.run ? "Pause" : "Play", () => { S.run = !S.run; render(true); }), btn("Skip to next answer", () => { S.run = true; finish(); render(true); }), btn(S.gsi ? "Back to student view" : "Switch to GSI view", () => { S.gsi = !S.gsi; S.tab = S.gsi ? "queue" : "ask"; render(true); }), btn("Start over", () => { fresh(S.cls); render(true); }));
    if (S.gsi) bar2.children[0].remove(), bar2.children[0].remove();
    root.replaceChildren(top, el("div", "stage", sp, tiles), el("div", "side", el("div", "head", S.gsi ? "Queue Too? · GSI view" : "Queue Too?"), tabs, body, toast), bar2);
    body.scrollTop = scroll;
    const i = root.querySelector(".side input"); if (keep && i) { i.value = keep.v; i.oninput(); if (keep.f) { i.focus({ preventScroll: true }); i.setSelectionRange(keep.s, keep.s); } }
  }
  fresh("p1"); render(true);
  const timer = setInterval(tick, 1000);
  window.QueueDemo = { tick, state: () => S, stop: () => clearInterval(timer) };  // for testing
}
