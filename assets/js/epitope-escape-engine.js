(() => {
  'use strict';
  const W = 900, H = 660, MEMBRANE_TOP = 548, MEMBRANE_BOTTOM = 596;
  const STEP = 1 / 120, SPEED = 460, ACCELERATION = 3300;
  const LIGAND = Object.freeze({points: 100, radius: 12, speed: 154, color: '#c3f59b', light: '#eafed7'});
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const piece = (ax, ay, bx, by, r, shade = 0) => ({ax, ay, bx, by, r, shade});
  const igg = [piece(0, -29, 0, -6, 7), piece(0, -6, -18, 13, 6), piece(0, -6, 18, 13, 6), piece(-18, 13, -27, 28, 6), piece(18, 13, 27, 28, 6), piece(-10, 17, -19, 30, 3.5, 1), piece(10, 17, 19, 30, 3.5, 1)];
  const igm = [piece(0, 0, 0, 0, 10, 1)];
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 2 / 5 - Math.PI / 2;
    const rotation = a - Math.PI / 2, c = Math.cos(rotation), s = Math.sin(rotation);
    const transform = (x, y) => ({x: Math.cos(a) * 35 + (x * c - y * s) * .78, y: Math.sin(a) * 35 + (x * s + y * c) * .78});
    for (const p of igg) {
      const first = transform(p.ax, p.ay), last = transform(p.bx, p.by);
      igm.push(piece(first.x, first.y, last.x, last.y, p.r * .78, p.shade));
    }
    igm.push(piece(0, 0, Math.cos(a) * 17, Math.sin(a) * 17, 3, 1));
  }
  const FORMATS = [
    {id: 'igg', name: 'IgG', behavior: 'Drifting classic', description: 'A familiar Y with a gentle lateral drift.', color: '#e59f91', light: '#ffd3bd', speed: 136, wave: 11, rate: .85, drift: 17, spin: .06, points: 20, pieces: igg},
    {id: 'fab', name: 'Fab', behavior: 'Small & fast', description: 'One compact binding arm. The fastest descent.', color: '#e7c27e', light: '#fff0bd', speed: 224, wave: 0, rate: 0, drift: 0, spin: 0, points: 25, pieces: [piece(-5, -20, -5, 19, 6), piece(6, -11, 6, 19, 4.5, 1), piece(-5, 20, 6, 20, 2.5, 1)]},
    {id: 'scfv', name: 'scFv', behavior: 'Weaving fragment', description: 'A linked pair of domains that snakes sideways.', color: '#bca8e0', light: '#e1d3f5', speed: 176, wave: 53, rate: 1.55, drift: 0, spin: .08, points: 30, pieces: [piece(-1, -18, -1, -5, 8), piece(3, 10, 3, 23, 8, 1), piece(-4, -1, -12, 6, 2, 1), piece(-12, 6, 2, 11, 2, 1)]},
    {id: 'fab2', name: 'F(ab′)₂', behavior: 'Wide double arm', description: 'Two connected Fab arms cover a wider lane.', color: '#80cbb7', light: '#c6edda', speed: 127, wave: 22, rate: .9, drift: 6, spin: .11, points: 35, pieces: [piece(-8, -5, 8, -5, 4, 1), piece(-8, -5, -29, 15, 6), piece(8, -5, 29, 15, 6), piece(-29, 15, -37, 28, 6), piece(29, 15, 37, 28, 6), piece(-19, 17, -29, 30, 3.5, 1), piece(19, 17, 29, 30, 3.5, 1)]},
    {id: 'igm', name: 'IgM', behavior: 'Heavy pentamer', description: 'Five linked units. Slow descent, very broad footprint.', color: '#d89cae', light: '#f4cfda', speed: 87, wave: 7, rate: .55, drift: 7, spin: .28, points: 50, pieces: igm}
  ];
  FORMATS.forEach(format => { format.radius = Math.max(...format.pieces.map(p => Math.max(Math.hypot(p.ax, p.ay), Math.hypot(p.bx, p.by)) + p.r)); });

  function closest(x, y, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay, length2 = dx * dx + dy * dy;
    const t = length2 ? clamp(((x - ax) * dx + (y - ay) * dy) / length2, 0, 1) : 0;
    const px = ax + t * dx, py = ay + t * dy;
    return {distance: Math.hypot(x - px, y - py), x: px, y: py};
  }
  function segmentDistance(a, b) {
    const rx = a.bx - a.ax, ry = a.by - a.ay, sx = b.bx - b.ax, sy = b.by - b.ay;
    const denominator = rx * sy - ry * sx, dx = b.ax - a.ax, dy = b.ay - a.ay;
    if (Math.abs(denominator) > .000001) {
      const t = (dx * sy - dy * sx) / denominator, u = (dx * ry - dy * rx) / denominator;
      if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return {distance: 0, x: a.ax + rx * t, y: a.ay + ry * t};
    }
    return [closest(a.ax, a.ay, b.ax, b.ay, b.bx, b.by), closest(a.bx, a.by, b.ax, b.ay, b.bx, b.by), closest(b.ax, b.ay, a.ax, a.ay, a.bx, a.by), closest(b.bx, b.by, a.ax, a.ay, a.bx, a.by)].reduce((best, value) => value.distance < best.distance ? value : best);
  }
  function transformPieces(antibody) {
    const c = Math.cos(antibody.angle), s = Math.sin(antibody.angle);
    return antibody.format.pieces.map(p => ({
      ax: antibody.x + p.ax * c - p.ay * s, ay: antibody.y + p.ax * s + p.ay * c,
      bx: antibody.x + p.bx * c - p.by * s, by: antibody.y + p.bx * s + p.by * c, r: p.r, shade: p.shade
    }));
  }
  function playerPieces(x) {
    return [piece(x, 493, x, 517, 18), piece(x, 523, x, 548, 8), piece(x - 9, 488, x + 9, 488, 8)];
  }
  class World {
    constructor(seed = 1, width = W) { this.width = clamp(width, 500, W);this.start(seed);this.phase = 'ready'; }
    start(seed = 1) {
      this.seed = (seed >>> 0) || 1;this.phase = 'playing';this.paused = false;this.time = 0;this.accumulator = 0;
      this.player = {x: this.width / 2, vx: 0};this.direction = 0;this.targetX = null;
      this.antibodies = [];this.events = [];this.bonus = 0;this.dodged = 0;this.nearMisses = 0;
      this.ligands = [];this.captured = 0;this.nextLigand = .9;this.captureUntil = 0;
      this.level = 1;this.nextSpawn = .45;this.spawned = 0;this.nextId = 0;this.binding = null;
    }
    get score() { return Math.floor(this.time * 10) + this.bonus; }
    random() { let n = this.seed;n ^= n << 13;n ^= n >>> 17;n ^= n << 5;this.seed = n >>> 0;return this.seed / 4294967296; }
    emit(event) { this.events.push(event);if (this.events.length > 64) this.events.shift(); }
    consumeEvents() { const result = this.events;this.events = [];return result; }
    setDirection(value) { this.direction = clamp(value, -1, 1);if (value) this.targetX = null; }
    setTarget(x) { this.targetX = clamp(x, 35, this.width - 35);this.direction = 0; }
    setWidth(width) {
      const next = clamp(width, 500, W), ratio = next / this.width;
      this.player.x = clamp(this.player.x * ratio, 35, next - 35);
      this.antibodies.forEach(h => { h.baseX *= ratio;h.x *= ratio; });
      this.ligands.forEach(ligand => { ligand.baseX = clamp(ligand.baseX * ratio, 44, next - 44);ligand.x = clamp(ligand.x * ratio, 28, next - 28); });
      if (this.binding) this.binding.x *= ratio;
      this.width = next;this.release();
    }
    release() { this.direction = 0;this.targetX = null; }
    makeAntibody(format, x, y = -90) {
      const h = {id: ++this.nextId, format, baseX: x, x, y, age: 0, phase: this.random() * Math.PI * 2, angle: 0,
        speed: format.speed * Math.min(1.92, 1 + this.time / 105), drift: format.drift * (this.random() > .5 ? 1 : -1),
        status: 'falling', fade: 1, nearestGap: Infinity};
      h.angle = format.id === 'igm' ? this.random() * Math.PI * 2 : 0;
      h.startAngle = h.angle;
      return h;
    }
    makeLigand(x, y = -28) {
      return {id: ++this.nextId, x, baseX: x, y, age: 0, phase: this.random() * Math.PI * 2,
        speed: LIGAND.speed * Math.min(1.5, 1 + this.time / 180), status: 'falling', fade: 1};
    }
    spawnLigand() {
      if (this.ligands.filter(ligand => ligand.status === 'falling').length >= 5) return false;
      const x = 44 + this.random() * (this.width - 88);
      this.ligands.push(this.makeLigand(x));return true;
    }
    safeArrival(candidate) {
      const arrival = Math.max(.1, (494 - candidate.y) / candidate.speed);
      const intervals = [];
      for (const h of this.antibodies.concat(candidate)) {
        if (h.status !== 'falling') continue;
        const otherArrival = (494 - h.y) / h.speed;
        if (Math.abs(otherArrival - arrival) > .7) continue;
        const x = clamp(h.baseX + h.drift * arrival, h.format.radius, this.width - h.format.radius);
        const radius = h.format.radius + h.format.wave + 30;
        intervals.push([Math.max(28, x - radius), Math.min(this.width - 28, x + radius)]);
      }
      intervals.sort((a, b) => a[0] - b[0]);
      const reachable = [Math.max(28, this.player.x - SPEED * arrival * .85), Math.min(this.width - 28, this.player.x + SPEED * arrival * .85)];
      let edge = 28;
      for (const interval of intervals) {
        if (Math.min(interval[0], reachable[1]) - Math.max(edge, reachable[0]) >= 74) return true;
        edge = Math.max(edge, interval[1]);
      }
      return Math.min(this.width - 28, reachable[1]) - Math.max(edge, reachable[0]) >= 74;
    }
    spawn() {
      if (this.antibodies.filter(h => h.status === 'falling').length >= 16) return false;
      let format;
      if (this.spawned < FORMATS.length) format = FORMATS[this.spawned];
      else { const r = this.random();format = r < .27 ? FORMATS[1] : r < .48 ? FORMATS[0] : r < .68 ? FORMATS[2] : r < .84 ? FORMATS[3] : FORMATS[4]; }
      const margin = format.radius + format.wave + 16;
      for (let attempt = 0; attempt < 10; attempt++) {
        const x = this.spawned === 0 ? this.player.x : this.random() < .38 ? clamp(this.player.x + (this.random() - .5) * 80, margin, this.width - margin) : margin + this.random() * (this.width - margin * 2);
        const antibody = this.makeAntibody(format, x);
        if (!this.safeArrival(antibody)) continue;
        this.antibodies.push(antibody);this.spawned++;
        this.emit({kind: 'spawn', format: format.id, x, name: format.name});return true;
      }
      return false;
    }
    bind(antibody, contact) {
      this.phase = 'bound';this.player.vx = 0;this.release();
      this.binding = {antibody, x: contact.x, y: contact.y, format: antibody.format.name};
      this.emit({kind: 'bound', format: antibody.format.name, x: contact.x, y: contact.y, score: this.score, time: this.time});
    }
    step(dt) {
      if (this.phase !== 'playing' || this.paused) return;
      this.time += dt;
      const level = Math.floor(this.time / 14) + 1;
      if (level !== this.level) { this.level = level;this.emit({kind: 'level', level}); }
      const desired = this.direction ? this.direction * SPEED : this.targetX !== null ? clamp((this.targetX - this.player.x) * 12, -SPEED, SPEED) : 0;
      this.player.vx += clamp(desired - this.player.vx, -ACCELERATION * dt, ACCELERATION * dt);
      this.player.x += this.player.vx * dt;
      if (this.player.x < 35 || this.player.x > this.width - 35) { this.player.x = clamp(this.player.x, 35, this.width - 35);this.player.vx = 0; }
      if (this.time >= this.nextSpawn) { this.spawn();this.nextSpawn = this.time + Math.max(.42, 1.16 - this.time * .006); }
      if (this.time >= this.nextLigand) { this.spawnLigand();this.nextLigand = this.time + 1.55 + this.random() * .65; }
      const protein = playerPieces(this.player.x);
      for (const antibody of this.antibodies) {
        antibody.age += dt;
        if (antibody.status === 'cleared') { antibody.fade -= dt * 2.8;antibody.y -= dt * 22;continue; }
        antibody.baseX += antibody.drift * dt;
        const margin = antibody.format.radius + antibody.format.wave + 12;
        if (antibody.baseX < margin || antibody.baseX > this.width - margin) {
          antibody.baseX = clamp(antibody.baseX, margin, this.width - margin);antibody.drift *= -1;
        }
        antibody.x = antibody.baseX + Math.sin(antibody.age * antibody.format.rate + antibody.phase) * antibody.format.wave;
        antibody.y += antibody.speed * dt;
        antibody.angle = antibody.format.id === 'igm' ? antibody.startAngle + antibody.age * antibody.format.spin : Math.sin(antibody.age * 1.2 + antibody.phase) * antibody.format.spin;
        const nearY = antibody.y + antibody.format.radius >= 463;
        if (!nearY) continue;
        const segments = transformPieces(antibody);
        if (Math.abs(antibody.x - this.player.x) < antibody.format.radius + 49) {
          for (const a of segments) for (const b of protein) {
            const contact = segmentDistance(a, b), gap = contact.distance - a.r - b.r;
            antibody.nearestGap = Math.min(antibody.nearestGap, gap);
            if (gap < -1.25) { this.bind(antibody, contact);return; }
          }
        }
        const bottom = Math.max(...segments.map(p => Math.max(p.ay, p.by) + p.r));
        if (bottom >= MEMBRANE_TOP - 4) {
          antibody.status = 'cleared';this.dodged++;this.bonus += antibody.format.points;
          const nearMiss = antibody.nearestGap >= -1.25 && antibody.nearestGap < 14;
          if (nearMiss) { this.nearMisses++;this.bonus += 25; }
          this.emit({kind: 'dodge', x: antibody.x, y: MEMBRANE_TOP - 25, points: antibody.format.points + (nearMiss ? 25 : 0), nearMiss, color: antibody.format.color});
        }
      }
      this.antibodies = this.antibodies.filter(h => h.fade > 0);
      for (const ligand of this.ligands) {
        ligand.age += dt;
        if (ligand.status === 'missed') { ligand.fade -= dt * 3.5;ligand.y -= dt * 12;continue; }
        ligand.x = ligand.baseX + Math.sin(ligand.age * .85 + ligand.phase) * 13;
        ligand.y += ligand.speed * dt;
        const caught = protein.some(p => closest(ligand.x, ligand.y, p.ax, p.ay, p.bx, p.by).distance <= p.r + LIGAND.radius);
        if (caught) {
          ligand.status = 'captured';this.captured++;this.bonus += LIGAND.points;this.captureUntil = this.time + .42;
          this.emit({kind: 'capture', x: ligand.x, y: ligand.y, points: LIGAND.points, captured: this.captured});
        } else if (ligand.y + LIGAND.radius >= MEMBRANE_TOP - 4) ligand.status = 'missed';
      }
      this.ligands = this.ligands.filter(ligand => ligand.status !== 'captured' && ligand.fade > 0);
    }
    update(delta) {
      if (this.phase !== 'playing' || this.paused) return;
      this.accumulator += clamp(delta, 0, .1);
      while (this.accumulator >= STEP && this.phase === 'playing') { this.step(STEP);this.accumulator -= STEP; }
    }
  }
  globalThis.EpitopeEscape = Object.freeze({World, FORMATS, LIGAND, W, H, MEMBRANE_TOP, MEMBRANE_BOTTOM, STEP, SPEED, transformPieces, playerPieces, segmentDistance, closest});
})();
