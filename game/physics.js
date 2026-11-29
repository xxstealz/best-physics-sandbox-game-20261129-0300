// physics.js — a small custom verlet engine: points, distance constraints, collisions.
// No libraries, no network. Points are circles; boxes and planks are clusters of points
// held together by stiff edge + diagonal constraints that can snap under strain.

export class Point {
  static _nextId = 1;
  constructor(x, y, invMass, radius) {
    this._id = Point._nextId++;
    this.x = x; this.y = y;
    this.px = x; this.py = y;
    this.invMass = invMass; // 0 = pinned
    this.r = radius;
    this.dead = false;
  }
}

export class Constraint {
  // kind: 'wood' | 'rope' | 'metal' — decides break strain and what it looks like.
  constructor(a, b, stiffness, breakStrain, kind) {
    this.a = a; this.b = b;
    this.rest = Math.hypot(b.x - a.x, b.y - a.y) || 0.001;
    this.stiffness = stiffness;
    this.breakStrain = breakStrain;
    this.kind = kind;
    this.broken = false;
  }
  strain() {
    const dx = this.b.x - this.a.x, dy = this.b.y - this.a.y;
    return Math.abs(Math.hypot(dx, dy) - this.rest) / this.rest;
  }
}

export class World {
  constructor(width, height, groundY) {
    this.w = width; this.h = height; this.groundY = groundY;
    this.points = [];
    this.constraints = [];
    this.gravity = 900; // px/s^2
    this.iterations = 8;
    this._sub = 8; // substeps per step() call (see step for why the conversion matters)
    // Friction is applied on every _collide call, and there are
    // _sub*4 of those per step. The factors below are scaled so the TOTAL
    // per step matches the original single-pass tuning (ground 0.4^4,
    // point mu 0.6 over 4 passes). Without the scaling the friction
    // compounds to ~0 and a ball stops dead the instant it touches the
    // ground, so it can never roll into the tower.
    const callsPerStep = this._sub * 4;
    this._groundFric = Math.pow(0.4, 4 / callsPerStep);
    this._pointMu = 1 - Math.pow(0.4, 4 / callsPerStep);
    this.airDrag = 0.999;
    this.onBreak = null; // (constraint, x, y) => void — game hooks particles + sound
    this.onImpact = null; // (x, y, strength) => void — hard landings
    this._cell = 48;
    this._grid = new Map();
  }

  addPoint(p) { this.points.push(p); return p; }
  addConstraint(c) { this.constraints.push(c); return c; }
  removePoint(p) { p.dead = true; }
  removeConstraint(c) { c.broken = true; }

  // Radial blast: pushes points away and snaps weak constraints near the centre.
  explode(x, y, radius, power) {
    for (const p of this.points) {
      if (p.dead || p.invMass === 0) continue;
      const dx = p.x - x, dy = p.y - y;
      const d = Math.hypot(dx, dy);
      if (d < radius && d > 0.01) {
        const f = (1 - d / radius) * power;
        p.px -= (dx / d) * f; p.py -= (dy / d) * f;
      }
    }
    for (const c of this.constraints) {
      if (c.broken) continue;
      const mx = (c.a.x + c.b.x) / 2, my = (c.a.y + c.b.y) / 2;
      if (Math.hypot(mx - x, my - y) < radius * 0.8) {
        c.broken = true;
        if (this.onBreak) this.onBreak(c, mx, my);
      }
    }
  }

