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
    let frame = 0, playing = true, last = 0, hold = 0;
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
    return { redraw: () => show(frame) };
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

  return { css, withAlpha, canvas, player, view3d, line, disc, drawSolids, grid };
})();
