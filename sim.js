// Small, dependency-free players for the recorded simulations on these pages.
// Every frame drawn here was recorded from my own runtimes (see each page).
"use strict";

const Sim = (() => {
  const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  function withAlpha(color, a) {
    // color is #rrggbb from the CSS variables
    const n = parseInt(color.slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }

  // A canvas that keeps a fixed aspect ratio and a sharp backing store.
  function canvas(container, aspect, draw) {
    const c = document.createElement("canvas");
    container.prepend(c);
    const ctx = c.getContext("2d");
    function resize() {
      const w = c.clientWidth, h = Math.round(w / aspect), d = window.devicePixelRatio || 1;
      c.style.height = h + "px";
      c.width = Math.round(w * d); c.height = Math.round(h * d);
      ctx.setTransform(d, 0, 0, d, 0, 0);
      draw();
    }
    new ResizeObserver(resize).observe(c);
    matchMedia("(prefers-color-scheme: dark)").addEventListener("change", draw);
    return { el: c, ctx, w: () => c.clientWidth, h: () => c.clientHeight };
  }

  // Play / pause, scrubber, speed and a readout under a canvas.
  // markers: optional [{label, frame}] shown as buttons that jump to that frame.
  function player(container, count, fps, onFrame, label, markers) {
    const bar = document.createElement("div");
    bar.className = "controls";
    bar.innerHTML = '<button type="button">Pause</button><input type="range" min="0" step="1" aria-label="frame">' +
                    '<select aria-label="speed"><option value="0.5">0.5×</option><option value="1" selected>1×</option>' +
                    '<option value="2">2×</option></select><span class="readout"></span>';
    container.append(bar);
    const [btn, range, speed, readout] = bar.children;
    range.max = count - 1;
    let chips = [];
    if (markers && markers.length) {
      const row = document.createElement("div");
      row.className = "chips";
      markers.forEach((m) => {
        const b = document.createElement("button");
        b.type = "button"; b.textContent = m.label;
        b.onclick = () => { setPlaying(false); show(m.frame); };
        row.append(b);
        chips.push([m, b]);
      });
      container.append(row);
    }
    let frame = 0, playing = true, last = 0, hold = 0, dead = false;
    function show(f) {
      frame = f; range.value = f; onFrame(f);
      readout.textContent = label ? label(f) : `${f + 1} / ${count}`;
      let current = null;
      for (const [m] of chips) if (m.frame <= f) current = m;
      for (const [m, b] of chips) b.classList.toggle("on", m === current);
    }
    function setPlaying(p) { playing = p; btn.textContent = p ? "Pause" : "Play"; }
    btn.onclick = () => setPlaying(!playing);
    range.oninput = () => { setPlaying(false); show(+range.value); };
    // Only animate while visible, and respect reduced motion.
    let visible = true;
    new IntersectionObserver((e) => { visible = e[0].isIntersecting; }).observe(container);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) setPlaying(false);
    function tick(t) {
      if (dead) return;
      if (playing && visible && t - last >= 1000 / (fps * +speed.value)) {
        last = t;
        if (frame === count - 1) {
          if (++hold > fps * 1.5) { hold = 0; show(0); }   // pause on the last frame, then loop
        } else show(frame + 1);
      }
      requestAnimationFrame(tick);
    }
    show(0);
    requestAnimationFrame(tick);
    return { redraw: () => show(frame), stop: () => { dead = true; } };
  }

  // Orthographic 3-D view, z up, drag to orbit.
  function view3d(cv, center, scale, onChange) {
    const v = { az: -0.9, el: 0.45, center, scale };
    let drag = null;
    cv.el.addEventListener("pointerdown", (e) => { drag = [e.clientX, e.clientY]; cv.el.setPointerCapture(e.pointerId); });
    cv.el.addEventListener("pointerup", () => { drag = null; });
    cv.el.addEventListener("pointermove", (e) => {
      if (!drag) return;
      v.az -= (e.clientX - drag[0]) * 0.01;
      v.el = Math.max(-0.2, Math.min(1.5, v.el + (e.clientY - drag[1]) * 0.01));
      drag = [e.clientX, e.clientY];
      onChange();
    });
    cv.el.style.cursor = "grab";
    v.project = (p) => {
      const x = p[0] - center[0], y = p[1] - center[1], z = p[2] - center[2];
      const ca = Math.cos(v.az), sa = Math.sin(v.az), ce = Math.cos(v.el), se = Math.sin(v.el);
      const rx = ca * x - sa * y, ry = sa * x + ca * y;          // rotate about z
      const sx = rx, sy = -se * ry + ce * z, depth = ce * ry + se * z;
      const k = v.scale * cv.w();
      return [cv.w() / 2 + k * sx, cv.h() * 0.5 - k * sy, depth];
    };
    v.pixels = (len) => len * v.scale * cv.w();
    return v;
  }

  function line(ctx, pts, color, width, dash) {
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash(dash || []);
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.stroke(); ctx.setLineDash([]);
  }

  function disc(ctx, p, r, fill, stroke) {
    ctx.beginPath(); ctx.arc(p[0], p[1], Math.max(r, 0.5), 0, 2 * Math.PI);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); }
  }

  // The 8 corners of an axis-aligned box (link frame) carried into the world by [R(9), p(3)].
  function boxCorners(pose, lo, hi) {
    const out = [];
    for (const x of [lo[0], hi[0]]) for (const y of [lo[1], hi[1]]) for (const z of [lo[2], hi[2]])
      out.push([pose[0] * x + pose[1] * y + pose[2] * z + pose[9],
                pose[3] * x + pose[4] * y + pose[5] * z + pose[10],
                pose[6] * x + pose[7] * y + pose[8] * z + pose[11]]);
    return out;
  }
  const FACES = [[0, 1, 3, 2], [4, 5, 7, 6], [0, 1, 5, 4], [2, 3, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5]];

  // Draw boxes and spheres back to front (painter's algorithm on centre depth).
  function drawSolids(ctx, v, boxes, spheres, colors) {
    const items = [];
    for (const b of boxes) {
      const pts = boxCorners(b.pose, b.lo, b.hi).map(v.project);
      const depth = pts.reduce((s, p) => s + p[2], 0) / 8;
      items.push({ depth, draw: () => {
        const faces = FACES.map((f) => ({ f, d: f.reduce((s, i) => s + pts[i][2], 0) / 4 }))
                           .sort((a, b2) => a.d - b2.d);
        for (const { f } of faces) {
          ctx.beginPath();
          f.forEach((i, k) => (k ? ctx.lineTo(pts[i][0], pts[i][1]) : ctx.moveTo(pts[i][0], pts[i][1])));
          ctx.closePath();
          ctx.fillStyle = b.fill || colors.box; ctx.fill();
          ctx.strokeStyle = colors.edge; ctx.lineWidth = 1; ctx.stroke();
        }
      } });
    }
    for (const s of spheres) {
      const p = v.project(s.center);
      items.push({ depth: p[2], draw: () => {
        const r = v.pixels(s.radius);
        const g = ctx.createRadialGradient(p[0] - r / 3, p[1] - r / 3, r / 6, p[0], p[1], r);
        g.addColorStop(0, colors.sphereHi); g.addColorStop(1, colors.sphere);
        disc(ctx, p, r, g, null);
      } });
    }
    items.sort((a, b) => a.depth - b.depth).forEach((i) => i.draw());
  }

  function grid(ctx, v, x0, x1, y0, y1, step, color) {
    for (let x = x0; x <= x1 + 1e-9; x += step) line(ctx, [v.project([x, y0, 0]), v.project([x, y1, 0])], color, 1);
    for (let y = y0; y <= y1 + 1e-9; y += step) line(ctx, [v.project([x0, y, 0]), v.project([x1, y, 0])], color, 1);
  }

  // A small line chart in the rectangle (x, y, w, h). series: [{color, data: [numbers], label}].
  // A vertical cursor marks `at`. Values past a series' end are simply not drawn.
  function chart(ctx, x, y, w, h, series, at, o) {
    const n = Math.max(...series.map((s) => s.data.length));
    const all = series.flatMap((s) => s.data).filter(Number.isFinite);
    let lo = o.min !== undefined ? o.min : Math.min(...all), hi = o.max !== undefined ? o.max : Math.max(...all);
    if (hi - lo < 1e-9) { hi += 1; lo -= 1; }
    const X = (i) => x + (i / Math.max(1, (o.count || n) - 1)) * w;
    const Y = (v) => y + h - (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo) * h;
    ctx.strokeStyle = css("--rule"); ctx.lineWidth = 1; ctx.strokeRect(x, y, w, h);
    if (lo < 0 && hi > 0) line(ctx, [[x, Y(0)], [x + w, Y(0)]], css("--rule"), 1, [3, 3]);
    ctx.fillStyle = css("--muted"); ctx.font = "12px system-ui";
    ctx.textAlign = "right"; ctx.fillText(o.fmt ? o.fmt(hi) : hi.toFixed(2), x - 4, y + 10);
    ctx.fillText(o.fmt ? o.fmt(lo) : lo.toFixed(2), x - 4, y + h);
    ctx.textAlign = "left"; if (o.title) ctx.fillText(o.title, x + 6, y + 14);
    if (o.xlabel) { ctx.textAlign = "right"; ctx.fillText(o.xlabel, x + w, y + h + 14); ctx.textAlign = "left"; }
    for (const s of series) {
      ctx.strokeStyle = s.color; ctx.lineWidth = 2; ctx.beginPath();
      let pen = false;
      s.data.forEach((v, i) => {
        if (!Number.isFinite(v)) { pen = false; return; }
        pen ? ctx.lineTo(X(i), Y(v)) : ctx.moveTo(X(i), Y(v)); pen = true;
      });
      ctx.stroke();
      if (at < s.data.length && Number.isFinite(s.data[at])) disc(ctx, [X(at), Y(s.data[at])], 3.5, s.color, null);
    }
    line(ctx, [[X(at), y], [X(at), y + h]], withAlpha(css("--ink"), 0.35), 1);
  }

  // Planar arm from joint points [[x, y], ...] in world metres; P maps world to pixels.
  function arm2d(ctx, pts, P, color, width) {
    const px = pts.map((p) => P(p[0], p[1]));
    line(ctx, px, color, width || 5);
    px.forEach((p, i) => disc(ctx, p, i === 0 ? 6 : 4, i === 0 ? css("--ink") : color, css("--bg")));
  }

  // Toggle buttons. options: [{key, label, color?}]; multi: several may be on.
  function toggles(container, options, initial, multi, onChange) {
    const row = document.createElement("div");
    row.className = "toggles";
    let on = new Set(initial);
    options.forEach((o) => {
      const b = document.createElement("button");
      b.type = "button"; b.dataset.key = o.key;
      b.innerHTML = (o.color ? `<i style="background:${o.color}"></i>` : "") + o.label;
      b.onclick = () => {
        if (multi) { on.has(o.key) ? (on.size > 1 && on.delete(o.key)) : on.add(o.key); }
        else on = new Set([o.key]);
        paint(); onChange(multi ? [...on] : o.key);
      };
      row.append(b);
    });
    function paint() { for (const b of row.children) b.setAttribute("aria-pressed", on.has(b.dataset.key)); }
    paint();
    container.append(row);
    return row;
  }

  return { css, withAlpha, canvas, player, view3d, line, disc, drawSolids, grid, chart, arm2d, toggles };
})();