  step(dt) {
    // Eight substeps for solver convergence (a resting stack needs the
    // collision + constraint solvers interleaved finely, or it tips and
    // melts). Substepping verlet correctly needs care: (x - px) is the
    // displacement over the FULL dt outside this function, but inside the
    // loop each substep moves by the displacement over h = dt/sub. So the
    // stored displacement is converted dt -> h at the start and h -> dt
    // at the end. Gravity is the standard verlet term a*h^2 per substep
    // (NOT a*dt^2/sub — that over-counts it 8x, because the velocity
    // also accumulates gravity across substeps; a*h^2 gives the correct
    // total of ~0.56*a*dt^2 of fall per step, close to true physics).
    const sub = this._sub, h = dt / sub, gSub = this.gravity * h * h;
    // Air drag is a per-step factor: applying it every substep would make
    // it 8x stronger, so use the sub-th root per substep.
    const dragSub = Math.pow(this.airDrag, 1 / sub);
    for (const p of this.points) {
      if (p.dead || p.invMass === 0) continue;
      p.px = p.x - (p.x - p.px) / sub;
      p.py = p.y - (p.y - p.py) / sub;
    }
    for (let s = 0; s < sub; s++) {
      for (const p of this.points) {
        if (p.dead || p.invMass === 0) continue;
        let vx = (p.x - p.px) * dragSub;
        let vy = (p.y - p.py) * dragSub;
        // Settle damping (h units: 0.125 px/substep ≈ 60 px/s): a point
        // creeping slower than that is almost certainly a stack at rest,
        // not real motion. Damp it so tiny numerical noise can't grow
        // into a slow tip-over of a resting stack. Fast motion (throws,
        // collapses, explosions) is far above this and is untouched.
        // 0.92^8 ≈ 0.5, so a creeping point halves its speed each step.
        const sp2 = vx * vx + vy * vy;
        if (sp2 < 0.0156) { vx *= 0.92; vy *= 0.92; }
        p.px = p.x; p.py = p.y;
        p.x += vx; p.y += vy + gSub;
      }
      // Three rounds of collide+constraints per substep: the collision push
      // that supports a resting stack must be re-applied after the
      // constraints redistribute it, or a tall stack slowly melts downward
      // row by row under its own weight (verified: a 4-high tower stood
      // ~6 s with one round, then sank). Three rounds converge the two
      // solvers to a consistent resting state.
      for (let r = 0; r < 3; r++) {
        this._collide();
        for (let i = 0; i < 2; i++) this._solveConstraints();
      }
      this._collide();
    }
    // Convert the stored displacement back to full-dt units.
    for (const p of this.points) {
      if (p.dead || p.invMass === 0) continue;
      p.px = p.x - (p.x - p.px) * sub;
      p.py = p.y - (p.y - p.py) * sub;
    }
    // Snap constraints stretched past their breaking strain.
    for (const c of this.constraints) {
      if (c.broken) continue;
      if (c.strain() > c.breakStrain) {
        c.broken = true;
        const mx = (c.a.x + c.b.x) / 2, my = (c.a.y + c.b.y) / 2;
        if (this.onBreak) this.onBreak(c, mx, my);
      }
    }
    // Compact dead points and broken constraints occasionally (cheap: every step is fine at this scale).
    if (this.points.some((p) => p.dead)) this.points = this.points.filter((p) => !p.dead);
    if (this.constraints.some((c) => c.broken)) this.constraints = this.constraints.filter((c) => !c.broken);
  }

  _solveConstraints() {
    for (const c of this.constraints) {
      if (c.broken) continue;
      const a = c.a, b = c.b;
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 0.0001;
      const diff = (d - c.rest) / d;
      const w1 = a.invMass, w2 = b.invMass, wSum = w1 + w2;
      if (wSum === 0) continue;
      const k = c.stiffness;
      const ox = dx * diff * k, oy = dy * diff * k;
      a.x += ox * (w1 / wSum); a.y += oy * (w1 / wSum);
      b.x -= ox * (w2 / wSum); b.y -= oy * (w2 / wSum);
    }
  }

