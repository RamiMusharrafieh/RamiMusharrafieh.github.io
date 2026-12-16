(() => {
  'use strict';
  const canvas = document.querySelector('#arcade-canvas'), api = globalThis.EpitopeEscape;
  if (!canvas || !api) return;
  const mainCtx = canvas.getContext('2d');if (!mainCtx) return;
  const P = 4;
  const MONO = 'ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace';
  const stage = document.createElement('canvas');
  let stageCtx = stage.getContext('2d');
  const textLayer = document.createElement('canvas');
  let textCtx = textLayer.getContext('2d', {willReadFrequently: true});
  let textQueue = [], staticText = [], stripe = 1;
  const {World, FORMATS, LIGAND, H, MEMBRANE_TOP, MEMBRANE_BOTTOM, playerPieces} = api;
  const world = new World(1);
  const $ = id => document.getElementById(id);
  const cabinet = $('escape-cabinet'), overlay = $('game-overlay'), startButton = $('game-start'), pauseButton = $('game-pause');
  const leftButton = $('move-left'), rightButton = $('move-right'), soundButton = $('game-sound'), expandButton = $('game-expand');
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const keys = {left: new Set(), right: new Set()};
  const dragPointers = new Set();
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const fmt = n => Math.floor(n).toLocaleString('en-US');
  const hexToRgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

  const INK = {
    black: '#000000', white: '#eef3f8',
    red: '#e5534b', orange: '#f0a04b', yellow: '#f2cc4b', green: '#8ddb5a',
    mint: '#5fd4b0', blue: '#6cb6ff', purple: '#a97cf0', pink: '#e660c0',
    salmon: '#f0866b', sky: '#9cc8f5', slate: '#56708f', dim: '#2c3d55', deep: '#16243a'
  };
  const FORMAT_INK = {fab: INK.orange, igg: INK.blue, scfv: INK.purple, fab2: INK.pink, igm: INK.yellow};
  function ink(color) {
    if (color === LIGAND.color || color === LIGAND.light) return INK.green;
    for (const format of FORMATS) if (format.color === color || format.light === color) return FORMAT_INK[format.id];
    return INK.sky;
  }

  const formatSprites = new Map();
  let running = false, paused = false, frame = 0, last = 0, hudTime = 0, endAge = 0;
  let background = null, particles = [], floaters = [], best = 0, longest = 0, audio = null, soundOn = false;
  try { const record = JSON.parse(localStorage.getItem('epitope-escape-record') || '{}');best = Math.max(0, Number(record.score) || 0);longest = Math.max(0, Number(record.time) || 0); } catch {}

  const rasterCache = new Map();
  function raster(key, halfW, halfH, inks, paint) {
    const cached = rasterCache.get(key);if (cached) return cached;
    const w = Math.ceil(halfW * 2 / P) + 2, h = Math.ceil(halfH * 2 / P) + 2;
    const image = document.createElement('canvas');image.width = w;image.height = h;
    const g = image.getContext('2d', {willReadFrequently: true});
    g.setTransform(1 / P, 0, 0, 1 / P, w / 2, h / 2);paint(g);
    const frame = g.getImageData(0, 0, w, h), d = frame.data, pal = inks.map(hexToRgb);
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 128) { d[i + 3] = 0;continue; }
      let best = pal[0], bestDistance = Infinity;
      for (const c of pal) { const dist = (d[i] - c[0]) ** 2 + (d[i + 1] - c[1]) ** 2 + (d[i + 2] - c[2]) ** 2;if (dist < bestDistance) { bestDistance = dist;best = c; } }
      d[i] = best[0];d[i + 1] = best[1];d[i + 2] = best[2];d[i + 3] = 255;
    }
    g.putImageData(frame, 0, 0);
    const sprite = {image, w, h};
    rasterCache.set(key, sprite);
    if (rasterCache.size > 600) rasterCache.delete(rasterCache.keys().next().value);
    return sprite;
  }
  function blit(sprite, x, y, target = stageCtx) {
    target.drawImage(sprite.image, Math.round(x / P - sprite.w / 2), Math.round(y / P - sprite.h / 2));
  }
  function block(x, y, w, h, color, target = stageCtx) {
    target.fillStyle = color;
    target.fillRect(Math.round(x / P), Math.round(y / P), Math.max(1, Math.round(w / P)), Math.max(1, Math.round(h / P)));
  }
  function capsule(g, p, color, extra = 0) {
    g.beginPath();g.moveTo(p.ax, p.ay);g.lineTo(p.bx, p.by);
    g.strokeStyle = color;g.lineWidth = p.r * 2 + extra;g.lineCap = 'round';g.stroke();
  }
  function ring(radius, color, width = P) {
    const r = Math.round(radius / P) * P;
    return raster(`ring:${r}:${color}:${width}`, r + width, r + width, [color], g => {
      g.beginPath();g.arc(0, 0, r, 0, Math.PI * 2);g.strokeStyle = color;g.lineWidth = width;g.stroke();
    });
  }

  const ANGLE_STEP = .06;
  function antibodySprite(format, angle) {
    const step = Math.round(angle / ANGLE_STEP), a = step * ANGLE_STEP, color = FORMAT_INK[format.id];
    const seam = format.id !== 'igm';
    return raster(`ab:${format.id}:${step}`, format.radius + 2, format.radius + 2, [color, INK.black], g => {
      g.rotate(a);
      for (const p of format.pieces) if (!p.shade || !seam) capsule(g, p, color);
      if (seam) for (const p of format.pieces) if (p.shade) { capsule(g, p, INK.black, P * 1.7);capsule(g, p, color); }
    });
  }
  function ligandSprite(angle) {
    const turn = Math.PI / 3, step = Math.round(((angle % turn) + turn) % turn / .1);
    return raster(`lig:${step}`, LIGAND.radius + 2, LIGAND.radius + 2, [INK.green, INK.black], g => {
      g.rotate(step * .1);g.beginPath();
      for (let i = 0; i < 6; i++) { const t = i * turn, x = Math.cos(t) * LIGAND.radius, y = Math.sin(t) * LIGAND.radius;if (i) g.lineTo(x, y);else g.moveTo(x, y); }
      g.closePath();g.fillStyle = INK.green;g.fill();
      g.fillStyle = INK.black;g.fillRect(-P * .75, -P * .75, P * 1.5, P * 1.5);
    });
  }
  const PROTEIN_Y = 556;
  function proteinSprite(state, bend) {
    const b = Math.round(bend / 2) * 2;
    const body = state === 'bound' ? INK.red : INK.white;
    const coil = state === 'bound' ? INK.red : INK.mint;
    const cap = state === 'bound' ? INK.red : state === 'capture' ? INK.green : INK.mint;
    return raster(`prot:${state}:${b}`, 40, 94, [INK.white, INK.mint, INK.red, INK.green, INK.black], g => {
      g.translate(0, -PROTEIN_Y);
      for (const p of playerPieces(0)) capsule(g, p, body);
      g.fillStyle = INK.black;g.fillRect(-9, 495, P, 16);g.fillRect(6, 508, P, P);
      g.fillStyle = cap;g.fillRect(-10, 479, 20, P);
      for (const side of [-1, 1]) {
        const x = side * 10;
        g.fillStyle = coil;g.fillRect(x - 6, 539, 12, 69);
        g.fillStyle = INK.black;
        for (let y = 545, i = 0; y < 604; y += 9, i++) g.fillRect(x + (i % 2 ? 0 : -6), y, 6, 3);
      }
      g.strokeStyle = coil;g.lineWidth = P;g.lineCap = 'butt';g.beginPath();
      g.moveTo(-10, 606);g.bezierCurveTo(-21 + b, 624, 6 + b, 621, -5 + b, 641);
      g.moveTo(10, 607);g.bezierCurveTo(24 + b, 619, 4 + b, 626, 18 + b, 634);g.stroke();
    });
  }

  function label(value, x, y, size = 13, color = INK.slate, align = 'center') {
    textQueue.push({value, x, y, size, color, align, alpha: 1});
  }
  function flushText() {
    const items = staticText.concat(textQueue);
    const w = textLayer.width, h = textLayer.height;
    if (!items.length || !w || !h) return;
    const scale = w / world.width;
    textCtx.clearRect(0, 0, w, h);
    textCtx.textBaseline = 'middle';
    for (const t of items) {
      textCtx.globalAlpha = t.alpha ?? 1;
      textCtx.fillStyle = t.color;
      textCtx.font = `800 ${Math.max(8, Math.round(t.size * scale))}px ${MONO}`;
      textCtx.textAlign = t.align;
      textCtx.fillText(String(t.value), Math.round(t.x * scale), Math.round(t.y * scale));
    }
    textCtx.globalAlpha = 1;
    const frame = textCtx.getImageData(0, 0, w, h), d = frame.data;
    for (let y = 0; y < h; y++) {
      const dim = Math.floor(y / stripe) % 2 === 1;
      for (let i = y * w * 4, end = i + w * 4; i < end; i += 4) {
        if (d[i + 3] < 110) { d[i + 3] = 0;continue; }
        d[i + 3] = 255;
        if (dim) { d[i] *= .64;d[i + 1] *= .64;d[i + 2] *= .64; }
      }
    }
    textCtx.putImageData(frame, 0, 0);
    mainCtx.imageSmoothingEnabled = false;
    mainCtx.drawImage(textLayer, 0, 0, canvas.width, canvas.height);
  }

  function cacheBackground() {
    const held = textQueue;textQueue = [];
    background = document.createElement('canvas');
    background.width = Math.round(world.width / P);background.height = Math.round(H / P);
    const g = background.getContext('2d');
    g.fillStyle = INK.black;g.fillRect(0, 0, background.width, background.height);
    label('EXTRACELLULAR SPACE', 28, 30, 12, INK.slate, 'left');label('INTRACELLULAR SPACE', 28, 634, 12, INK.slate, 'left');
    staticText = textQueue;textQueue = held;
  }
  function drawMembrane() {
    const width = world.width, cols = Math.round(width / P), spacing = 5;
    const shift = motion.matches ? 0 : Math.floor(world.time * 1.5) % spacing;
    const top = Math.round((MEMBRANE_TOP - 4) / P), bottom = Math.round((MEMBRANE_BOTTOM + 4) / P) - 2;
    stageCtx.fillStyle = INK.mint;stageCtx.fillRect(0, top - 3, cols, 1);
    const player = Math.round(world.player.x / P);
    for (let c = shift - spacing; c < cols + spacing; c += spacing) {
      if (Math.abs(c + 1 - player) < 7) continue;
      stageCtx.fillStyle = INK.slate;stageCtx.fillRect(c, top, 2, 2);stageCtx.fillRect(c, bottom, 2, 2);
      stageCtx.fillStyle = INK.deep;
      stageCtx.fillRect(c, top + 2, 1, 4);stageCtx.fillRect(c + 1, top + 2, 1, 4);
      stageCtx.fillRect(c, bottom - 4, 1, 4);stageCtx.fillRect(c + 1, bottom - 4, 1, 4);
    }
    if (Math.abs(world.player.x - (width - 98)) > 110) label('LIPID BILAYER', width - 98, 573, 11, INK.slate);
  }
  function drawProtein() {
    const x = world.player.x, bound = world.phase === 'bound';
    const capturePulse = clamp((world.captureUntil - world.time) / .42, 0, 1);
    if (capturePulse && !bound && !motion.matches) blit(ring(32 + (1 - capturePulse) * 17, INK.green), x, 501);
    blit(proteinSprite(bound ? 'bound' : capturePulse ? 'capture' : 'idle', clamp(-world.player.vx * .025, -10, 10)), x, PROTEIN_Y);
    if (running && world.time < 2.3 && world.phase === 'playing') { label('YOUR PROTEIN', x, 449, 12, INK.white);block(x - 2, 458, 4, 11, INK.mint); }
  }
  function drawAntibody(h) {
    const format = h.format, color = FORMAT_INK[format.id];
    if ((h.fade ?? 1) < 1 && Math.floor((h.fade ?? 1) * 10) % 2) return;
    blit(antibodySprite(format, h.angle), h.x, h.y);
    if (h.status === 'falling' && h.y > 5 && h.y + format.radius + 28 < MEMBRANE_TOP - 35) label(format.name, h.x, h.y + format.radius + 14, 13, color);
    if (h.age < .8 && h.y < 75 && h.status === 'falling') {
      block(h.x - 16, 62, 32, 4, color);block(h.x - 6, 68, 12, 4, color);block(h.x - 2, 72, 4, 4, color);
    }
  }
  function drawLigand(ligand) {
    if (ligand.fade < 1 && Math.floor(ligand.fade * 10) % 2) return;
    blit(ligandSprite(motion.matches ? 0 : ligand.age * .38), ligand.x, ligand.y);
    if (ligand.y > 14 && ligand.y < 440 && ligand.status === 'falling') label('+' + LIGAND.points, ligand.x, ligand.y + 29, 12, INK.green);
  }
  function drawLegends() {
    const side = 34;
    document.querySelectorAll('[data-format]').forEach(icon => {
      const format = FORMATS.find(f => f.id === icon.dataset.format);if (!format) return;
      const sprite = antibodySprite(format, 0), d = sprite.image.getContext('2d').getImageData(0, 0, sprite.w, sprite.h).data;
      let x0 = sprite.w, y0 = sprite.h, x1 = -1, y1 = -1;
      for (let y = 0; y < sprite.h; y++) for (let x = 0; x < sprite.w; x++) if (d[(y * sprite.w + x) * 4 + 3]) { x0 = Math.min(x0, x);y0 = Math.min(y0, y);x1 = Math.max(x1, x);y1 = Math.max(y1, y); }
      if (x1 < 0) return;
      const bw = x1 - x0 + 1, bh = y1 - y0 + 1, k = Math.max(1, Math.floor((side - 2) / Math.max(bw, bh)));
      icon.width = side;icon.height = side;
      const g = icon.getContext('2d');if (!g) return;
      g.imageSmoothingEnabled = false;g.clearRect(0, 0, side, side);
      g.drawImage(sprite.image, x0, y0, bw, bh, Math.round((side - bw * k) / 2), Math.round((side - bh * k) / 2), bw * k, bh * k);
    });
  }
  function draw() {
    if (!background) return;
    const width = world.width, fieldBottom = Math.round((MEMBRANE_TOP - 1) / P);
    textQueue = [];
    stageCtx.setTransform(1, 0, 0, 1, 0, 0);stageCtx.imageSmoothingEnabled = false;
    stageCtx.drawImage(background, 0, 0);
    stageCtx.save();stageCtx.beginPath();stageCtx.rect(0, 0, stage.width, fieldBottom);stageCtx.clip();
    for (const ligand of world.ligands) drawLigand(ligand);
    for (const antibody of world.antibodies) drawAntibody(antibody);
    stageCtx.restore();drawMembrane();drawProtein();
    for (const p of particles) if (p.life / p.max > .2 || Math.floor(p.life * 30) % 2) block(p.x - P / 2, p.y - P / 2, P, P, ink(p.color));
    for (const p of floaters) if (p.life > .12 || Math.floor(p.life * 40) % 2) label(p.text, p.x, p.y, 13, ink(p.color));
    label(`PRESSURE ${world.level}`, width - 27, 30, 12, INK.salmon, 'right');
    if (world.binding) {
      const hit = world.binding;
      blit(ring(15, INK.red), hit.x, hit.y);blit(ring(23, INK.red), hit.x, hit.y);
      label('BINDING DETECTED', clamp(world.player.x, 104, width - 104), 443, 13, INK.red);
    }
    mainCtx.setTransform(1, 0, 0, 1, 0, 0);
    mainCtx.imageSmoothingEnabled = false;
    mainCtx.clearRect(0, 0, canvas.width, canvas.height);
    mainCtx.drawImage(stage, 0, 0, canvas.width, canvas.height);
    flushText();
  }
  function updateHUD() {
    $('game-score').textContent = fmt(world.score);$('game-time').textContent = world.time.toFixed(1) + 's';$('game-dodged').textContent = world.dodged;
    $('game-captured').textContent = world.captured;
    $('game-best').textContent = fmt(Math.max(best, world.score));$('game-longest').textContent = Math.max(longest, world.time).toFixed(1) + 's';
    const text = world.phase === 'bound' ? 'Bound by ' + world.binding.format : paused ? 'Paused' : !running ? 'Ready' : 'Pressure ' + world.level;
    if ($('game-mode').textContent !== text) $('game-mode').textContent = text;
  }
  function announce(message) { $('game-live').textContent = message; }
  function saveRecord() {
    best = Math.max(best, world.score);longest = Math.max(longest, world.time);
    try { localStorage.setItem('epitope-escape-record', JSON.stringify({score: best, time: longest})); } catch {}
  }
  function unlockAudio() {
    if (!soundOn) return;
    try { const Audio = window.AudioContext || window.webkitAudioContext;if (!audio && Audio) audio = new Audio();if (audio?.state === 'suspended') audio.resume().catch(() => {}); } catch { soundOn = false;soundButton.textContent = 'Sound off';soundButton.setAttribute('aria-pressed', 'false'); }
  }
  function tone(frequency, length = .1, volume = .025) {
    if (!soundOn || !audio || audio.state !== 'running') return;
    const oscillator = audio.createOscillator(), gain = audio.createGain(), now = audio.currentTime;
    oscillator.frequency.setValueAtTime(frequency, now);oscillator.frequency.exponentialRampToValueAtTime(frequency * .72, now + length);
    gain.gain.setValueAtTime(volume, now);gain.gain.exponentialRampToValueAtTime(.001, now + length);
    oscillator.connect(gain);gain.connect(audio.destination);oscillator.onended = () => { oscillator.disconnect();gain.disconnect(); };oscillator.start(now);oscillator.stop(now + length);
  }
  function clearControls() {
    keys.left.clear();keys.right.clear();dragPointers.clear();world.release();
    [leftButton, rightButton].forEach(button => { button.classList.remove('is-held');button.setAttribute('aria-pressed', 'false'); });
  }
  function move(side, token, down) {
    if (!running || paused || world.phase !== 'playing') return;
    if (down) keys[side].add(token);else keys[side].delete(token);
    const direction = Number(keys.right.size > 0) - Number(keys.left.size > 0);
    world.setDirection(direction);
    [leftButton, rightButton].forEach((button, i) => { const held = keys[i ? 'right' : 'left'].size > 0;button.classList.toggle('is-held', held);button.setAttribute('aria-pressed', String(held)); });
  }
  function handleEvents() {
    for (const event of world.consumeEvents()) {
      if (event.kind === 'capture') {
        floaters.push({x: clamp(world.player.x, 80, world.width - 80), y: 450, text: 'LIGAND +' + event.points, color: LIGAND.color, life: .9});
        if (floaters.length > 12) floaters.shift();
        if (!motion.matches) for (let i = 0; i < 10; i++) {
          const a = i / 10 * Math.PI * 2;particles.push({x: event.x, y: event.y, vx: Math.cos(a) * 58, vy: Math.sin(a) * 40 - 24, life: .45, max: .45, size: 2, color: LIGAND.color});
        }
        if (particles.length > 90) particles.splice(0, particles.length - 90);
        tone(1100, .12, .024);announce(`Ligand captured. Plus ${event.points} points. ${event.captured} captured.`);
      }
      if (event.kind === 'dodge') {
        floaters.push({x: event.x, y: event.y - 9, text: event.nearMiss ? 'CLOSE ESCAPE +' + event.points : '+' + event.points, color: event.nearMiss ? '#bed9f2' : event.color, life: .8});
        if (floaters.length > 12) floaters.shift();
        if (!motion.matches) for (let i = 0; i < 7; i++) {
          const a = i / 7 * Math.PI * 2;particles.push({x: event.x, y: event.y, vx: Math.cos(a) * 45, vy: Math.sin(a) * 24 - 28, life: .4, max: .4, size: 1.6, color: event.color});
        }
        if (particles.length > 90) particles.splice(0, particles.length - 90);
        tone(event.nearMiss ? 880 : 620, .055, .014);
      }
      if (event.kind === 'level') { tone(440, .13);announce(`Pressure ${event.level}. Antibodies are arriving faster.`); }
      if (event.kind === 'bound') {
        clearControls();endAge = 0;saveRecord();tone(150, .35, .04);
        announce(`${event.format} bound your protein. Game over after ${event.time.toFixed(1)} seconds. Score ${event.score}.`);
      }
    }
  }
  function tick(now) {
    frame = 0;if (!running || paused) return;
    const dt = last ? Math.min((now - last) / 1000, .05) : 1 / 60;last = now;
    if (world.phase === 'playing') { world.update(dt);handleEvents(); }
    else if (world.phase === 'bound') { endAge += dt;if (endAge > .58) finish(); }
    particles.forEach(p => { p.x += p.vx * dt;p.y += p.vy * dt;p.life -= dt; });particles = particles.filter(p => p.life > 0);
    floaters.forEach(p => { p.y -= dt * 24;p.life -= dt; });floaters = floaters.filter(p => p.life > 0);
    hudTime += dt;if (hudTime > .08) { hudTime = 0;updateHUD(); }
    draw();if (running && !paused) frame = requestAnimationFrame(tick);
  }
  function schedule() { if (!frame && running && !paused && !document.hidden) frame = requestAnimationFrame(tick); }
  function begin() {
    if (running && paused) { setPaused(false);return; }
    if (frame) cancelAnimationFrame(frame);frame = 0;clearControls();
    world.start(Date.now() >>> 0);running = true;paused = false;world.paused = false;last = 0;endAge = 0;particles = [];floaters = [];
    overlay.hidden = true;pauseButton.disabled = false;pauseButton.textContent = 'Pause';unlockAudio();updateHUD();draw();
    announce(`Game started. Capture ligands for ${LIGAND.points} points each. One antibody contact ends the run.`);canvas.focus({preventScroll: true});schedule();
  }
  function finish() {
    running = false;paused = false;clearControls();saveRecord();pauseButton.disabled = true;overlay.hidden = false;
    $('game-kicker').textContent = 'Bound by ' + world.binding.format;$('game-kicker').hidden = false;
    $('game-title').hidden = true;$('game-message').hidden = true;
    startButton.textContent = 'Play again';updateHUD();startButton.focus({preventScroll: true});
  }
  function setPaused(value) {
    if (!running || world.phase !== 'playing') return;
    paused = value;world.paused = value;last = 0;clearControls();saveRecord();overlay.hidden = !paused;pauseButton.textContent = paused ? 'Resume' : 'Pause';
    if (paused) {
      if (frame) cancelAnimationFrame(frame);frame = 0;
      $('game-kicker').hidden = true;$('game-title').hidden = false;$('game-message').hidden = false;
      $('game-title').textContent = 'Paused';
      $('game-message').textContent = 'Press P or Escape to resume.';startButton.textContent = 'Resume';announce('Paused.');
    } else { canvas.focus({preventScroll: true});schedule(); }
    updateHUD();
  }
  function resize() {
    const rect = canvas.getBoundingClientRect(), width = rect.width < 560 ? 540 : 900;
    if (world.width !== width) {
      if (running && !paused && world.phase === 'playing') setPaused(true);
      world.setWidth(width);cacheBackground();
    }
    if (!background) cacheBackground();
    canvas.style.aspectRatio = `${world.width} / ${H}`;cabinet.style.setProperty('--arena-ratio', String(world.width / H));
    const stageWidth = Math.round(world.width / P), stageHeight = Math.round(H / P);
    if (stage.width !== stageWidth || stage.height !== stageHeight) { stage.width = stageWidth;stage.height = stageHeight; }
    stageCtx = stage.getContext('2d');stageCtx.imageSmoothingEnabled = false;
    const ratio = Math.min(window.devicePixelRatio || 1, 2), actualWidth = Math.max(1, Math.round(rect.width * ratio)), actualHeight = Math.max(1, Math.round(actualWidth * H / world.width));
    if (canvas.width !== actualWidth) canvas.width = actualWidth;if (canvas.height !== actualHeight) canvas.height = actualHeight;
    const textDivisor = actualWidth >= 900 ? 2 : 1;
    const textWidth = Math.max(1, Math.round(actualWidth / textDivisor)), textHeight = Math.max(1, Math.round(actualHeight / textDivisor));
    if (textLayer.width !== textWidth || textLayer.height !== textHeight) { textLayer.width = textWidth;textLayer.height = textHeight; }
    textCtx = textLayer.getContext('2d', {willReadFrequently: true});
    stripe = Math.max(1, Math.round(textHeight / Math.max(1, rect.height)));
    mainCtx.imageSmoothingEnabled = false;draw();
  }


  startButton.addEventListener('click', begin);pauseButton.addEventListener('click', () => setPaused(!paused));
  soundButton.addEventListener('click', () => { soundOn = !soundOn;soundButton.textContent = soundOn ? 'Sound on' : 'Sound off';soundButton.setAttribute('aria-pressed', String(soundOn));unlockAudio();if (soundOn) tone(523); });
  expandButton.addEventListener('click', async () => {
    try { if (document.fullscreenElement) await document.exitFullscreen();else if (cabinet.requestFullscreen) await cabinet.requestFullscreen(); }
    catch { announce('Full screen is unavailable here. You can still play in the page.'); }
  });
  if (!cabinet.requestFullscreen) expandButton.disabled = true;
  document.addEventListener('fullscreenchange', () => { expandButton.textContent = document.fullscreenElement ? 'Exit full screen' : 'Full screen';resize(); });
  [leftButton, rightButton].forEach((button, index) => {
    const side = index ? 'right' : 'left';
    button.addEventListener('pointerdown', event => { event.preventDefault();button.setPointerCapture(event.pointerId);move(side, 'pointer-' + event.pointerId, true); });
    const release = event => move(side, 'pointer-' + event.pointerId, false);
    button.addEventListener('pointerup', release);button.addEventListener('pointercancel', release);button.addEventListener('lostpointercapture', release);
    button.addEventListener('keydown', event => { if (event.key === ' ' || event.key === 'Enter') { event.preventDefault();move(side, 'button-key', true); } });
    button.addEventListener('keyup', event => { if (event.key === ' ' || event.key === 'Enter') { event.preventDefault();move(side, 'button-key', false); } });
  });
  function aim(event) {
    if (!running || paused || world.phase !== 'playing') return;
    const rect = canvas.getBoundingClientRect();world.setTarget((event.clientX - rect.left) / rect.width * world.width);
  }
  canvas.addEventListener('pointerdown', event => { if (!running || paused) return;event.preventDefault();canvas.setPointerCapture(event.pointerId);canvas.focus({preventScroll: true});dragPointers.add(event.pointerId);aim(event); });
  canvas.addEventListener('pointermove', event => { if (dragPointers.has(event.pointerId)) { event.preventDefault();aim(event); } });
  function stopDrag(event) { dragPointers.delete(event.pointerId);if (!dragPointers.size && !keys.left.size && !keys.right.size) world.release(); }
  canvas.addEventListener('pointerup', stopDrag);canvas.addEventListener('pointercancel', stopDrag);canvas.addEventListener('lostpointercapture', stopDrag);
  window.addEventListener('keydown', event => {
    if (!running || world.phase !== 'playing' || /^(INPUT|TEXTAREA|SELECT)$/.test(event.target?.tagName || '')) return;
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (['a', 'd', 'ArrowLeft', 'ArrowRight', 'p', 'Escape'].includes(key)) event.preventDefault();
    if ((key === 'p' || key === 'Escape') && !event.repeat) { setPaused(!paused);return; }if (paused) return;
    if (key === 'a' || key === 'ArrowLeft') move('left', key, true);if (key === 'd' || key === 'ArrowRight') move('right', key, true);
  });
  window.addEventListener('keyup', event => {
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (key === 'a' || key === 'ArrowLeft') move('left', key, false);if (key === 'd' || key === 'ArrowRight') move('right', key, false);
  });
  function leave() { if (running && world.phase === 'bound') finish();else if (running && !paused) setPaused(true); }
  window.addEventListener('blur', leave);document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); });
  window.addEventListener('pagehide', saveRecord);window.addEventListener('resize', resize, {passive: true});
  motion.addEventListener('change', () => { particles = [];draw(); });
  if (window.ResizeObserver) new ResizeObserver(resize).observe(canvas);
  resize();drawLegends();updateHUD();
})();
