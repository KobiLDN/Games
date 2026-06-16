// Always a Bigger Fish — possession collecting game

const TAU = Math.PI * 2;

const CFG = {
  worldW: 5200,
  worldH: 4000,
  pelletCount: 180,
  npcCount: 55,
  startSize: 14,
  possessRatio: 1.18,   // npc must be this × bigger to eat (possess) player
  pelletRadius: 4,
  growOnPellet: 0.12,   // player grows a tiny bit per pellet
};

let canvas, ctx, W, H, DPR;
let state = 'splash';   // splash | play | possessing
let playerFish;
let npcs = [], pellets = [], particles = [], bubbles = [];
let cam = { x: 0, y: 0 };
let score = { pellets: 0, chain: 0 };
let cursor = { x: 0, y: 0 };
let lastTs = 0;

// possession transition
let poss = {
  active: false,
  timer: 0,
  duration: 0.7,
  newFish: null,
  flashAlpha: 0,
  chainText: { alpha: 0, y: 0 },
};

// ─── Fish ────────────────────────────────────────────────────────

class Fish {
  constructor(x, y, size, isPlayer) {
    this.x = x;
    this.y = y;
    this.size = size;
    this.isPlayer = !!isPlayer;
    this.vx = 0;
    this.vy = 0;
    this.angle = Math.random() * TAU;
    this.wiggle = Math.random() * TAU;
    this.wiggleRate = 0.8 + Math.random() * 0.7;
    this.baseAngle = this.angle;
    this.sinPhase = Math.random() * TAU;
    this.turnSpeed = 1.2 + Math.random() * 2.2;
    this.swimSpeed = (28 + Math.random() * 22) * Math.pow(45 / Math.max(size, 6), 0.42);
    this.behavior = Math.random() < 0.6 ? 'wander' : 'meander';
  }

  update(dt, px, py) {
    if (this.isPlayer) return;

    const t = performance.now() * 0.001;
    const dx = px - this.x, dy = py - this.y;
    const distToPl = Math.sqrt(dx * dx + dy * dy);
    const ps = playerFish ? playerFish.size : CFG.startSize;
    const bigger = this.size > ps * CFG.possessRatio;
    const smaller = this.size < ps / CFG.possessRatio;

    if (bigger && distToPl < 750) {
      // chase player
      const ta = Math.atan2(dy, dx);
      this.baseAngle += angDiff(ta, this.baseAngle) * Math.min(dt * 2.8, 1);
      this.vx = Math.cos(this.baseAngle) * this.swimSpeed * 1.35;
      this.vy = Math.sin(this.baseAngle) * this.swimSpeed * 1.35;
    } else if (smaller && distToPl < 300) {
      // flee
      const fa = Math.atan2(-dy, -dx);
      this.baseAngle += angDiff(fa, this.baseAngle) * Math.min(dt * 4.5, 1);
      this.vx = Math.cos(this.baseAngle) * this.swimSpeed * 1.9;
      this.vy = Math.sin(this.baseAngle) * this.swimSpeed * 1.9;
    } else {
      const sway = Math.sin(t * this.wiggleRate + this.sinPhase);
      this.baseAngle += sway * dt * this.turnSpeed * (this.behavior === 'wander' ? 0.38 : 0.18);
      this.vx = Math.cos(this.baseAngle) * this.swimSpeed;
      this.vy = Math.sin(this.baseAngle) * this.swimSpeed;
    }

    this.x += this.vx * dt;
    this.y += this.vy * dt;

    const m = this.size * 3;
    if (this.x < -m) this.x = CFG.worldW + m;
    else if (this.x > CFG.worldW + m) this.x = -m;
    if (this.y < -m) this.y = CFG.worldH + m;
    else if (this.y > CFG.worldH + m) this.y = -m;

    const spd = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
    if (spd > 2) {
      this.angle += angDiff(Math.atan2(this.vy, this.vx), this.angle) * Math.min(dt * 9, 1);
    }
    this.wiggle += dt * this.wiggleRate * 5.5;
  }

  draw(ctx) {
    const r = this.size;
    const L = r * 1.85;
    const wag = Math.sin(this.wiggle) * r * 0.32;
    const { body, fin } = fishColors(this, playerFish ? playerFish.size : CFG.startSize);

    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.angle);

    // tail
    ctx.beginPath();
    ctx.moveTo(-L * 0.68, wag * 0.35);
    ctx.lineTo(-L * 1.18, -r * 0.58 + wag);
    ctx.lineTo(-L * 0.90, wag * 0.1);
    ctx.lineTo(-L * 1.18,  r * 0.58 + wag);
    ctx.closePath();
    ctx.fillStyle = body;
    ctx.fill();

