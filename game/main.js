// main.js — CRUMBLEWORKS: a wreck-yard physics sandbox.
// Loop + state machine + rendering. The world is a verlet simulation (physics.js);
// the player builds with the toolbar (tools.js) and wrecks structures with a
// slingshot in three demolition jobs (levels.js), or plays free in the sandbox.

import { World } from './physics.js';
import { makeBlock, makePlank, makeRope, makeBall, makeWheel, makeBomb } from './parts.js';
import { JOBS, SANDBOX, downPct, starsFor } from './levels.js';
import { SoundBank } from './audio.js';
import { Input } from './input.js';
import { Toolbelt, TOOL_DEFS } from './tools.js';
import { HUD } from './hud.js';

const W = 1280, H = 720, GROUND = 640;
const SLING = { x: 130, y: GROUND - 120 };

export class Game {
  constructor(canvas, doc) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.world = new World(W, H, GROUND);
    this.sounds = new SoundBank();
    this.input = new Input(canvas);
    this.hud = new HUD(doc);
    this.tools = new Toolbelt(this);
    this.parts = [];
    this.particles = [];
    this.mode = 'title'; // title | job | sandbox
    this.jobIndex = 0;
    this.targets = [];
    this.ballsLeft = 0;
    this.ballsTotal = 0;
    this.score = 0;
    this.stars = 0;
    this.paused = false;
    this.gravityOn = true;
    this.blockMaterial = 'wood';
    this.flying = null; // launched ball being watched until it settles
    this.settleFrames = 0;
    this.shake = 0;
    this.time = 0;
    this._lastThud = 0;
    this._lastSnap = 0;
    this._completed = false;

    this.world.onBreak = (c, x, y) => this._onBreak(c, x, y);
    this.world.onImpact = (x, y, s) => this._onImpact(x, y, s);