  _collide() {
    // Ground + side walls.
    for (const p of this.points) {
      if (p.dead) continue;
      if (p.y + p.r > this.groundY) {
        // impact is the per-substep fall speed; scale to per-step units
        // for the threshold (the substep loop stores h-displacements).
        const impact = (p.y - p.py) * this._sub;
        p.y = this.groundY - p.r;
        p.px = p.x - (p.x - p.px) * this._groundFric; // ground friction (scaled per call, see constructor)
        if (impact > 7 && this.onImpact) this.onImpact(p.x, this.groundY, impact);
      }
      if (p.x - p.r < 0) { p.x = p.r; }
      if (p.x + p.r > this.w) { p.x = this.w - p.r; }
      if (p.y - p.r < 0) { p.y = p.r; }
    }
    // Point-point circles via a uniform grid.
    const cell = this._cell, grid = this._grid;
    grid.clear();
    for (const p of this.points) {
      if (p.dead) continue;
      const key = ((p.x / cell) | 0) + ':' + ((p.y / cell) | 0);
      let arr = grid.get(key);
      if (!arr) { arr = []; grid.set(key, arr); }
      arr.push(p);
    }
    const seen = new Set();
    for (const p of this.points) {
      if (p.dead) continue;
      const cx = (p.x / cell) | 0, cy = (p.y / cell) | 0;
      for (let gx = cx - 1; gx <= cx + 1; gx++) {
        for (let gy = cy - 1; gy <= cy + 1; gy++) {
          const arr = grid.get(gx + ':' + gy);
          if (!arr) continue;
          for (const q of arr) {
            if (q === p || q.dead) continue;
            const key = p._id < q._id ? p._id * 1000003 + q._id : q._id * 1000003 + p._id;
            if (seen.has(key)) continue;
            seen.add(key);
            const dx = q.x - p.x, dy = q.y - p.y;
            const minD = p.r + q.r;
            const d2 = dx * dx + dy * dy;
            if (d2 < minD * minD && d2 > 0.0001) {
              const d = Math.sqrt(d2);
              const overlap = minD - d;
              const w1 = p.invMass, w2 = q.invMass, wSum = w1 + w2;
              if (wSum === 0) continue;
              // Resolution direction: for a contact that is mostly vertical
              // (a block resting on another block) or mostly horizontal
              // (a block against a wall), resolve along that axis instead
              // of along the point-to-point normal. The normal of two
              // offset circles tilts, and the push along the tilted normal
              // has a sideways component that slowly walks a resting stack
              // apart — a tower melts row by row in ~7 s. Axis resolution
              // keeps the support purely vertical, so a stack stands.
              // Truly diagonal contacts still use the real normal.
              let nx, ny;
              if (Math.abs(dy) > Math.abs(dx) * 2) { nx = 0; ny = dy > 0 ? 1 : -1; }
              else if (Math.abs(dx) > Math.abs(dy) * 2) { nx = dx > 0 ? 1 : -1; ny = 0; }
              else { nx = dx / d; ny = dy / d; }
              p.x -= nx * overlap * (w1 / wSum); p.y -= ny * overlap * (w1 / wSum);
              q.x += nx * overlap * (w2 / wSum); q.y += ny * overlap * (w2 / wSum);
              // Friction: dampen the relative TANGENTIAL velocity so stacked
              // boxes grip instead of sliding off each other's corner points.
              // (Without it, point-circle contacts are frictionless and any
              // stack slowly slides apart on its own.) The tangent follows
              // the resolution normal above, so for a vertical stack the
              // friction acts purely horizontally.
              const tx = -ny, ty = nx;
              const rvx = (q.x - q.px) - (p.x - p.px);
              const rvy = (q.y - q.py) - (p.y - p.py);
              const vt = rvx * tx + rvy * ty;
              const mu = this._pointMu;
              p.px -= tx * vt * mu * (w1 / wSum);
              p.py -= ty * vt * mu * (w1 / wSum);
              q.px += tx * vt * mu * (w2 / wSum);
              q.py += ty * vt * mu * (w2 / wSum);
              // (No positional anchor here: an earlier version pulled a
              // resting contact's tangential offset back toward zero, but
              // that also glued blocks back into place after a real hit,
              // so a wrecking ball couldn't topple the tower. The
              // axis-aligned resolution above is what keeps a resting
              // stack standing; velocity friction handles the rest.)
            }
          }
        }
      }
    }
  }
}
