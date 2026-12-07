/*
 * A living sky after Van Gogh's "The Starry Night" (1889, public domain).
 * Brush strokes are particles flowing through a noise field bent by swirls,
 * stars, the moon and your cursor. Hills, village and cypress sit on a second canvas.
 */
(() => {
  "use strict";

  const sky = document.getElementById("sky");
  const land = document.getElementById("land");
  const sctx = sky.getContext("2d");
  const lctx = land.getContext("2d");
  const REDUCE = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- Perlin-style gradient noise ---------- */
  const perm = new Uint8Array(512);
  {
    const p = Array.from({ length: 256 }, (_, i) => i);
    for (let i = 255; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [p[i], p[j]] = [p[j], p[i]]; }
    for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  }
  const grad = (h, x, y) => { const a = h * 0.0245436926; return Math.cos(a) * x + Math.sin(a) * y; };
  const fade = (v) => v * v * v * (v * (v * 6 - 15) + 10);
  function noise(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const X = xi & 255, Y = yi & 255;
    x -= xi; y -= yi;
    const u = fade(x), v = fade(y);
    const aa = perm[X + perm[Y]], ab = perm[X + perm[Y + 1]];
    const ba = perm[X + 1 + perm[Y]], bb = perm[X + 1 + perm[Y + 1]];
    const l1 = grad(aa, x, y) + u * (grad(ba, x - 1, y) - grad(aa, x, y));
    const l2 = grad(ab, x, y - 1) + u * (grad(bb, x - 1, y - 1) - grad(ab, x, y - 1));
    return l1 + v * (l2 - l1);
  }

  /* ---------- Composition (normalised coordinates) ---------- */
  const STARS = [
    { x: .07, y: .13, r: .034 }, { x: .21, y: .07, r: .025 }, { x: .31, y: .2, r: .03 },
    { x: .5, y: .09, r: .028 }, { x: .64, y: .21, r: .032 }, { x: .75, y: .08, r: .022 },
    { x: .55, y: .38, r: .021 }, { x: .17, y: .33, r: .027 }, { x: .4, y: .44, r: .019 },
    { x: .91, y: .37, r: .025 }
  ];
  const MOON = { x: .87, y: .15, r: .048 };
  const SWIRLS = [
    { x: .43, y: .27, r: .17, s: 1.7 },
    { x: .62, y: .31, r: .12, s: -1.4 },
    { x: .2, y: .2, r: .09, s: 1.0 }
  ];
  // Stars that double as navigation: [star index, section id, label]
  const NAV = [
    [0, "profile", "I · Profile"], [2, "experience", "II · Experience"], [4, "projects", "III · Projects"],
    [3, "skills", "IV · Skills"], [7, "certifications", "V · Certifications"],
    [9, "leadership", "VI · Leadership"], [5, "contact", "VII · Contact"]
  ];

  const PAL = [
    "#0f2458", "#16306e", "#1b3c8a", "#234fa3", "#2f63b8", "#3b78c8", "#5b8fd6", // 0-6 blues
    "#9cc0e8", "#cfe0f2", "#e8f1fb",                                             // 7-9 pales
    "#e8b23a", "#f2c14e", "#f7d65a", "#fff4c2"                                   // 10-13 yellows
  ];
  const HILL_COLS = ["#1a3560", "#22426f", "#2c527f", "#14284d", "#355f87", "#1d3b52", "#24465e"];
  const CYP_COLS = ["#0b1712", "#10221a", "#18301f", "#22402a", "#2d4a2a", "#3d5a2e", "#0e1d2c", "#1c2c3a"];

  let W = 0, H = 0, dpr = 1, M = 1, lw = 3, spd = 1.6;
  let base, hillsCanvas;
  let particles = [];
  let cypress = [];
  const extra = [];               // stars painted by clicks
  const mouse = { x: -9999, y: -9999, str: 0 };
  let t = 0;

  const horizonY = (x) => H * (0.745 + 0.035 * Math.sin((x / W) * 4 + 0.6) + 0.018 * Math.sin((x / W) * 11));
  const allStars = () => {
    const list = STARS.map((s) => ({ x: s.x * W, y: s.y * H, r: s.r * M }));
    for (const e of extra) list.push(e);
    return list;
  };
  let starCache = [];

  /* ---------- Colour & flow ---------- */
  function colorAt(x, y) {
    let best = Infinity;
    for (const s of starCache) {
      const d = Math.hypot(x - s.x, y - s.y) / s.r;
      if (d < best) best = d;
    }
    const md = Math.hypot(x - MOON.x * W, y - MOON.y * H) / (MOON.r * M);
    best = Math.min(best, md * 0.9);
    if (best < 1) return 11 + ((Math.random() * 3) | 0);
    if (best < 2.1) return Math.random() < 0.6 ? 10 + ((Math.random() * 3) | 0) : 7 + ((Math.random() * 3) | 0);
    for (const s of SWIRLS) {
      const d = Math.hypot(x - s.x * W, y - s.y * H) / (s.r * M);
      if (d > 0.5 && d < 1.05 && Math.random() < 0.7) return 5 + ((Math.random() * 5) | 0);
    }
    if (y > horizonY(x) - H * 0.07) return 4 + ((Math.random() * 4) | 0);
    const n = (noise(x * 0.004, y * 0.006) + 0.7) / 1.4;
    return Math.max(0, Math.min(6, Math.round(n * 6 + (Math.random() * 2 - 1))));
  }

  function flowAngle(x, y) {
    const a = noise(x * 0.0018, y * 0.0026 + t * 0.0004) * 2.6;
    let vx = Math.cos(a) * 0.6 + 0.75;
    let vy = Math.sin(a) * 0.8;
    const vortex = (cx, cy, R, s) => {
      const dx = x - cx, dy = y - cy;
      const d = Math.sqrt(dx * dx + dy * dy) + 0.001;
      const k = s * Math.exp(-(d * d) / (R * R)) * 2.4;
      vx += (-dy / d) * k - (dx / d) * Math.abs(k) * 0.12;
      vy += (dx / d) * k - (dy / d) * Math.abs(k) * 0.12;
    };
    for (const s of SWIRLS) vortex(s.x * W, s.y * H, s.r * M, s.s);
    for (const s of starCache) vortex(s.x, s.y, s.r * 2.3, 1.3);
    vortex(MOON.x * W, MOON.y * H, MOON.r * M * 2.4, -1.2);
    if (mouse.str > 0.02) vortex(mouse.x, mouse.y, 130, 3 * mouse.str);
    return Math.atan2(vy, vx);
  }

  function spawn(p, nearX, nearY) {
    if (nearX !== undefined) {
      p.x = nearX + (Math.random() - 0.5) * 80;
      p.y = nearY + (Math.random() - 0.5) * 80;
    } else {
      do { p.x = Math.random() * W; p.y = Math.random() * H * 0.82; } while (p.y > horizonY(p.x) - 3);
    }
    p.life = 40 + Math.random() * 100;
    p.c = colorAt(p.x, p.y);
    return p;
  }

  /* ---------- Build ---------- */
  function makeCanvas(w, h) {
    const c = document.createElement("canvas");
    c.width = w * dpr; c.height = h * dpr;
    const g = c.getContext("2d");
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    return [c, g];
  }

  function buildBase() {
    const [c, g] = makeCanvas(W, H);
    const grd = g.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, "#0b1a3a");
    grd.addColorStop(0.45, "#16306e");
    grd.addColorStop(0.72, "#2f63b8");
    grd.addColorStop(0.8, "#0b1a3a");
    g.fillStyle = grd;
    g.fillRect(0, 0, W, H);
    base = c;
  }

  function buildHills() {
    const [c, g] = makeCanvas(W, H);
    const u = Math.min(W, H) / 800;
    // distant ridge
    g.fillStyle = "#132a55";
    g.beginPath(); g.moveTo(0, H);
    for (let x = 0; x <= W; x += 8) g.lineTo(x, horizonY(x) - H * 0.035 * (0.5 + 0.5 * Math.sin(x / W * 6 + 2)));
    g.lineTo(W, H); g.fill();
    // main hills
    g.fillStyle = "#0e1d3d";
    g.beginPath(); g.moveTo(0, H);
    for (let x = 0; x <= W; x += 8) g.lineTo(x, horizonY(x));
    g.lineTo(W, H); g.fill();
    // brushwork following the slopes
    g.lineCap = "round";
    const n = Math.round((W * H) / 900);
    for (let k = 0; k < n; k++) {
      const x = Math.random() * W;
      const top = horizonY(x) - H * 0.03;
      const y = top + Math.random() * (H - top);
      const slope = (horizonY(x + 5) - horizonY(x - 5)) / 10;
      const ang = Math.atan(slope) * (1 - (y - top) / (H - top) * 0.6) + noise(x * 0.01, y * 0.01) * 0.5;
      const len = (10 + Math.random() * 18) * Math.max(0.7, u);
      g.strokeStyle = HILL_COLS[(Math.random() * HILL_COLS.length) | 0];
      g.lineWidth = lw * 0.95;
      g.globalAlpha = 0.85;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      g.stroke();
    }
    g.globalAlpha = 1;
    // village
    const vx0 = W * 0.34, vx1 = W * 0.86;
    const houses = Math.round(22 * Math.max(0.6, W / 1400));
    for (let k = 0; k < houses; k++) {
      const x = vx0 + Math.random() * (vx1 - vx0);
      const y = horizonY(x) + H * (0.05 + Math.random() * 0.1);
      const w = (14 + Math.random() * 14) * Math.max(0.6, u);
      const h = (10 + Math.random() * 10) * Math.max(0.6, u);
      g.fillStyle = Math.random() < 0.5 ? "#1b2a4a" : "#22345a";
      g.fillRect(x, y - h, w, h);
      g.fillStyle = "#2f4672";
      g.beginPath(); g.moveTo(x - 2, y - h); g.lineTo(x + w / 2, y - h - h * 0.6); g.lineTo(x + w + 2, y - h); g.fill();
      if (Math.random() < 0.75) {
        g.fillStyle = "#f2c14e";
        g.fillRect(x + w * 0.25, y - h * 0.65, 3 * Math.max(0.7, u), 3 * Math.max(0.7, u));
        if (Math.random() < 0.5) g.fillRect(x + w * 0.62, y - h * 0.6, 3 * Math.max(0.7, u), 3 * Math.max(0.7, u));
      }
    }
    // church with a tall steeple
    const cx = W * 0.6, cy = horizonY(cx) + H * 0.1, cu = Math.max(0.7, u);
    g.fillStyle = "#1b2a4a";
    g.fillRect(cx, cy - 26 * cu, 34 * cu, 26 * cu);
    g.fillRect(cx + 4 * cu, cy - 46 * cu, 10 * cu, 22 * cu);
    g.fillStyle = "#2f4672";
    g.beginPath(); g.moveTo(cx + 2 * cu, cy - 46 * cu); g.lineTo(cx + 9 * cu, cy - 92 * cu); g.lineTo(cx + 16 * cu, cy - 46 * cu); g.fill();
    hillsCanvas = c;
  }

  function buildCypress() {
    cypress = [];
    const portrait = H > W;
    const cx = W * (portrait ? 0.16 : 0.13);
    const baseY = H + 10;
    const topY = H * (portrait ? 0.34 : 0.2);
    const maxW = W * (portrait ? 0.17 : 0.095);
    const n = portrait ? 600 : 1100;
    for (let k = 0; k < n; k++) {
      const v = Math.pow(Math.random(), 0.8);                       // 0 bottom → 1 top
      const prof = Math.pow(1 - v, 0.55) * (0.5 + 0.5 * Math.sin(Math.min(1, v * 1.6 + 0.2) * Math.PI));
      const half = maxW * prof;
      const y = baseY - v * (baseY - topY);
      const x = cx + (Math.random() * 2 - 1) * half + Math.sin(v * 13) * maxW * 0.12;
      cypress.push({
        x, y, v,
        len: (16 + Math.random() * 26) * (1 - v * 0.5),
        curv: (cx - x) * 0.25 + (Math.random() - 0.5) * 8,
        c: (Math.random() * CYP_COLS.length) | 0
      });
    }
  }

  function build() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    M = Math.max(W, H) * 0.9;
    lw = Math.max(2, Math.min(5, Math.min(W, H) / 230));
    spd = lw * 0.55;
    for (const [c, g] of [[sky, sctx], [land, lctx]]) {
      c.width = W * dpr; c.height = H * dpr;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    starCache = allStars();
    buildBase();
    buildHills();
    buildCypress();
    const N = Math.min(2600, Math.round((W * H) / 650));
    particles = Array.from({ length: N }, () => spawn({}));
    sctx.drawImage(base, 0, 0, W, H);
    sctx.lineCap = "round";
    for (let k = 0; k < 150; k++) step(true);
    drawHalos();
    drawLand();
    placeStarNav();
  }

  /* ---------- Draw ---------- */
  const buckets = PAL.map(() => []);
  function step(prepaint) {
    sctx.globalAlpha = prepaint ? 0.02 : 0.035;
    sctx.drawImage(base, 0, 0, W, H);
    for (const b of buckets) b.length = 0;
    for (const p of particles) {
      const ox = p.x, oy = p.y;
      const a = flowAngle(p.x, p.y);
      p.x += Math.cos(a) * spd;
      p.y += Math.sin(a) * spd;
      p.life--;
      if (p.life <= 0 || p.x < -10 || p.x > W + 10 || p.y < -10 || p.y > horizonY(p.x)) { spawn(p); continue; }
      buckets[p.c].push(ox, oy, p.x, p.y);
    }
    sctx.globalAlpha = 0.9;
    for (let i = 0; i < PAL.length; i++) {
      const b = buckets[i];
      if (!b.length) continue;
      sctx.strokeStyle = PAL[i];
      sctx.lineWidth = i >= 10 ? lw * 1.15 : lw;
      sctx.beginPath();
      for (let k = 0; k < b.length; k += 4) { sctx.moveTo(b[k], b[k + 1]); sctx.lineTo(b[k + 2], b[k + 3]); }
      sctx.stroke();
    }
    sctx.globalAlpha = 1;
  }

  const RING_COLS = ["#fff4c2", "#f7d65a", "#e8b23a"];
  function halo(x, y, r, i, alpha = 1) {
    const pulse = 1 + 0.05 * Math.sin(t * 0.03 + i);
    const core = sctx.createRadialGradient(x, y, 0, x, y, r * 0.55 * pulse);
    core.addColorStop(0, `rgba(255,252,235,${0.95 * alpha})`);
    core.addColorStop(0.5, `rgba(247,214,90,${0.8 * alpha})`);
    core.addColorStop(1, "rgba(247,214,90,0)");
    sctx.fillStyle = core;
    sctx.beginPath(); sctx.arc(x, y, r * 0.55 * pulse, 0, Math.PI * 2); sctx.fill();
    sctx.lineWidth = lw * 0.9;
    for (let k = 0; k < 3; k++) {
      const R = r * (0.72 + k * 0.4) * pulse;
      const n = 12 + k * 6;
      const rot = t * 0.004 * (k % 2 ? -1 : 1) * (1 + i * 0.07);
      sctx.strokeStyle = RING_COLS[k];
      sctx.globalAlpha = 0.42 * alpha;
      sctx.beginPath();
      for (let j = 0; j < n; j++) {
        const a0 = rot + (j * Math.PI * 2) / n;
        sctx.moveTo(x + Math.cos(a0) * R, y + Math.sin(a0) * R);
        sctx.arc(x, y, R, a0, a0 + (Math.PI * 2 / n) * 0.55);
      }
      sctx.stroke();
    }
    sctx.globalAlpha = 1;
  }
  function drawHalos() {
    starCache.forEach((s, i) => halo(s.x, s.y, s.r, i, s.a === undefined ? 1 : s.a));
    // moon: halo then crescent
    const mx = MOON.x * W, my = MOON.y * H, mr = MOON.r * M;
    halo(mx, my, mr * 1.25, 3);
    sctx.fillStyle = "#f7c948";
    sctx.beginPath(); sctx.arc(mx, my, mr * 0.62, 0, Math.PI * 2); sctx.fill();
    sctx.fillStyle = "#e8a33d";
    sctx.beginPath(); sctx.arc(mx + mr * 0.28, my - mr * 0.12, mr * 0.5, 0, Math.PI * 2); sctx.fill();
    sctx.fillStyle = "#f7d65a";
    sctx.beginPath(); sctx.arc(mx + mr * 0.36, my - mr * 0.16, mr * 0.44, 0, Math.PI * 2); sctx.fill();
  }

  function drawLand() {
    lctx.clearRect(0, 0, W, H);
    lctx.drawImage(hillsCanvas, 0, 0, W, H);
    lctx.lineCap = "round";
    lctx.lineWidth = lw * 1.1;
    const maxSway = W * 0.012;
    for (let c = 0; c < CYP_COLS.length; c++) {
      lctx.strokeStyle = CYP_COLS[c];
      lctx.beginPath();
      for (const s of cypress) {
        if (s.c !== c) continue;
        const sway = Math.sin(t * 0.02 + s.v * 3) * maxSway * s.v * s.v;
        lctx.moveTo(s.x + sway * 0.6, s.y);
        lctx.quadraticCurveTo(s.x + sway + s.curv, s.y - s.len / 2, s.x + sway * 1.2 + s.curv * 1.4, s.y - s.len);
      }
      lctx.stroke();
    }
  }

  /* ---------- Star navigation ---------- */
  const nav = document.getElementById("starNav");
  function placeStarNav() {
    if (!nav) return;
    if (!nav.childElementCount) {
      nav.innerHTML = NAV.map(([, id, label]) => `<a class="star-btn" href="#${id}" aria-label="${label}"><span>${label}</span></a>`).join("");
    }
    [...nav.children].forEach((el, k) => {
      const s = STARS[NAV[k][0]];
      el.style.left = `${s.x * W}px`;
      el.style.top = `${s.y * H}px`;
    });
  }

  /* ---------- Interaction ---------- */
  addEventListener("pointermove", (e) => {
    mouse.x = e.clientX; mouse.y = e.clientY; mouse.str = 1;
  }, { passive: true });

  const hero = document.querySelector(".hero");
  hero && hero.addEventListener("click", (e) => {
    if (e.target.closest("a, button")) return;
    const y = e.clientY;
    if (y > horizonY(e.clientX)) return;
    const star = { x: e.clientX, y, r: M * (0.014 + Math.random() * 0.01), a: 0 };
    extra.push(star);
    if (extra.length > 6) extra.shift();
    starCache = allStars();
    // pull nearby brush strokes into its glow
    for (let k = 0; k < 90; k++) {
      const p = particles[(Math.random() * particles.length) | 0];
      spawn(p, star.x, star.y);
    }
    if (REDUCE) { drawHalos(); }
  });

  /* ---------- Loop ---------- */
  let frame = 0;
  function loop() {
    frame++;
    const far = scrollY > H * 1.2;
    if (!far || frame % 2 === 0) {
      t++;
      mouse.str *= 0.97;
      for (const e of extra) e.a = Math.min(1, (e.a || 0) + 0.03);
      step(false);
      drawHalos();
      drawLand();
    }
    requestAnimationFrame(loop);
  }

  let resizeTimer;
  let lastW = innerWidth;
  addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      // ignore mobile URL-bar height jitter
      if (innerWidth === lastW && Math.abs(innerHeight - H) < 120) return;
      lastW = innerWidth;
      extra.length = 0;
      build();
    }, 180);
  });

  build();
  if (!REDUCE) requestAnimationFrame(loop);
})();