    this._wireDom(doc);
    this._wireKeys();
  }

  // ---- public API used by tools.js ----
  addPart(part) { this.parts.push(part); return part; }
  removePart(part) {
    part.remove(this.world);
    this.parts = this.parts.filter((p) => p !== part);
    this.targets = this.targets.filter((p) => p !== part);
  }
  detonate(bomb) {
    const c = bomb.center();
    this.world.explode(c.x, c.y, 170, 26);
    this._burst(c.x, c.y, 26, '#ff9a3c', '#ff5a3c');
    this._burst(c.x, c.y, 14, '#ffd23f', '#ff9a3c');
    this.sounds.boom();
    this.shake = Math.max(this.shake, 14);
    this.removePart(bomb);
  }
  launchBall(x, y, vx, vy) {
    const ball = makeBall(this.world, x, y, 24, 'wrecker');
    const p = ball.points[0];
    p.px = p.x - vx * 0.016; p.py = p.y - vy * 0.016;
    this.addPart(ball);
    this.flying = ball;
    this.settleFrames = 0;
    this.ballsLeft--;
    this.sounds.launch();
    this._refreshStats();
  }

  // ---- jobs ----
  loadJob(i) {
    this.jobIndex = i;
    const job = JOBS[i];
    this._clearWorld();
    this.targets = job.build(this.world);
    this.ballsTotal = job.balls;
    this.ballsLeft = job.balls;
    this._completed = false;
    this.mode = 'job';
    this.hud.hideTitle();
    this.hud.hideComplete();
    this.hud.setJob(`${job.name} — Job ${i + 1}/${JOBS.length}`, job.brief);
    this.hud.setMode('job');
    this.hud.setStars(0);
    this._refreshStats();
  }

  loadSandbox() {
    this._clearWorld();
    this.targets = [];
    this.ballsTotal = null;
    this.ballsLeft = 0;
    this._completed = false;
    this.mode = 'sandbox';
    this.hud.hideTitle();
    this.hud.hideComplete();
    this.hud.setJob('Free Sandbox', SANDBOX.brief);
    this.hud.setMode('sandbox');
    this.hud.setStats({ ballsLeft: 0, ballsTotal: null, pct: 0, score: this.score, targetPct: 0 });
    // A small starter pile so the yard is not empty.
    this.addPart(makeBlock(this.world, 700, GROUND - 23, 62, 44, 'wood'));
    this.addPart(makeBlock(this.world, 762, GROUND - 23, 62, 44, 'wood'));
    this.addPart(makePlank(this.world, 731, GROUND - 68, 150, 0));
    this.addPart(makeBall(this.world, 950, GROUND - 40, 18, 'rubber'));
  }

  showTitle() {
    this.mode = 'title';
    this.hud.showTitle();
    this.hud.setMode('title');
  }

  _clearWorld() {
    for (const p of this.parts) p.remove(this.world);
    this.parts = [];
    this.targets = [];
    this.particles = [];
    this.flying = null;
    this.world.points = [];
    this.world.constraints = [];
  }

  _refreshStats() {
    const job = JOBS[this.jobIndex];
    const pct = downPct(this.world, this.targets);
    this.hud.setStats({
      ballsLeft: this.ballsLeft,
      ballsTotal: this.ballsTotal,
      pct,
      score: this.score,
      targetPct: job ? job.targetPct : 0,
    });
    return pct;
  }

  // ---- physics callbacks ----
  _onBreak(c, x, y) {
    this._burst(x, y, 10, '#c08a45', '#8a6b3d');
    if (this.time - this._lastSnap > 0.09) {
      this._lastSnap = this.time;
      this.sounds.snap();
    }
    this.shake = Math.max(this.shake, 3);
  }
  _onImpact(x, y, strength) {
    this._burst(x, y, Math.min(10, 3 + strength * 0.4), '#b8a88f', '#8f8271');
    if (this.time - this._lastThud > 0.12) {
      this._lastThud = this.time;
      this.sounds.thud(strength);
    }
  }
  _burst(x, y, n, c1, c2) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 40 + Math.random() * 160;
      this.particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60,
        life: 0.5 + Math.random() * 0.5, max: 1,
        color: Math.random() < 0.5 ? c1 : c2, size: 2 + Math.random() * 3.5,
      });
    }
    if (this.particles.length > 400) this.particles.splice(0, this.particles.length - 400);
  }

  // ---- update ----
  update(dt) {
    this.time += dt;
    // Bomb fuses tick down, then blow.
    for (const part of [...this.parts]) {
      if (part.kind !== 'bomb') continue;
      part.fuse -= dt;
      if (part.fuse <= 0) this.detonate(part);
    }
    // Step the world in fixed 1/60 slices.
    if (!this.paused) {
      const steps = Math.min(4, Math.ceil(dt / (1 / 60)));
      for (let i = 0; i < steps; i++) this.world.step(1 / 60);
    }
    // Watch the flying ball: once it has nearly stopped, it settles and we judge.
    if (this.flying) {
      const p = this.flying.points[0];
      const speed = Math.hypot(p.x - p.px, p.y - p.py);
      if (speed < 0.9) this.settleFrames++;
      else this.settleFrames = 0;
      if (this.settleFrames > 80) {
        this.flying = null;
        this._judge();
      }
    }
    // Particles.
    for (const pt of this.particles) {
      pt.life -= dt;
      pt.x += pt.vx * dt; pt.y += pt.vy * dt;
      pt.vy += 500 * dt; pt.vx *= 0.98;
      if (pt.y > GROUND - 2) { pt.y = GROUND - 2; pt.vy *= -0.3; }
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    this.shake *= 0.88;
    if (this.shake < 0.2) this.shake = 0;
    // Live stats while playing a job.
    if (this.mode === 'job' && !this._completed) this._refreshStats();
  }

  _judge() {
    if (this.mode !== 'job' || this._completed) return;
    const job = JOBS[this.jobIndex];
    const pct = downPct(this.world, this.targets);
    if (pct >= job.targetPct) {
      this._completed = true;
      const stars = starsFor(pct, this.ballsLeft, this.ballsTotal);
      const gained = pct * 10 + this.ballsLeft * 50 + stars * 100;
      this.score += gained;
      this.stars = stars;
      this.hud.setStars(stars);
      this.sounds.win();
      this.hud.showComplete({
        title: `${job.name} — demolished!`,
        stars, pct, score: this.score,
        nextLabel: this.jobIndex + 1 < JOBS.length ? 'Next job' : 'Play sandbox',
      });
    } else if (this.ballsLeft <= 0) {
      this._completed = true;
      this.hud.showComplete({
        title: `${job.name} — out of balls`,
        stars: 0, pct, score: this.score,
        nextLabel: 'Retry job',
      });
    }
  }

  // ---- render ----
  render() {
    const ctx = this.ctx;
    ctx.save();
    if (this.shake > 0) {
      ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
    }
    this._drawBackground(ctx);
    // Slingshot pad in job mode.
    if (this.mode === 'job') this._drawSling(ctx);
    // The job's structure (tower / bridge / crane) lives in this.targets,
    // the player's own parts in this.parts — both must be drawn. (Targets
    // were silently never rendered, so the yard looked empty even while
    // the physics tower stood and collapsed correctly.)
    for (const part of this.targets) part.draw(ctx);
    for (const part of this.parts) {
      if (part.kind === 'bomb') part.draw(ctx, this.time);
      else part.draw(ctx);
    }
    // Dust / debris.
    for (const pt of this.particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.max);
      ctx.fillStyle = pt.color;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    this.tools.draw(ctx, this.input.mouse);
    // Drag hint while placing, on a dark pill so it reads against the sky.
    if (this.mode === 'job' && this.ballsLeft > 0 && !this.flying) {
      ctx.save();
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      const text = 'Drag back from the slingshot to launch!';
      const w = ctx.measureText(text).width + 24;
      ctx.fillStyle = 'rgba(28,26,23,0.75)';
      ctx.beginPath(); ctx.roundRect(SLING.x + 120 - w / 2, SLING.y - 62, w, 26, 8); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillText(text, SLING.x + 120, SLING.y - 44);
      ctx.restore();
    }
    ctx.restore();
  }

  _drawBackground(ctx) {
    // Sky.
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#7ec3ee');
    sky.addColorStop(0.55, '#bfe3f7');
    sky.addColorStop(0.8, '#ffe8b3');
    sky.addColorStop(1, '#ffd28f');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    // Sun.
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath(); ctx.arc(1120, 90, 46, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,243,196,0.35)';
    ctx.beginPath(); ctx.arc(1120, 90, 70, 0, Math.PI * 2); ctx.fill();
    // Clouds.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (const [cx, cy, s] of [[220, 110, 1], [520, 70, 0.7], [820, 150, 0.9]]) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, 62 * s, 20 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 34 * s, cy + 6 * s, 44 * s, 16 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Distant tower crane silhouette: mast with cross-bracing, jib, counter-jib, hook.
    ctx.strokeStyle = 'rgba(90,80,70,0.5)';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(180, GROUND); ctx.lineTo(180, 210); ctx.stroke();
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(180, 250); ctx.lineTo(196, 290); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(196, 250); ctx.lineTo(180, 290); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(180, 330); ctx.lineTo(196, 370); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(196, 330); ctx.lineTo(180, 370); ctx.stroke();
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(180, 210); ctx.lineTo(440, 210); ctx.stroke(); // jib
    ctx.beginPath(); ctx.moveTo(180, 210); ctx.lineTo(120, 210); ctx.stroke(); // counter-jib
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(180, 180); ctx.lineTo(430, 210); ctx.stroke(); // tie bar
    ctx.beginPath(); ctx.moveTo(430, 210); ctx.lineTo(430, 262); ctx.stroke(); // hook line
    ctx.fillStyle = 'rgba(90,80,70,0.5)';
    ctx.fillRect(424, 262, 12, 12); // hook block
    ctx.fillRect(172, 176, 16, 34); // cab
    // Hills.
    ctx.fillStyle = '#8fbf6f';
    ctx.beginPath(); ctx.moveTo(0, GROUND); ctx.quadraticCurveTo(320, 560, 640, GROUND); ctx.lineTo(640, GROUND); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7fb25e';
    ctx.beginPath(); ctx.moveTo(640, GROUND); ctx.quadraticCurveTo(980, 570, 1280, GROUND); ctx.closePath(); ctx.fill();
    // Ground.
    ctx.fillStyle = '#a97e4f';
    ctx.fillRect(0, GROUND, W, H - GROUND);
    ctx.fillStyle = '#8a653c';
    ctx.fillRect(0, GROUND, W, 6);
    ctx.fillStyle = '#c9a06b';
    for (let x = 20; x < W; x += 90) {
      ctx.beginPath(); ctx.ellipse(x, GROUND + 34, 16, 4, 0, 0, Math.PI * 2); ctx.fill();
    }
    // Danger stripes along the ground edge.
    ctx.save();
    ctx.beginPath(); ctx.rect(0, GROUND, W, 6); ctx.clip();
    ctx.fillStyle = '#e8c33c';
    for (let x = -20; x < W; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, GROUND + 6); ctx.lineTo(x + 20, GROUND); ctx.lineTo(x + 40, GROUND); ctx.lineTo(x + 20, GROUND + 6);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  _drawSling(ctx) {
    ctx.save();
    // Wooden A-frame.
    ctx.strokeStyle = '#6b4423'; ctx.lineWidth = 8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(SLING.x - 26, GROUND); ctx.lineTo(SLING.x, SLING.y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(SLING.x + 26, GROUND); ctx.lineTo(SLING.x, SLING.y); ctx.stroke();
    ctx.fillStyle = '#8a5a2e';
    ctx.beginPath(); ctx.arc(SLING.x, SLING.y, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SLINGSHOT', SLING.x, GROUND + 22);
    ctx.restore();
  }

  // ---- DOM wiring ----
  _wireDom(doc) {
    const toolbar = doc.getElementById('toolbar');
    for (const def of TOOL_DEFS) {
      const b = doc.createElement('button');
      b.dataset.tool = def.id;
      b.textContent = def.label;
      b.title = `${def.hint} (key ${def.key})`;
      b.addEventListener('click', () => {
        this.tools.setTool(def.id);
        this.hud.setTool(def.id);
        this.hud.setHint(def.hint);
        this.sounds.click();
      });
      toolbar.appendChild(b);
    }
    // Block material picker.
    const mat = doc.createElement('select');
    mat.id = 'block-mat';
    for (const [v, label] of [['wood', 'Wood'], ['stone', 'Stone'], ['metal', 'Metal']]) {
      const o = doc.createElement('option');
      o.value = v; o.textContent = label;
      mat.appendChild(o);
    }
    mat.addEventListener('change', () => { this.blockMaterial = mat.value; });
    toolbar.appendChild(mat);
    this.hud.setTool('block');

    const on = (id, fn) => doc.getElementById(id).addEventListener('click', fn);
    on('btn-start', () => { this.sounds.ensure(); this.loadJob(0); });
    on('btn-sandbox', () => {
      if (this.mode === 'sandbox') this.loadJob(0);
      else this.loadSandbox();
    });
    on('btn-sandbox-top', () => {
      if (this.mode === 'sandbox') this.loadJob(0);
      else this.loadSandbox();
    });
    on('btn-next', () => {
      this.hud.hideComplete();
      if (this.jobIndex + 1 < JOBS.length) this.loadJob(this.jobIndex + 1);
      else this.loadSandbox();
    });
    on('btn-retry', () => { this.hud.hideComplete(); this.loadJob(this.jobIndex); });
    on('btn-title', () => { this.hud.hideComplete(); this._clearWorld(); this.showTitle(); });
    on('btn-sound', () => { this.sounds.muted = !this.sounds.muted; this.hud.setSound(this.sounds.muted); });
    on('btn-gravity', () => {
      this.gravityOn = !this.gravityOn;
      this.world.gravity = this.gravityOn ? 900 : 0;
      this.hud.setGravity(this.gravityOn);
    });
    on('btn-clear', () => {
      if (this.mode === 'sandbox') { this._clearWorld(); this.hud.toast('Yard cleared'); }
    });
    on('btn-restart', () => {
      if (this.mode === 'job') this.loadJob(this.jobIndex);
      else if (this.mode === 'sandbox') this.loadSandbox();
    });
    this.input.onPointerDown((x, y) => { if (this.mode !== 'title') this.tools.pointerDown(x, y); });
    this.input.onPointerUp((x, y) => { if (this.mode !== 'title') this.tools.pointerUp(x, y); });
    this.input.onPointerDown(() => this.sounds.ensure());
  }

  _wireKeys() {
    this.input.onKey((key) => {
      const def = TOOL_DEFS.find((d) => d.key === key);
      if (def && this.mode !== 'title') {
        this.tools.setTool(def.id);
        this.hud.setTool(def.id);
        this.hud.setHint(def.hint);
      }
      if (key === 'r') { if (this.mode === 'job') this.loadJob(this.jobIndex); else if (this.mode === 'sandbox') this.loadSandbox(); }
      if (key === 'm') { this.sounds.muted = !this.sounds.muted; this.hud.setSound(this.sounds.muted); }
      if (key === 'g') {
        this.gravityOn = !this.gravityOn;
        this.world.gravity = this.gravityOn ? 900 : 0;
        this.hud.setGravity(this.gravityOn);
      }
      if (key === 'p') { this.paused = !this.paused; this.hud.toast(this.paused ? 'Paused' : 'Resumed'); }
      if (key === 'enter' && this.mode === 'title') this.loadJob(0);
      if (key === 'escape') { this._clearWorld(); this.showTitle(); }
    });
  }

  // ---- shot modes for screenshots: deterministic staged scenes ----
  applyShot(n) {
    if (n === 1) {
      // Cover: title screen over a built tower, toolbar visible.
      this.loadJob(0);
      this.mode = 'title';
      this.hud.showTitle();
      this.hud.setMode('title');
      this.paused = true;
    } else if (n === 2) {
      // Wrecking ball mid-flight toward the tower.
      this.loadJob(0);
      this.paused = false;
      this.launchBall(SLING.x, SLING.y, 560, -520);
      for (let i = 0; i < 55; i++) this.world.step(1 / 60);
      this.paused = true;
      this.flying = null;
    } else if (n === 3) {
      // Mid-collapse: ball smashed in, tower folding, debris in the air.
      this.loadJob(1);
      this.paused = false;
      this.launchBall(SLING.x, SLING.y, 640, -180);
      for (let i = 0; i < 68; i++) this.world.step(1 / 60);
      this.paused = true;
      this.flying = null;
      for (let i = 0; i < 26; i++) {
        this.particles.push({
          x: 700 + Math.random() * 380, y: 300 + Math.random() * 200,
          vx: (Math.random() - 0.5) * 120, vy: -40 - Math.random() * 80,
          life: 0.9, max: 1, color: '#c08a45', size: 3,
        });
      }
    } else if (n === 4) {
      // Job complete: rubble on the ground, stars and score on the card.
      this.loadJob(0);
      this.paused = false;
      this.world.explode(880, 560, 260, 30);
      for (let i = 0; i < 150; i++) this.world.step(1 / 60);
      this.paused = true;
      this.flying = null;
      const pct = downPct(this.world, this.targets);
      const stars = starsFor(pct, 2, 3);
      this.score = pct * 10 + 2 * 50 + stars * 100;
      this._refreshStats(); // keep the top bar in sync with the card below
      this.hud.showComplete({
        title: 'First Topple — demolished!',
        stars, pct, score: this.score,
        nextLabel: 'Next job',
      });
    }
  }

  // ---- main loop ----
  run() {
    let last = performance.now();
    const frame = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      // Pointer drags (grab) need the current mouse every frame.
      if (this.input.mouse.down && this.tools.grabbed) {
        this.tools.pointerMove(this.input.mouse.x, this.input.mouse.y);
      }
      if (!this.paused) this.update(dt);
      this.render();
      this.input.endFrame();
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }
}

// Boot.
const canvas = document.getElementById('game');
const game = new Game(canvas, document);
window.__game = game; // debug hook: lets automated play-tests read world state
const params = new URLSearchParams(location.search);
const shot = Number(params.get('shot') || 0);
if (shot >= 1 && shot <= 4) {
  game.applyShot(shot);
} else {
  game.loadJob(0);
  game.showTitle();
}
game.run();