    // peduncle
    ctx.beginPath();
    ctx.ellipse(-L * 0.62, wag * 0.2, L * 0.22, r * 0.30, 0, 0, TAU);
    ctx.fillStyle = body;
    ctx.fill();

    // body
    ctx.beginPath();
    ctx.ellipse(r * 0.12, 0, L * 0.78, r * 0.54, 0, 0, TAU);
    ctx.fillStyle = body;
    ctx.fill();

    // dorsal fin
    ctx.beginPath();
    ctx.moveTo(-r * 0.15, -r * 0.5);
    ctx.quadraticCurveTo(r * 0.35, -r * 1.05, r * 0.85, -r * 0.5);
    ctx.quadraticCurveTo(r * 0.3, -r * 0.56, -r * 0.15, -r * 0.5);
    ctx.closePath();
    ctx.fillStyle = fin;
    ctx.globalAlpha = 0.62;
    ctx.fill();
    ctx.globalAlpha = 1;

    // pectoral fin
    ctx.beginPath();
    ctx.moveTo(r * 0.25, r * 0.46);
    ctx.quadraticCurveTo(r * 0.55, r * 0.9, r * 0.9, r * 0.52);
    ctx.quadraticCurveTo(r * 0.52, r * 0.52, r * 0.25, r * 0.46);
    ctx.closePath();
    ctx.fillStyle = fin;
    ctx.globalAlpha = 0.44;
    ctx.fill();
    ctx.globalAlpha = 1;

    // belly sheen
    ctx.beginPath();
    ctx.ellipse(r * 0.25, r * 0.1, L * 0.38, r * 0.2, 0.12, 0, TAU);
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    ctx.fill();

    // eye
    const eX = r * 0.88, eY = -r * 0.08;
    const eR = Math.max(r * 0.145, 1.5);
    ctx.beginPath();
    ctx.arc(eX, eY, eR, 0, TAU);
    ctx.fillStyle = 'rgba(240,232,210,0.94)';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(eX + eR * 0.2, eY, eR * 0.56, 0, TAU);
    ctx.fillStyle = '#070a10';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(eX + eR * 0.04, eY - eR * 0.3, eR * 0.2, 0, TAU);
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.fill();

    ctx.restore();
  }
}

function fishColors(fish, ps) {
  if (fish.isPlayer) return { body: '#d8ccb4', fin: '#e6896b' };
  const ratio = fish.size / ps;
  if (ratio > CFG.possessRatio) return { body: '#7a2218', fin: '#b84a30' };
  if (ratio < 1 / CFG.possessRatio) return { body: '#1a6070', fin: '#30a0b8' };
  return { body: '#3a5e28', fin: '#68a038' };
}

// ─── Pellet ──────────────────────────────────────────────────────

class Pellet {
  constructor() {
    this.x = rnd(80, CFG.worldW - 80);
    this.y = rnd(80, CFG.worldH - 80);
    this.r = 3 + Math.random() * 2;
    this.phase = Math.random() * TAU;
  }

  draw(ctx) {
    const t = performance.now() * 0.0025;
    const glow = 0.5 + 0.5 * Math.sin(t + this.phase);
    // outer glow
    const g = ctx.createRadialGradient(this.x, this.y, 0, this.x, this.y, this.r * 4);
    g.addColorStop(0, `rgba(180,240,120,${0.45 + glow * 0.25})`);
    g.addColorStop(1, 'rgba(180,240,120,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.r * 4, 0, TAU);
    ctx.fill();
    // core
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.r, 0, TAU);
    ctx.fillStyle = '#aadf60';
    ctx.fill();
  }
}

// ─── Particle ────────────────────────────────────────────────────

