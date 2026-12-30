// Orion: two counterflowing light fields. All coordinates except pixel density
// are in CSS pixels, so the pointer, card centres and canvas share a space.
(() => {
  const canvas = document.querySelector("#sky");
  const ctx = canvas.getContext("2d", { alpha: true });
  if (!ctx) return;

  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const cards = [...document.querySelectorAll("nav a")];
  const colors = ["80,202,255", "173,120,255", "255,164,109"];
  const tau = Math.PI * 2;
  let width, height, mobile, stars, streams;
  let frameId = 0,
    last = 0,
    due = 0,
    t = 0,
    interval = 1000 / 36;
  let hover = null,
    focus = null;
  const point = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5 };
  const lights = [0, 0, 0];
  const { sin, cos, PI } = Math;
  const mix = (a, b, f) => a + (b - a) * f;

  // Seeded star positions prevent a new sky flashing on each phone resize.
  function randomSource() {
    let s = 815;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
  }
  function glow(x, y, radius, rgb, opacity) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
    g.addColorStop(0, "rgba(" + rgb + "," + opacity + ")");
    g.addColorStop(0.4, "rgba(" + rgb + "," + opacity * 0.42 + ")");
    g.addColorStop(1, "rgba(" + rgb + ",0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
  }

  function size() {
    const rand = randomSource();
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (!width || !height) return;
    mobile = width < 860;
    const density = Math.min(1.8, devicePixelRatio || 1, Math.sqrt(2500000 / (width * height)));
    canvas.width = Math.round(width * density);
    canvas.height = Math.round(height * density);
    ctx.setTransform(density, 0, 0, density, 0, 0);
    stars = Array.from({ length: Math.min(680, Math.floor((width * height) / 1850) + 90) }, () => ({
      x: rand(),
      y: rand(),
      r: 0.3 + 1.15 * rand() ** 3,
      z: rand(),
      phase: rand() * tau,
      speed: 0.32 + rand() * 1.25,
    }));
    const ink = ctx.createLinearGradient(0, 0, width, 0);
    for (const [p, c] of [
      [0, "#3295fd"],
      [0.16, "#51eaff"],
      [0.38, "#728cff"],
      [0.55, "#ab6bff"],
      [0.73, "#f280ff"],
      [0.9, "#ff9d81"],
      [1, "#ffbf88"],
    ]) {
      ink.addColorStop(p, c);
    }
    const count = mobile ? 56 : 96;
    streams = [0, 1].map((i) => ({
      ink,
      sign: i ? 1 : -1,
      phase: i ? 2.3 : 0,
      points: Array.from({ length: count + 1 }, (_, j) => ({
        u: j / count,
        x: (width * j) / count,
        y: 0,
        width: 0,
        twist: 0,
      })),
      motes: Array.from({ length: mobile ? 50 : 128 }, () => ({
        offset: rand(),
        rate: 0.015 + 0.041 * rand(),
        strand: rand() * 2 - 1,
        phase: rand() * tau,
        size: 0.4 + rand() * 1.15,
      })),
    }));
    interval = 1000 / (mobile ? 28 : 40);
    last = due = 0;
    render(0);
  }

  function starlight() {
    ctx.fillStyle = "#e2efff";
    for (const s of stars) {
      const x = ((s.x + t * 0.0012 * s.z) % 1) * width + (point.x - 0.5) * s.z * 18;
      const y = s.y * height + sin(s.phase + t * 0.18) * 6 * s.z + (point.y - 0.5) * s.z * 20;
      const bright = 0.56 + 0.38 * sin(t * s.speed + s.phase);
      ctx.globalAlpha = bright * (0.42 + s.z * 0.5);
      ctx.beginPath();
      ctx.arc(x, y, s.r, 0, tau);
      ctx.fill();
      if (s.r > 1.25 && s.z > 0.62) {
        const arm = s.r * (1.5 + 2 * bright);
        ctx.fillRect(x - 0.4, y - arm, 0.8, arm * 2);
        ctx.fillRect(x - arm, y - 0.4, arm * 2, 0.8);
      }
    }
    ctx.globalAlpha = 1;
  }

  // Offset curves around a moving spine. A signed width makes the strands
  // exchange places at the fold, instead of scrolling a repeated sine image.
  function river(stream) {
    const { points, sign, phase, ink, motes } = stream;
    const wave = t * 0.32 + phase;
    const ax = (point.x - 0.5) * 0.58;
    const ay = (point.y - 0.5) * 0.052;
    for (const p of points) {
      const u = p.u;
      const a = u * tau + ax;
      const drift = sin(a * 1.08 + wave) * 0.056 + sin(a * 1.81 - wave * 0.71 + phase) * 0.034;
      const tilt = (0.5 - u) * (sign === 1 ? -0.17 : 0.18);
      const distance = Math.exp(-((u - point.x) ** 2) * 22);
      const centre = 0.5 + sign * (mobile ? 0.374 : 0.322) + drift + tilt + ay * distance;
      p.y = height * centre;
      p.width = height * (0.08 + 0.034 * sin(wave * 0.55 + a)) * sin(a * 1.21 + wave * 0.88 + 0.3);
      p.twist = height * (0.052 * sin(phase + a * 1.53 - wave) + 0.022 * cos(a * 2.8 + wave));
      // Pull a loop toward the active portal, keeping the highlight behind it.
      for (let k = 0; k < 3; k++) {
        if (lights[k] < 0.002) continue;
        const influence = Math.exp(-((u - (mobile ? 0.5 : (k + 0.5) / 3)) ** 2) * 27);
        p.y += (height * (mobile ? (k + 0.5) / 3 : 0.5) - p.y) * 0.53 * lights[k] * influence;
        p.width *= 1 + lights[k] * influence * 0.65;
      }
    }

    ctx.strokeStyle = ink;
    function path(strand, weight, alpha) {
      ctx.globalAlpha = alpha;
      ctx.lineWidth = weight;
      ctx.beginPath();
      let prev = points[0];
      let lastY = prev.y + prev.width * strand + prev.twist * strand * strand;
      ctx.moveTo(0, lastY);
      for (let j = 1; j < points.length; j++) {
        const p = points[j];
        const y = p.y + p.width * strand + p.twist * strand * strand;
        ctx.quadraticCurveTo(prev.x, lastY, (prev.x + p.x) / 2, (lastY + y) / 2);
        lastY = y;
        prev = p;
      }
      ctx.lineTo(width, lastY);
      ctx.stroke();
    }
    // A broad mist, a fan of hairline filaments and a much brighter crest.
    const spread = Math.min(1, height / 840);
    for (const d of [95, 68, 46, 30, 18, 10, 5]) {
      path(0, d * spread, 0.015 + 0.6 / d);
    }
    const n = mobile ? 16 : 26;
    for (let j = -n; j <= n; j++) {
      const f = j / n;
      const strength = 1 - Math.abs(f);
      path(f, 0.45 + strength * 0.52, 0.035 + 0.32 * strength ** 2);
    }
    path(0.018, 1.25, 0.56);
    path(-0.48, 0.8, 0.35);
    path(0.68, 0.75, 0.28);
    ctx.fillStyle = "#daf6ff";
    for (const m of motes) {
      const i = ((m.offset + ((t * m.rate * sign) % 1) + 1) % 1) * (points.length - 1);
      const p = points[Math.floor(i)],
        q = points[Math.floor(i) + 1];
      if (!q) continue;
      const f = i % 1;
      const k = m.strand + 0.11 * sin(t * 0.5 + m.phase);
      const x = mix(p.x, q.x, f);
      const y = mix(p.y, q.y, f) + mix(p.width, q.width, f) * k + mix(p.twist, q.twist, f) * k * k;
      ctx.globalAlpha = 0.5 + 0.47 * sin(m.phase + t * 1.65);
      ctx.beginPath();
      ctx.arc(x, y, m.size, 0, tau);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function orbit(id) {
    const rx = width * (id ? 0.615 : 0.54);
    const ry = height * (id ? 0.326 : 0.4);
    const a = id ? -0.21 : 0.19;
    const x = width * 0.5 + (point.x - 0.5) * 24;
    const y = height * 0.5 + (point.y - 0.5) * 20;
    const angle = (id ? 4.04 : 1.43) + t * (id ? -0.085 : 0.062);
    ctx.strokeStyle = id ? "#c1baff2e" : "#afdfff26";
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, a, 0, tau);
    ctx.stroke();
    const coords = (rad) => [
      x + rx * cos(rad) * cos(a) - ry * sin(rad) * sin(a),
      y + rx * cos(rad) * sin(a) + ry * sin(rad) * cos(a),
    ];
    for (let j = 0; j < 2; j++) {
      const theta = angle + j * PI;
      const [nx, ny] = coords(theta);
      if (nx < -40 || nx > width + 40 || ny < -40 || ny > height + 40) continue;
      const tone = nx < width / 3 ? colors[0] : nx > (width * 2) / 3 ? colors[2] : colors[1];
      glow(nx, ny, 31, tone, 0.45);
      glow(nx, ny, 11, tone, 0.95);
      const start = theta + (id ? 0.14 : -0.14);
      const [sx, sy] = coords(start);
      const tail = ctx.createLinearGradient(sx, sy, nx, ny);
      tail.addColorStop(0, "transparent");
      tail.addColorStop(1, "#fff9");
      ctx.strokeStyle = tail;
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, a, start, theta, !!id);
      ctx.stroke();
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(nx, ny, 2.1, 0, tau);
      ctx.fill();
    }
  }

  // A brief meteor crosses the gaps, never the labels in the foreground.
  function meteor() {
    const cycle = Math.floor((t + 6) / 8);
    const age = (t + 6) % 8;
    if (age >= 1.8) return;
    const f = age / 1.8;
    const side = cycle % 2 ? -1 : 1;
    const x = width * (0.48 + side * (0.35 - f * 0.5));
    const y = height * (0.013 + 0.24 * f + 0.016 * sin(cycle * 1.32));
    const length = Math.min(width * 0.2, 195) * Math.min(1, 4 * f);
    const endX = x + length * side;
    const endY = y - (length * 0.48 * height) / width;
    const tail = ctx.createLinearGradient(endX, endY, x, y);
    tail.addColorStop(0, "#a6dbff00");
    tail.addColorStop(0.78, "#b4c9ff69");
    tail.addColorStop(1, "#fbfaff");
    ctx.globalAlpha = sin(PI * f);
    ctx.strokeStyle = tail;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(endX, endY);
    ctx.lineTo(x, y);
    ctx.stroke();
    glow(x, y, 18, "183,206,255", 0.7);
    glow(x, y, 5, "231,248,255", 1);
    ctx.globalAlpha = 1;
  }

  function render(dt) {
    if (!streams) return;
    const ease = 1 - Math.exp(-dt * 4.4);
    point.x = mix(point.x, point.tx, ease);
    point.y = mix(point.y, point.ty, ease);
    const active = hover ?? focus;
    ctx.clearRect(0, 0, width, height);
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < 3; i++) {
      lights[i] = mix(lights[i], active === cards[i] ? 1 : 0, ease);
      if (lights[i] < 0.002) continue;
      const x = mobile ? width * 0.5 : (width * (i + 0.5)) / 3;
      const y = mobile ? (height * (i + 0.5)) / 3 : height * 0.5;
      glow(x, y, Math.min(width * 0.78, height * 0.72), colors[i], 0.42 * lights[i]);
    }
    starlight();
    meteor();
    for (const stream of streams) river(stream);
    orbit(0);
    orbit(1);
  }
  function tick(now) {
    if (now >= due - 1) {
      const dt = last ? Math.min((now - last) / 1000, 0.08) : 0;
      due = Math.max(due + interval, now + interval * 0.45);
      last = now;
      t += dt;
      render(dt);
    }
    frameId = requestAnimationFrame(tick);
  }
  function run() {
    cancelAnimationFrame(frameId);
    last = due = 0;
    if (!reduced.matches && !document.hidden) frameId = requestAnimationFrame(tick);
    else if (reduced.matches) {
      lights.fill(0);
      render(0);
    }
  }
  for (const card of cards) {
    card.addEventListener("pointerenter", (e) => {
      if (e.pointerType !== "touch") hover = card;
    });
    card.addEventListener("pointerleave", () => {
      if (hover === card) hover = null;
    });
    card.addEventListener("focus", () => {
      focus = card;
    });
    card.addEventListener("blur", () => {
      focus = null;
    });
  }
  document.addEventListener(
    "pointermove",
    (e) => {
      if (reduced.matches || e.pointerType === "touch") return;
      point.tx = e.clientX / width;
      point.ty = e.clientY / height;
      if (!hover) return;
      const box = hover.getBoundingClientRect();
      hover.style.setProperty("--x", e.clientX - box.left + "px");
      hover.style.setProperty("--y", e.clientY - box.top + "px");
    },
    { passive: true },
  );
  document.documentElement.addEventListener("pointerleave", () => {
    point.tx = point.ty = 0.5;
    hover = null;
  });
  window.addEventListener("resize", size, { passive: true });
  document.addEventListener("visibilitychange", run);
  reduced.addEventListener("change", run);
  size();
  run();
})();
