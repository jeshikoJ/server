(() => {
  "use strict";

  const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  /* Allow inline standalone override of image sources */
  const IMG = window.VELOCE_ASSETS || {
    hero: "assets/hero.jpg",
    overhead: "assets/overhead.jpg",
    profile: "assets/profile.jpg",
    rear: "assets/rear.jpg",
    wheel: "assets/wheel.jpg",
    cockpit: "assets/cockpit.jpg",
  };

  /* Apply image sources if standalone bundle provided overrides */
  if (window.VELOCE_ASSETS) {
    const heroImg = document.getElementById("hero-car-img");
    const profileImg = document.getElementById("aero-car-img");
    const turnImg = document.getElementById("turntable-img");
    const wheelImg = document.querySelector("#frame-wheel img");
    const rearImg = document.querySelector("#frame-rear img");
    const cockpitImg = document.getElementById("cockpit-img");
    if (heroImg) heroImg.src = IMG.hero;
    if (profileImg) profileImg.src = IMG.profile;
    if (turnImg) turnImg.src = IMG.hero;
    if (wheelImg) wheelImg.src = IMG.wheel;
    if (rearImg) rearImg.src = IMG.rear;
    if (cockpitImg) cockpitImg.src = IMG.cockpit;
  }

  /* =========================================================
     DOM REFERENCES
     ========================================================= */
  const header = document.getElementById("site-header");
  const scrollReadout = document.getElementById("scroll-readout");
  const railDots = Array.from(document.querySelectorAll(".rail-dot"));
  const navLinks = Array.from(document.querySelectorAll(".main-nav a"));

  const heroSection = document.getElementById("hero");
  const heroStage = document.getElementById("hero-stage");
  const heroCarImg = document.getElementById("hero-car-img");
  const heroSheen = document.getElementById("hero-sheen");
  const heroCopy = document.getElementById("hero-copy");
  const heroScrollCue = document.getElementById("hero-scroll-cue");

  const aeroSection = document.getElementById("aero");
  const aeroCarWrap = document.getElementById("aero-car-wrap");
  const aeroCanvas = document.getElementById("aero-canvas");
  const aeroCtx = aeroCanvas ? aeroCanvas.getContext("2d") : null;
  const wheelFront = document.getElementById("wheel-front");
  const wheelRear = document.getElementById("wheel-rear");
  const telSpeed = document.getElementById("tel-speed");
  const telDownforce = document.getElementById("tel-downforce");
  const telWing = document.getElementById("tel-wing");
  const calloutFront = document.getElementById("callout-front");
  const calloutRoof = document.getElementById("callout-roof");
  const calloutRear = document.getElementById("callout-rear");

  const cockpitSection = document.getElementById("cockpit");
  const cockpitBgWrap = document.getElementById("cockpit-bg-wrap");
  const cockpitOverlay = document.getElementById("cockpit-overlay");

  const frameWheel = document.getElementById("frame-wheel");
  const frameRear = document.getElementById("frame-rear");

  /* Smooth state */
  let mouseX = 0, mouseY = 0;
  let targetMouseX = 0, targetMouseY = 0;
  let aeroProgress = 0;
  let smoothAeroProgress = 0;
  let wheelAngle = 0;

  window.addEventListener("pointermove", (e) => {
    targetMouseX = (e.clientX / window.innerWidth) * 2 - 1;
    targetMouseY = (e.clientY / window.innerHeight) * 2 - 1;
  }, { passive: true });

  /* =========================================================
     SECTION PROGRESS HELPER
     ========================================================= */
  function getSectionProgress(el) {
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const total = rect.height - window.innerHeight;
    if (total <= 0) return clamp(-rect.top / Math.max(rect.height, 1));
    return clamp(-rect.top / total);
  }

  /* =========================================================
     WIND TUNNEL STREAMLINES (HTML5 Canvas)
     ========================================================= */
  let aeroParticles = [];
  let aeroW = 1, aeroH = 1;

  function resizeAeroCanvas() {
    if (!aeroCanvas) return;
    const rect = aeroCanvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    aeroW = Math.max(1, rect.width);
    aeroH = Math.max(1, rect.height);
    aeroCanvas.width = Math.round(aeroW * dpr);
    aeroCanvas.height = Math.round(aeroH * dpr);
    aeroCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function initAeroParticles() {
    aeroParticles = [];
    const count = window.innerWidth < 700 ? 44 : 88;
    for (let i = 0; i < count; i++) {
      aeroParticles.push({
        x: Math.random(),
        yBase: 0.14 + Math.random() * 0.63,
        len: 0.045 + Math.random() * 0.095,
        speed: 0.22 + Math.random() * 0.28,
        alpha: 0.16 + Math.random() * 0.42,
        weight: 0.7 + Math.random() * 1.1,
      });
    }
  }

  /* Smooth deflection contour approximating the side-profile car (facing LEFT) */
  function carSurfaceOffset(nx, yBase) {
    // Car spans roughly nx in [0.16 .. 0.86], floor ~0.72, roofline peak ~0.34 at nx=0.49
    if (nx < 0.08 || nx > 0.96) return 0;
    const center = 0.50;
    const halfWidth = 0.37;
    const u = (nx - center) / halfWidth;
    if (Math.abs(u) >= 1.12) return 0;

    // Asymmetric teardrop profile (lower nose on left u=-1, taller haunch on right)
    const env = Math.max(0, 1 - Math.pow(Math.abs(u) / 1.08, 2.2));
    const canopyPeak = Math.exp(-Math.pow((nx - 0.50) / 0.17, 2)) * 0.19;
    const haunchPeak = Math.exp(-Math.pow((nx - 0.72) / 0.12, 2)) * 0.09;
    const noseBump = Math.exp(-Math.pow((nx - 0.25) / 0.10, 2)) * 0.055;
    const contourTop = 0.64 - (canopyPeak + haunchPeak + noseBump) - env * 0.05;

    // Airflow deflects upward over the upper body & tighter near roofline
    if (yBase < 0.70) {
      const dist = Math.max(0.02, 0.74 - yBase);
      const influence = Math.exp(-Math.pow((0.68 - yBase) / 0.28, 2));
      const lift = Math.max(0, (0.66 - contourTop) * 0.88) * influence;
      // Add subtle wake wave behind rear spoiler
      const wake = nx > 0.80 ? Math.sin((nx - 0.80) * 28) * 0.012 * (1 - clamp((nx - 0.80) / 0.20)) : 0;
      return -(lift * (0.45 + 0.55 * clamp(dist / 0.4))) + wake;
    }
    return 0;
  }

  function drawAeroStreamlines(dt) {
    if (!aeroCtx) return;
    aeroCtx.clearRect(0, 0, aeroW, aeroH);

    const speedFactor = 0.65 + smoothAeroProgress * 2.1;
    const copperBlend = clamp((smoothAeroProgress - 0.2) / 0.75);

    // Subtle ground pressure line
    const floorY = aeroH * 0.755;
    aeroCtx.strokeStyle = `rgba(236, 234, 228, ${0.06 + smoothAeroProgress * 0.08})`;
    aeroCtx.lineWidth = 1;
    aeroCtx.beginPath();
    aeroCtx.moveTo(aeroW * 0.04, floorY);
    aeroCtx.lineTo(aeroW * 0.96, floorY);
    aeroCtx.stroke();

    for (let i = 0; i < aeroParticles.length; i++) {
      const p = aeroParticles[i];
      if (!prefersReduced) {
        p.x += p.speed * speedFactor * dt * 0.62;
        if (p.x - p.len > 1.05) {
          p.x = -0.05 - Math.random() * 0.12;
          p.yBase = 0.16 + Math.random() * 0.58;
        }
      }

      const x0 = p.x - p.len * (0.8 + speedFactor * 0.35);
      const x1 = p.x;
      const segs = 10;

      // Color blend from cool titanium silver to warm copper downforce tint
      const r = Math.round(lerp(215, 209, copperBlend));
      const g = Math.round(lerp(218, 98, copperBlend * (p.yBase > 0.34 ? 0.9 : 0.35)));
      const b = Math.round(lerp(224, 62, copperBlend * (p.yBase > 0.34 ? 0.9 : 0.35)));
      const a = p.alpha * (0.45 + smoothAeroProgress * 0.55);

      const grad = aeroCtx.createLinearGradient(x0 * aeroW, 0, x1 * aeroW, 0);
      grad.addColorStop(0, `rgba(${r},${g},${b},0)`);
      grad.addColorStop(0.55, `rgba(${r},${g},${b},${a.toFixed(3)})`);
      grad.addColorStop(1, `rgba(${r},${g},${b},0)`);

      aeroCtx.strokeStyle = grad;
      aeroCtx.lineWidth = p.weight;
      aeroCtx.beginPath();
      for (let s = 0; s <= segs; s++) {
        const nx = lerp(x0, x1, s / segs);
        const ny = p.yBase + carSurfaceOffset(nx, p.yBase) * (0.7 + smoothAeroProgress * 0.45);
        const px = nx * aeroW;
        const py = ny * aeroH;
        if (s === 0) aeroCtx.moveTo(px, py);
        else aeroCtx.lineTo(px, py);
      }
      aeroCtx.stroke();
    }
  }

  /* =========================================================
     INTERACTIVE 3D STUDIO TURNTABLE (PHOTO ANGLES)
     ========================================================= */
  const angles = [
    { src: IMG.hero, idx: "01 / 05", name: "Front Three-Quarter — Basalt Studio" },
    { src: IMG.overhead, idx: "02 / 05", name: "Overhead Sculpt — Twin Aero Channels" },
    { src: IMG.profile, idx: "03 / 05", name: "Pure Side Profile — Teardrop Canopy" },
    { src: IMG.rear, idx: "04 / 05", name: "Rear Three-Quarter — Diffuser & Light Blade" },
    { src: IMG.wheel, idx: "05 / 05", name: "Forged Center-Lock — Carbon-Ceramic Macro" },
  ];

  let currentAngle = 0;
  const turntableCard = document.getElementById("turntable-card");
  const turntableImg = document.getElementById("turntable-img");
  const turntableGlare = document.getElementById("turntable-glare");
  const turntableIdx = document.getElementById("turntable-idx");
  const turntableName = document.getElementById("turntable-name");
  const angleBtns = Array.from(document.querySelectorAll(".angle-btn"));

  function setAngle(index) {
    const next = ((index % angles.length) + angles.length) % angles.length;
    if (next === currentAngle) return;
    currentAngle = next;
    turntableImg.classList.add("swapping");
    setTimeout(() => {
      turntableImg.src = angles[next].src;
      turntableIdx.textContent = angles[next].idx;
      turntableName.textContent = angles[next].name;
      turntableImg.classList.remove("swapping");
    }, 180);
    angleBtns.forEach((b, i) => b.classList.toggle("active", i === next));
  }

  angleBtns.forEach((btn) => {
    btn.addEventListener("click", () => setAngle(Number(btn.dataset.angle)));
  });

  if (turntableCard) {
    let dragging = false;
    let dragStartX = 0;
    turntableCard.addEventListener("pointerdown", (e) => {
      dragging = true;
      dragStartX = e.clientX;
      turntableCard.setPointerCapture(e.pointerId);
    });
    turntableCard.addEventListener("pointermove", (e) => {
      const rect = turntableCard.getBoundingClientRect();
      const rx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ry = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      if (!prefersReduced) {
        turntableCard.style.transform = `rotateY(${rx * 6}deg) rotateX(${-ry * 5}deg)`;
        turntableGlare.style.background = `radial-gradient(520px circle at ${(rx * 0.5 + 0.5) * 100}% ${(ry * 0.5 + 0.5) * 100}%, rgba(236, 234, 228, 0.14), transparent 58%)`;
      }
      if (dragging && Math.abs(e.clientX - dragStartX) > 68) {
        setAngle(currentAngle + (e.clientX < dragStartX ? 1 : -1));
        dragStartX = e.clientX;
      }
    });
    const endDrag = () => {
      dragging = false;
      turntableCard.style.transform = "rotateY(0deg) rotateX(0deg)";
    };
    turntableCard.addEventListener("pointerup", endDrag);
    turntableCard.addEventListener("pointerleave", endDrag);
  }

  /* =========================================================
     REAL-TIME PROCEDURAL 3D WIREFRAME HYPERCAR ENGINE
     ========================================================= */
  const btnModePhoto = document.getElementById("btn-mode-photo");
  const btnMode3d = document.getElementById("btn-mode-3d");
  const photoStageWrap = document.getElementById("photo-stage-wrap");
  const wireframeStageWrap = document.getElementById("wireframe-stage-wrap");
  const wireStage = document.getElementById("wireframe-stage");
  const car3dCanvas = document.getElementById("car3d-canvas");
  const car3dCtx = car3dCanvas ? car3dCanvas.getContext("2d") : null;
  const wireAngleReadout = document.getElementById("wire-angle-readout");
  const wireAutoBtn = document.getElementById("wire-autorotate");
  const wireResetBtn = document.getElementById("wire-reset");

  let mode3dActive = false;
  let yaw = 0.66; // radians (~38 deg)
  let pitch = 0.24; // radians (~14 deg)
  let targetYaw = yaw;
  let targetPitch = pitch;
  let autoOrbit = true;
  let wireDragging = false;
  let wireLastX = 0, wireLastY = 0;

  function resizeCar3dCanvas() {
    if (!car3dCanvas) return;
    const rect = car3dCanvas.getBoundingClientRect();
    if (rect.width < 10) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    car3dCanvas.width = Math.round(rect.width * dpr);
    car3dCanvas.height = Math.round(rect.height * dpr);
    car3dCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  if (btnModePhoto && btnMode3d) {
    btnModePhoto.addEventListener("click", () => {
      mode3dActive = false;
      btnModePhoto.classList.add("active");
      btnMode3d.classList.remove("active");
      btnModePhoto.setAttribute("aria-selected", "true");
      btnMode3d.setAttribute("aria-selected", "false");
      photoStageWrap.classList.remove("hidden");
      wireframeStageWrap.classList.add("hidden");
    });
    btnMode3d.addEventListener("click", () => {
      mode3dActive = true;
      btnMode3d.classList.add("active");
      btnModePhoto.classList.remove("active");
      btnMode3d.setAttribute("aria-selected", "true");
      btnModePhoto.setAttribute("aria-selected", "false");
      photoStageWrap.classList.add("hidden");
      wireframeStageWrap.classList.remove("hidden");
      resizeCar3dCanvas();
    });
  }

  if (wireAutoBtn) {
    wireAutoBtn.addEventListener("click", () => {
      autoOrbit = !autoOrbit;
      wireAutoBtn.textContent = `Auto-Orbit: ${autoOrbit ? "On" : "Off"}`;
      wireAutoBtn.classList.toggle("active", autoOrbit);
    });
  }
  if (wireResetBtn) {
    wireResetBtn.addEventListener("click", () => {
      targetYaw = 0.66;
      targetPitch = 0.24;
    });
  }

  if (wireStage) {
    wireStage.addEventListener("pointerdown", (e) => {
      if (e.target.closest("button")) return;
      wireDragging = true;
      autoOrbit = false;
      wireAutoBtn.textContent = "Auto-Orbit: Off";
      wireAutoBtn.classList.remove("active");
      wireLastX = e.clientX;
      wireLastY = e.clientY;
      wireStage.setPointerCapture(e.pointerId);
    });
    wireStage.addEventListener("pointermove", (e) => {
      if (!wireDragging) return;
      const dx = e.clientX - wireLastX;
      const dy = e.clientY - wireLastY;
      targetYaw += dx * 0.008;
      targetPitch = clamp(targetPitch + dy * 0.006, 0.05, 1.05);
      wireLastX = e.clientX;
      wireLastY = e.clientY;
    });
    const endWireDrag = () => { wireDragging = false; };
    wireStage.addEventListener("pointerup", endWireDrag);
    wireStage.addEventListener("pointercancel", endWireDrag);
  }

  /* Build parametric 3D hypercar wireframe geometry */
  function buildCarModel() {
    const curves = []; // array of { pts: [[x,y,z]...], color, width }
    // Longitudinal half-profiles (x: nose -2.25 -> tail +2.25, y: up, z: width)
    const stations = [
      // x, halfWidthBottom, yBottom, halfWidthBelt, yBelt, halfWidthRoof, yRoof
      [-2.28, 0.62, 0.13, 0.56, 0.28, 0.28, 0.31],
      [-2.05, 0.88, 0.12, 0.84, 0.39, 0.42, 0.44],
      [-1.55, 0.99, 0.12, 0.96, 0.58, 0.50, 0.54],
      [-1.00, 0.96, 0.13, 0.94, 0.59, 0.56, 0.62],
      [-0.45, 0.94, 0.13, 0.90, 0.62, 0.62, 0.99], // windshield top
      [0.25,  0.96, 0.13, 0.92, 0.64, 0.58, 1.06], // canopy peak
      [0.95,  1.02, 0.13, 0.99, 0.72, 0.52, 0.88], // muscular rear haunch
      [1.55,  1.03, 0.14, 0.98, 0.74, 0.54, 0.74],
      [2.05,  0.95, 0.17, 0.88, 0.66, 0.68, 0.66],
      [2.26,  0.80, 0.24, 0.78, 0.56, 0.66, 0.58],
    ];

    const silver = "rgba(232, 229, 221, 0.48)";
    const silverBright = "rgba(236, 234, 228, 0.78)";
    const copper = "rgba(201, 91, 60, 0.88)";
    const crimson = "rgba(218, 66, 48, 0.95)";

    // Longitudinal ribs (both left and right sides)
    for (const side of [-1, 1]) {
      curves.push({ pts: stations.map(s => [s[0], s[2], side * s[1]]), color: silver, width: 1.0 });
      curves.push({ pts: stations.map(s => [s[0], s[4], side * s[3]]), color: silverBright, width: 1.25 });
      curves.push({ pts: stations.map(s => [s[0], s[6], side * s[5]]), color: silverBright, width: 1.15 });
    }
    // Center spine
    curves.push({ pts: stations.map(s => [s[0], s[6] + 0.04, 0]), color: copper, width: 1.35 });

    // Cross-sectional ribs
    stations.forEach((s, i) => {
      if (i === 0 || i === 1 || i === 2 || i === 4 || i === 5 || i === 6 || i === 8 || i === 9) {
        curves.push({
          pts: [
            [s[0], s[2], -s[1]],
            [s[0], s[4], -s[3]],
            [s[0], s[6], -s[5]],
            [s[0], s[6] + 0.04, 0],
            [s[0], s[6],  s[5]],
            [s[0], s[4],  s[3]],
            [s[0], s[2],  s[1]],
          ],
          color: i === 4 || i === 5 ? "rgba(236, 234, 228, 0.34)" : "rgba(236, 234, 228, 0.19)",
          width: 0.85,
        });
      }
    });

    // Headlight DRL signatures
    for (const side of [-1, 1]) {
      curves.push({
        pts: [[-2.18, 0.31, side * 0.44], [-1.96, 0.42, side * 0.72], [-1.62, 0.51, side * 0.88]],
        color: "rgba(255, 248, 228, 0.95)",
        width: 2.0,
      });
    }

    // Continuous crimson rear light bar
    curves.push({
      pts: [[2.24, 0.55, -0.74], [2.27, 0.56, 0], [2.24, 0.55, 0.74]],
      color: crimson,
      width: 2.4,
    });

    // Active rear aero wing
    curves.push({
      pts: [[1.96, 0.89, -0.82], [2.16, 0.94, -0.82], [2.16, 0.94, 0.82], [1.96, 0.89, 0.82], [1.96, 0.89, -0.82]],
      color: copper,
      width: 1.5,
    });
    for (const side of [-1, 1]) {
      curves.push({ pts: [[1.98, 0.68, side * 0.38], [2.04, 0.91, side * 0.38]], color: copper, width: 1.2 });
    }

    // Wheels (4 forged spoked wheels)
    const wheels = [];
    for (const wx of [-1.36, 1.34]) {
      for (const side of [-1, 1]) {
        const radius = wx < 0 ? 0.34 : 0.365;
        const wz = side * (wx < 0 ? 0.91 : 0.95);
        wheels.push({ cx: wx, cy: radius, cz: wz, r: radius });
      }
    }

    return { curves, wheels };
  }

  const carModel = buildCarModel();

  function drawCar3d(dt) {
    if (!car3dCtx || !mode3dActive) return;
    const rect = car3dCanvas.getBoundingClientRect();
    const w = rect.width, h = rect.height;
    if (w < 10) return;

    if (autoOrbit && !prefersReduced) {
      targetYaw += dt * 0.28;
    }
    yaw = lerp(yaw, targetYaw, 0.08);
    pitch = lerp(pitch, targetPitch, 0.08);

    if (wireAngleReadout) {
      const yDeg = (((Math.round(yaw * 180 / Math.PI)) % 360) + 360) % 360;
      const pDeg = Math.round(pitch * 180 / Math.PI);
      wireAngleReadout.innerHTML = `YAW ${yDeg}° &nbsp; PITCH ${pDeg}°`;
    }

    car3dCtx.clearRect(0, 0, w, h);

    const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
    const cosP = Math.cos(pitch), sinP = Math.sin(pitch);
    const fov = Math.min(w, h) * 1.15;
    const camDist = 5.4;

    function project(x, y, z) {
      const cy = y - 0.42;
      const rx = x * cosY - z * sinY;
      const rz = x * sinY + z * cosY;
      const ry = cy * cosP - rz * sinP;
      const depth = cy * sinP + rz * cosP + camDist;
      const scale = fov / Math.max(0.8, depth);
      return { sx: w * 0.5 + rx * scale, sy: h * 0.52 - ry * scale, depth };
    }

    // Minimalist turntable concentric rings on studio floor
    car3dCtx.strokeStyle = "rgba(236, 234, 228, 0.07)";
    car3dCtx.lineWidth = 1;
    for (const rad of [2.6, 3.3, 4.0]) {
      car3dCtx.beginPath();
      const segs = 48;
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const p = project(Math.cos(a) * rad, 0, Math.sin(a) * rad);
        if (i === 0) car3dCtx.moveTo(p.sx, p.sy);
        else car3dCtx.lineTo(p.sx, p.sy);
      }
      car3dCtx.stroke();
    }

    // Body wireframe curves
    for (const c of carModel.curves) {
      car3dCtx.strokeStyle = c.color;
      car3dCtx.lineWidth = c.width;
      car3dCtx.beginPath();
      c.pts.forEach((pt, idx) => {
        const p = project(pt[0], pt[1], pt[2]);
        if (idx === 0) car3dCtx.moveTo(p.sx, p.sy);
        else car3dCtx.lineTo(p.sx, p.sy);
      });
      car3dCtx.stroke();
    }

    // Rotating spoked wheels
    const wheelSpin = autoOrbit && !prefersReduced ? performance.now() * 0.0022 : 0;
    for (const wh of carModel.wheels) {
      const steps = 22;
      car3dCtx.strokeStyle = "rgba(236, 234, 228, 0.65)";
      car3dCtx.lineWidth = 1.3;
      car3dCtx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        const p = project(wh.cx + Math.cos(a) * wh.r, wh.cy + Math.sin(a) * wh.r, wh.cz);
        if (i === 0) car3dCtx.moveTo(p.sx, p.sy);
        else car3dCtx.lineTo(p.sx, p.sy);
      }
      car3dCtx.stroke();

      // Inner rim & spokes
      car3dCtx.strokeStyle = "rgba(201, 91, 60, 0.85)";
      car3dCtx.lineWidth = 1.05;
      for (let sp = 0; sp < 5; sp++) {
        const a = wheelSpin + (sp / 5) * Math.PI * 2;
        const p0 = project(wh.cx, wh.cy, wh.cz);
        const p1 = project(wh.cx + Math.cos(a) * wh.r * 0.78, wh.cy + Math.sin(a) * wh.r * 0.78, wh.cz);
        car3dCtx.beginPath();
        car3dCtx.moveTo(p0.sx, p0.sy);
        car3dCtx.lineTo(p1.sx, p1.sy);
        car3dCtx.stroke();
      }
    }
  }

  /* =========================================================
     COCKPIT DRIVE MODE SWITCHER
     ========================================================= */
  const driveSpecs = {
    strada: { power: "980 HP", susp: "Adaptive GT", ride: "115 mm", aero: "Low Drag", cls: "" },
    corsa:  { power: "1,240 HP", susp: "Active Stiff", ride: "98 mm", aero: "Balanced", cls: "mode-corsa" },
    pista:  { power: "1,420 HP", susp: "Track Lock", ride: "82 mm", aero: "Max Downforce", cls: "mode-pista" },
  };
  const driveBtns = Array.from(document.querySelectorAll(".drive-btn"));
  driveBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const m = driveSpecs[btn.dataset.drive];
      if (!m) return;
      driveBtns.forEach((b) => {
        const active = b === btn;
        b.classList.toggle("active", active);
        b.setAttribute("aria-selected", String(active));
      });
      document.getElementById("drive-power").textContent = m.power;
      document.getElementById("drive-susp").textContent = m.susp;
      document.getElementById("drive-ride").textContent = m.ride;
      document.getElementById("drive-aero").textContent = m.aero;
      cockpitOverlay.className = "cockpit-overlay " + m.cls;
    });
  });

  /* =========================================================
     COMMISSION FINISH SWATCHES & FORM
     ========================================================= */
  let selectedFinish = "Matte Obsidian";
  const finishNameEl = document.getElementById("finish-name");
  const swatches = Array.from(document.querySelectorAll(".swatch"));
  swatches.forEach((sw) => {
    sw.addEventListener("click", () => {
      swatches.forEach((s) => s.classList.remove("active"));
      sw.classList.add("active");
      selectedFinish = sw.dataset.finish;
      finishNameEl.textContent = selectedFinish;
    });
  });

  const commissionForm = document.getElementById("commission-form");
  const formFeedback = document.getElementById("form-feedback");
  if (commissionForm) {
    commissionForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const nameVal = document.getElementById("client-name").value.trim();
      const emailVal = document.getElementById("client-email").value.trim();
      if (!nameVal || !emailVal) return;
      formFeedback.textContent = `Dossier reserved for ${nameVal} — ${selectedFinish} configuration sent to ${emailVal}.`;
      commissionForm.reset();
    });
  }

  /* =========================================================
     INTERSECTION OBSERVER (REVEAL & NUMERIC COUNT-UP)
     ========================================================= */
  const revealObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("in-view");
      }
    });
  }, { threshold: 0.16 });

  document.querySelectorAll(".reveal").forEach((el) => revealObserver.observe(el));

  const countObserver = new IntersectionObserver((entries, obs) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      const el = entry.target;
      obs.unobserve(el);
      const target = parseFloat(el.dataset.target);
      const decimals = parseInt(el.dataset.decimals || "0", 10);
      if (prefersReduced) {
        el.textContent = target.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
        return;
      }
      const start = performance.now();
      const duration = 1250;
      const tick = (now) => {
        const t = clamp((now - start) / duration);
        const eased = 1 - Math.pow(1 - t, 3);
        const current = target * eased;
        el.textContent = decimals > 0
          ? current.toFixed(decimals)
          : Math.round(current).toLocaleString();
        if (t < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }, { threshold: 0.45 });

  document.querySelectorAll(".spec-num").forEach((el) => countObserver.observe(el));

  /* Track active chapter in rail & top nav */
  const sectionIds = ["hero", "aero", "studio", "chassis", "cockpit", "specs"];
  const sectionObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      const id = entry.target.id;
      railDots.forEach((d) => d.classList.toggle("active", d.dataset.section === id));
      navLinks.forEach((l) => l.classList.toggle("active", l.getAttribute("href") === `#${id}`));
    });
  }, { rootMargin: "-40% 0px -45% 0px" });

  sectionIds.forEach((id) => {
    const el = document.getElementById(id);
    if (el) sectionObserver.observe(el);
  });

  /* =========================================================
     MASTER ANIMATION LOOP
     ========================================================= */
  let lastTime = performance.now();

  function updateDepthFrame(el, dirSign) {
    if (!el || prefersReduced) return;
    const rect = el.getBoundingClientRect();
    const viewH = window.innerHeight;
    const norm = clamp((viewH - rect.top) / (viewH + rect.height), 0, 1);
    const tiltX = (0.5 - norm) * 14;
    const tiltY = (0.5 - norm) * 11 * dirSign;
    el.style.transform = `rotateX(${tiltX.toFixed(2)}deg) rotateY(${tiltY.toFixed(2)}deg) translateY(${((0.5 - norm) * 28).toFixed(1)}px)`;
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    // Smooth cursor damping
    mouseX = lerp(mouseX, targetMouseX, 0.08);
    mouseY = lerp(mouseY, targetMouseY, 0.08);

    // Header & global scroll readout
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const globalP = clamp(window.scrollY / maxScroll);
    if (header) header.classList.toggle("scrolled", window.scrollY > 40);
    if (scrollReadout) scrollReadout.textContent = `${String(Math.round(globalP * 100)).padStart(2, "0")}%`;

    // 01 HERO 3D PARALLAX
    const heroP = getSectionProgress(heroSection);
    if (!prefersReduced && heroStage && heroCarImg && heroCopy) {
      const tiltY = mouseX * 3.8 * (1 - heroP * 0.7);
      const tiltX = -mouseY * 2.8 * (1 - heroP * 0.7);
      heroStage.style.transform = `rotateY(${tiltY.toFixed(2)}deg) rotateX(${tiltX.toFixed(2)}deg)`;
      const zoom = 1 + heroP * 0.16;
      heroCarImg.style.transform = `scale(${zoom.toFixed(3)}) translate3d(${(-mouseX * 14).toFixed(1)}px, ${(heroP * 38 - mouseY * 8).toFixed(1)}px, 0)`;
      heroSheen.style.background = `radial-gradient(680px circle at ${(50 + mouseX * 22).toFixed(1)}% ${(46 + mouseY * 18).toFixed(1)}%, rgba(236, 234, 228, 0.13), transparent 62%)`;
      heroCopy.style.opacity = String(clamp(1 - heroP * 1.45));
      heroCopy.style.transform = `translateZ(65px) translateY(${(-heroP * 90).toFixed(1)}px)`;
      if (heroScrollCue) heroScrollCue.style.opacity = String(clamp(1 - heroP * 3));
    }

    // 02 WIND TUNNEL SCROLL CHOREOGRAPHY
    aeroProgress = getSectionProgress(aeroSection);
    smoothAeroProgress = lerp(smoothAeroProgress, aeroProgress, 0.1);
    if (aeroCarWrap && !prefersReduced) {
      const scale = 0.94 + smoothAeroProgress * 0.09;
      const rotY = (0.5 - smoothAeroProgress) * 9;
      const shiftX = (0.5 - smoothAeroProgress) * 34;
      aeroCarWrap.style.transform = `translateX(${shiftX.toFixed(1)}px) rotateY(${rotY.toFixed(2)}deg) scale(${scale.toFixed(3)})`;
    }
    wheelAngle -= dt * (60 + smoothAeroProgress * 460);
    if (wheelFront && wheelRear) {
      const op = smoothAeroProgress > 0.05 && smoothAeroProgress < 0.98 ? Math.min(1, smoothAeroProgress * 2.5) : 0;
      wheelFront.style.opacity = String(op.toFixed(2));
      wheelRear.style.opacity = String(op.toFixed(2));
      wheelFront.style.transform = `rotate(${wheelAngle.toFixed(1)}deg)`;
      wheelRear.style.transform = `rotate(${wheelAngle.toFixed(1)}deg)`;
    }

    // Update live aero telemetry
    const speedKmh = Math.round(lerp(120, 340, smoothAeroProgress));
    const downforceKg = Math.round(lerp(185, 680, Math.pow(smoothAeroProgress, 1.35)));
    const wingDeg = lerp(2.0, 18.0, smoothAeroProgress).toFixed(1);
    if (telSpeed) telSpeed.innerHTML = `${speedKmh} <small>km/h</small>`;
    if (telDownforce) telDownforce.innerHTML = `${downforceKg} <small>kg</small>`;
    if (telWing) telWing.innerHTML = `${wingDeg} <small>deg</small>`;

    if (calloutFront) calloutFront.classList.toggle("visible", aeroProgress > 0.12 && aeroProgress < 0.95);
    if (calloutRoof) calloutRoof.classList.toggle("visible", aeroProgress > 0.34 && aeroProgress < 0.95);
    if (calloutRear) calloutRear.classList.toggle("visible", aeroProgress > 0.58 && aeroProgress < 0.97);

    drawAeroStreamlines(dt);

    // 03 PROCEDURAL 3D WIREFRAME
    drawCar3d(dt);

    // 04 DEPTH TILT FRAMES
    updateDepthFrame(frameWheel, 1);
    updateDepthFrame(frameRear, -1);

    // 05 COCKPIT SCROLL ZOOM
    if (cockpitBgWrap && !prefersReduced) {
      const cp = getSectionProgress(cockpitSection);
      const cz = 1.0 + cp * 0.16;
      cockpitBgWrap.style.transform = `scale(${cz.toFixed(3)}) translateY(${(-cp * 22).toFixed(1)}px)`;
    }

    requestAnimationFrame(frame);
  }

  /* Initialize */
  resizeAeroCanvas();
  initAeroParticles();
  resizeCar3dCanvas();
  window.addEventListener("resize", () => {
    resizeAeroCanvas();
    resizeCar3dCanvas();
  });
  requestAnimationFrame(frame);
})();