class Particle {
  constructor(x, y, col, big) {
    this.x = x;
    this.y = y;
    const a = Math.random() * TAU;
    const spd = big ? (60 + Math.random() * 160) : (30 + Math.random() * 80);
    this.vx = Math.cos(a) * spd;
    this.vy = Math.sin(a) * spd - (big ? 30 : 10);
    this.r = big ? (2 + Math.random() * 5) : (1.5 + Math.random() * 3);
    this.life = 1;
    this.decay = (big ? 1.1 : 1.6) + Math.random() * 0.7;
    this.col = col;
  }
  update(dt) {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.vy += 15 * dt;
    this.life -= this.decay * dt;
  }
  draw(ctx) {
    if (this.life <= 0) return;
    ctx.globalAlpha = Math.max(0, this.life) * 0.7;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.r, 0, TAU);
    ctx.fillStyle = this.col;
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

class Bubble {
  constructor(init) {
    this.reset(init);
  }
  reset(init) {
    this.x = rnd(0, CFG.worldW);
    this.y = init ? rnd(0, CFG.worldH) : CFG.worldH + 10;
    this.vy = -(12 + Math.random() * 35);
    this.r = 1 + Math.random() * 2.5;
    this.drift = (Math.random() - 0.5) * 18;
  }
  update(dt) {
    this.x += this.drift * dt;
    this.y += this.vy * dt;
    if (this.y < -20) this.reset(false);
  }
  draw(ctx) {
    ctx.globalAlpha = 0.15;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.r, 0, TAU);
    ctx.strokeStyle = '#50c0d0';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

// ─── Helpers ─────────────────────────────────────────────────────

function angDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= TAU;
  while (d < -Math.PI) d += TAU;
  return d;
}

function rnd(lo, hi) { return lo + Math.random() * (hi - lo); }

function spawnNPC() {
  const ps = playerFish ? playerFish.size : CFG.startSize;
  // log-uniform: many small, fewer large; range scales with player size
  const minS = Math.max(5, ps * 0.12);
  const maxS = ps * 5;
  const s = Math.exp(rnd(Math.log(minS), Math.log(maxS)));

  let x, y;
  if (Math.random() < 0.5) {
    const side = Math.floor(Math.random() * 4);
    if (side === 0) { x = rnd(0, CFG.worldW); y = -s * 3; }
    else if (side === 1) { x = rnd(0, CFG.worldW); y = CFG.worldH + s * 3; }
    else if (side === 2) { x = -s * 3; y = rnd(0, CFG.worldH); }
    else { x = CFG.worldW + s * 3; y = rnd(0, CFG.worldH); }
  } else {
    x = rnd(0, CFG.worldW);
    y = rnd(0, CFG.worldH);
  }
  return new Fish(x, y, s, false);
}

// ─── Init ────────────────────────────────────────────────────────

function init() {
  const cx = CFG.worldW / 2, cy = CFG.worldH / 2;
  playerFish = new Fish(cx, cy, CFG.startSize, true);
  playerFish.angle = 0;
  npcs = [];
  pellets = [];
  particles = [];
  score = { pellets: 0, chain: 0 };
  poss.active = false;

  for (let i = 0; i < CFG.npcCount; i++) npcs.push(spawnNPC());
  for (let i = 0; i < CFG.pelletCount; i++) pellets.push(new Pellet());

  cam.x = cx - W / 2;
  cam.y = cy - H / 2;
  cursor.x = W / 2 + 80;
  cursor.y = H / 2;
}

// ─── Update ──────────────────────────────────────────────────────

function update(dt) {
  if (state !== 'play') return;

  // possession transition tick
  if (poss.active) {
    poss.timer += dt;
    poss.flashAlpha = Math.max(0, 1 - poss.timer / 0.3);
    poss.chainText.alpha = Math.min(1, poss.timer * 3) * Math.max(0, 1 - (poss.timer - 0.4) * 2.5);
    poss.chainText.y = poss.newFish.y - poss.newFish.size * 2 - poss.timer * 40;

    // smooth cam toward new fish during transition
    cam.x += (poss.newFish.x - W / 2 - cam.x) * Math.min(dt * 4, 1);
    cam.y += (poss.newFish.y - H / 2 - cam.y) * Math.min(dt * 4, 1);

    if (poss.timer >= poss.duration) {
      playerFish = poss.newFish;
      playerFish.isPlayer = true;
      poss.active = false;
    } else {
      // still update npcs during transition, but not player control
      for (const npc of npcs) npc.update(dt, poss.newFish.x, poss.newFish.y);
      particles = particles.filter(p => p.life > 0);
      for (const p of particles) p.update(dt);
      for (const b of bubbles) b.update(dt);
      updateHUD();
      return;
    }
  }

  // player movement toward cursor
  const wx = cursor.x + cam.x;
  const wy = cursor.y + cam.y;
  const dx = wx - playerFish.x, dy = wy - playerFish.y;
  const d = Math.sqrt(dx * dx + dy * dy);
  const speed = Math.max(50, 185 - playerFish.size * 1.2);

  if (d > 5) {
    playerFish.angle += angDiff(Math.atan2(dy, dx), playerFish.angle) * Math.min(dt * 5.5, 1);
    playerFish.x += Math.cos(playerFish.angle) * speed * dt;
    playerFish.y += Math.sin(playerFish.angle) * speed * dt;
  }
  playerFish.x = Math.max(playerFish.size, Math.min(CFG.worldW - playerFish.size, playerFish.x));
  playerFish.y = Math.max(playerFish.size, Math.min(CFG.worldH - playerFish.size, playerFish.y));
  playerFish.wiggle += dt * 5.5;

  // smooth camera
  cam.x += (playerFish.x - W / 2 - cam.x) * Math.min(dt * 7, 1);
  cam.y += (playerFish.y - H / 2 - cam.y) * Math.min(dt * 7, 1);

  // update npcs
  for (const npc of npcs) npc.update(dt, playerFish.x, playerFish.y);

  // bubbles & particles
  for (const b of bubbles) b.update(dt);
  particles = particles.filter(p => p.life > 0);
  for (const p of particles) p.update(dt);

  // player eats pellets
  for (let i = pellets.length - 1; i >= 0; i--) {
    const pel = pellets[i];
    const px = pel.x - playerFish.x, py = pel.y - playerFish.y;
    if (Math.sqrt(px * px + py * py) < playerFish.size + CFG.pelletRadius) {
      score.pellets++;
      playerFish.size += CFG.growOnPellet;
      for (let j = 0; j < 4; j++) particles.push(new Particle(pel.x, pel.y, '#aadf60', false));
      pellets.splice(i, 1);
    }
  }

  // npcs eat pellets (competition)
  for (let i = pellets.length - 1; i >= 0; i--) {
    const pel = pellets[i];
    for (const npc of npcs) {
      const px = pel.x - npc.x, py = pel.y - npc.y;
      if (Math.sqrt(px * px + py * py) < npc.size + CFG.pelletRadius) {
        npc.size += 0.05;
        pellets.splice(i, 1);
        break;
      }
    }
  }

  // replenish pellets
  while (pellets.length < CFG.pelletCount) pellets.push(new Pellet());

  // collision: bigger npc eats player → possession
  if (!poss.active) {
    for (let i = npcs.length - 1; i >= 0; i--) {
      const npc = npcs[i];
      if (npc.size < playerFish.size * CFG.possessRatio) continue;
      const ex = npc.x - playerFish.x, ey = npc.y - playerFish.y;
      const contact = (npc.size + playerFish.size) * 0.72;
      if (Math.sqrt(ex * ex + ey * ey) < contact) {
        // possession!
        score.chain++;
        poss.active = true;
        poss.timer = 0;
        poss.flashAlpha = 1;
        poss.newFish = npc;
        poss.chainText = { alpha: 1, y: npc.y - npc.size * 2 };
        for (let j = 0; j < 24; j++)
          particles.push(new Particle(playerFish.x, playerFish.y, '#e6896b', true));
        npcs.splice(i, 1);
        break;
      }
    }
  }

  // replenish npcs
  while (npcs.length < CFG.npcCount) npcs.push(spawnNPC());

  updateHUD();
}

// ─── Render ──────────────────────────────────────────────────────

function render() {
  ctx.clearRect(0, 0, W, H);

  // water background
  const bg = ctx.createRadialGradient(W * 0.5, H * 0.35, 0, W * 0.5, H * 0.55, Math.max(W, H) * 0.92);
  bg.addColorStop(0, '#0c1e38');
  bg.addColorStop(1, '#030810');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.translate(-Math.round(cam.x), -Math.round(cam.y));

  // subtle depth grid
  ctx.save();
  ctx.globalAlpha = 0.025;
  ctx.strokeStyle = '#3a8898';
  ctx.lineWidth = 1;
  const sp = 260;
  for (let x = 0; x < CFG.worldW; x += sp) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, CFG.worldH); ctx.stroke();
  }
  for (let y = 0; y < CFG.worldH; y += sp) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(CFG.worldW, y); ctx.stroke();
  }
  ctx.restore();

  // world border
  ctx.strokeStyle = 'rgba(80,192,210,0.06)';
  ctx.lineWidth = 3;
  ctx.strokeRect(0, 0, CFG.worldW, CFG.worldH);

  // bubbles
  for (const b of bubbles) b.draw(ctx);

  // pellets
  for (const p of pellets) {
    // cull
    if (p.x < cam.x - 60 || p.x > cam.x + W + 60) continue;
    if (p.y < cam.y - 60 || p.y > cam.y + H + 60) continue;
    p.draw(ctx);
  }

  // particles
  for (const p of particles) p.draw(ctx);

  // NPCs
  for (const npc of npcs) {
    const sx = npc.x - cam.x, sy = npc.y - cam.y;
    if (sx < -npc.size * 6 || sx > W + npc.size * 6) continue;
    if (sy < -npc.size * 6 || sy > H + npc.size * 6) continue;
    npc.draw(ctx);
  }

  // new fish highlight during possession
  if (poss.active && poss.newFish) {
    const nf = poss.newFish;
    const glow = ctx.createRadialGradient(nf.x, nf.y, 0, nf.x, nf.y, nf.size * 4);
    glow.addColorStop(0, `rgba(230,137,107,${poss.flashAlpha * 0.5})`);
    glow.addColorStop(1, 'rgba(230,137,107,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(nf.x, nf.y, nf.size * 4, 0, TAU);
    ctx.fill();
    poss.newFish.draw(ctx);
    // chain text in world space
    if (poss.chainText.alpha > 0) {
      ctx.globalAlpha = poss.chainText.alpha;
      ctx.fillStyle = '#e6896b';
      ctx.font = `${Math.max(14, nf.size * 0.8)}px 'JetBrains Mono', monospace`;
      ctx.textAlign = 'center';
      ctx.fillText(`fish #${score.chain}`, nf.x, poss.chainText.y);
      ctx.textAlign = 'left';
      ctx.globalAlpha = 1;
    }
  }

  // player fish
  if (playerFish && !poss.active) playerFish.draw(ctx);

  // player cursor dot (world-space guide)
  if (!poss.active) {
    const wx = cursor.x + cam.x, wy = cursor.y + cam.y;
    ctx.globalAlpha = 0.18;
    ctx.beginPath();
    ctx.arc(wx, wy, 4, 0, TAU);
    ctx.fillStyle = '#efe6d4';
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  ctx.restore();

  // possession flash overlay (screen-space)
  if (poss.active && poss.flashAlpha > 0) {
    ctx.fillStyle = `rgba(239,230,212,${poss.flashAlpha * 0.22})`;
    ctx.fillRect(0, 0, W, H);
  }
}

// ─── HUD ─────────────────────────────────────────────────────────

function updateHUD() {
  const pEl = document.getElementById('hud-pellets');
  const cEl = document.getElementById('hud-chain');
  const sEl = document.getElementById('hud-size');
  if (pEl) pEl.textContent = score.pellets;
  if (cEl) cEl.textContent = score.chain;
  if (sEl && playerFish) sEl.textContent = Math.floor(playerFish.size);
}

// ─── Loop ────────────────────────────────────────────────────────

function loop(ts) {
  const dt = Math.min((ts - lastTs) / 1000, 0.05);
  lastTs = ts;
  update(dt);
  render();
  requestAnimationFrame(loop);
}

// ─── Input ───────────────────────────────────────────────────────

function onMove(cx, cy) {
  const rect = canvas.getBoundingClientRect();
  cursor.x = (cx - rect.left) * (W / rect.width);
  cursor.y = (cy - rect.top) * (H / rect.height);
}

function setupInput() {
  canvas.addEventListener('mousemove', e => onMove(e.clientX, e.clientY));
  canvas.addEventListener('touchmove', e => {
    e.preventDefault();
    onMove(e.touches[0].clientX, e.touches[0].clientY);
  }, { passive: false });
  canvas.addEventListener('touchstart', e => {
    e.preventDefault();
    onMove(e.touches[0].clientX, e.touches[0].clientY);
  }, { passive: false });
}

// ─── Resize ──────────────────────────────────────────────────────

function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = Math.round(W * DPR);
  canvas.height = Math.round(H * DPR);
  canvas.style.width = W + 'px';
  canvas.style.height = H + 'px';
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
}

// ─── Boot ────────────────────────────────────────────────────────

window.addEventListener('DOMContentLoaded', () => {
  canvas = document.getElementById('world');
  ctx = canvas.getContext('2d');

  resize();
  window.addEventListener('resize', resize);
  setupInput();

  for (let i = 0; i < 90; i++) bubbles.push(new Bubble(true));

  cursor.x = W / 2;
  cursor.y = H / 2;

  const splash = document.getElementById('splash');
  const chrome = document.getElementById('chrome');

  function startGame() {
    splash.classList.add('gone');
    chrome.classList.add('live');
    state = 'play';
    init();
    cursor.x = W / 2 + 80;
    cursor.y = H / 2;
  }

  splash.addEventListener('click', startGame);
  splash.addEventListener('touchend', e => { e.preventDefault(); startGame(); });

  const restartBtn = document.getElementById('restart-btn');
  if (restartBtn) {
    function doRestart(e) {
      if (e) e.preventDefault();
      state = 'play';
      init();
    }
    restartBtn.addEventListener('click', doRestart);
    restartBtn.addEventListener('touchend', doRestart);
  }

  lastTs = performance.now();
  requestAnimationFrame(loop);
});
