// parts.js — factories for the buildable parts. Every part is a set of verlet points
// plus distance constraints, with its own material (wood / stone / metal / rope) and
// a draw routine that gives it texture: wood grain, stone speckle, metal rivets.

import { Point, Constraint } from './physics.js';

let _uid = 1;

function basePart(kind, points, constraints) {
  return {
    id: _uid++,
    kind,
    points,
    constraints,
    remove(world) {
      for (const p of this.points) world.removePoint(p);
      for (const c of this.constraints) world.removeConstraint(c);
    },
    center() {
      let x = 0, y = 0;
      for (const p of this.points) { x += p.x; y += p.y; }
      return { x: x / this.points.length, y: y / this.points.length };
    },
  };
}

function link(world, a, b, stiffness, breakStrain, kind) {
  const c = new Constraint(a, b, stiffness, breakStrain, kind);
  world.addConstraint(c);
  return c;
}

// A rectangular block: 4 corner points, 4 edges + 2 diagonals. Heavy and stiff.
export function makeBlock(world, x, y, w, h, material = 'wood') {
  const r = 3;
  const inv = material === 'stone' ? 0.45 : material === 'metal' ? 0.65 : 1.0;
  const hw = w / 2, hh = h / 2;
  // 8 points: 4 corners + 4 edge midpoints. The midpoints give each edge a
  // middle contact, so a box rests on three points per side instead of two:
  // without them a stack of corner-point boxes slowly rotates and slides apart.
  const pts = [
    world.addPoint(new Point(x - hw, y - hh, inv, r)), // 0 TL
    world.addPoint(new Point(x + hw, y - hh, inv, r)), // 1 TR
    world.addPoint(new Point(x + hw, y + hh, inv, r)), // 2 BR
    world.addPoint(new Point(x - hw, y + hh, inv, r)), // 3 BL
    world.addPoint(new Point(x, y - hh, inv, r)),      // 4 TM
    world.addPoint(new Point(x + hw, y, inv, r)),      // 5 RM
    world.addPoint(new Point(x, y + hh, inv, r)),      // 6 BM
    world.addPoint(new Point(x - hw, y, inv, r)),      // 7 LM
  ];
  // Break strains: low enough that a wrecking-ball hit shatters the block
  // instead of just shoving it, high enough that a tower stands under its
  // own weight (the bottom row only strains ~3% from the load above it).
  const brk = material === 'stone' ? 0.10 : material === 'metal' ? 0.25 : 0.13;
  const cons = [
    link(world, pts[0], pts[4], 1, brk, material),
    link(world, pts[4], pts[1], 1, brk, material),
    link(world, pts[1], pts[5], 1, brk, material),
    link(world, pts[5], pts[2], 1, brk, material),
    link(world, pts[2], pts[6], 1, brk, material),
    link(world, pts[6], pts[3], 1, brk, material),
    link(world, pts[3], pts[7], 1, brk, material),
    link(world, pts[7], pts[0], 1, brk, material),
    link(world, pts[0], pts[2], 0.9, brk, material),
    link(world, pts[1], pts[3], 0.9, brk, material),
  ];
  const part = basePart('block', pts, cons);
  part.w = w; part.h = h; part.material = material;
  part.startX = x; part.startY = y; // where it was built — the collapse metric measures displacement from here
  part.draw = (ctx) => {
    const [a, b, c, d] = pts;
    const fill = material === 'stone' ? '#9a938a' : material === 'metal' ? '#7d8a96' : '#b07a3f';
    const edge = material === 'stone' ? '#6f6a63' : material === 'metal' ? '#4e5a66' : '#7d5426';
    // A block whose constraints snapped flies apart: its corners can end up
    // hundreds of pixels apart, and filling the quad through them would
    // paint a giant polygon across the screen. Draw shattered blocks as
    // debris dots instead.
    const restDiag = Math.hypot(w, h);
    const diag = Math.hypot(c.x - a.x, c.y - a.y);
    if (diag > restDiag * 2.2) {
      ctx.save();
      ctx.fillStyle = fill;
      for (const p of pts) { ctx.beginPath(); ctx.arc(p.x, p.y, 4, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
      return;
    }
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y);
    ctx.closePath();
    ctx.fillStyle = fill; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = edge; ctx.stroke();
    // Texture: wood grain lines, stone speckle, metal rivets.
    ctx.clip();
    if (material === 'wood') {
      ctx.strokeStyle = 'rgba(125,84,38,0.55)'; ctx.lineWidth = 1.5;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(a.x + (b.x - a.x) * 0.5 + (d.x - a.x) * (0.5 + i * 0.22), a.y + (b.y - a.y) * 0.5 + (d.y - a.y) * (0.5 + i * 0.22));
        ctx.lineTo(b.x + (c.x - b.x) * (0.5 + i * 0.22), b.y + (c.y - b.y) * (0.5 + i * 0.22));
        ctx.stroke();
      }
    } else if (material === 'stone') {
      ctx.fillStyle = 'rgba(60,56,50,0.5)';
      const cx = (a.x + c.x) / 2, cy = (a.y + c.y) / 2;
      for (const [ox, oy] of [[-0.25, -0.2], [0.2, 0.15], [-0.05, 0.25], [0.28, -0.18]]) {
        ctx.beginPath(); ctx.arc(cx + ox * w, cy + oy * h, 2.5, 0, Math.PI * 2); ctx.fill();
      }
    } else {
      ctx.fillStyle = '#3d4750';
      for (const p of [a, b, c, d]) { ctx.beginPath(); ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.restore();
  };
  return part;
}

// A plank: two end points joined by one stiff constraint. Good for bridges and roofs.
export function makePlank(world, x, y, len, angle) {
  const dx = Math.cos(angle) * len / 2, dy = Math.sin(angle) * len / 2;
  const pts = [
    world.addPoint(new Point(x - dx, y - dy, 1.0, 6)),
    world.addPoint(new Point(x + dx, y + dy, 1.0, 6)),
  ];
  const cons = [link(world, pts[0], pts[1], 1, 0.3, 'wood')];
  const part = basePart('plank', pts, cons);
  part.len = len;
  part.draw = (ctx) => {
    const [a, b] = pts;
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    ctx.save();
    ctx.translate((a.x + b.x) / 2, (a.y + b.y) / 2);
    ctx.rotate(ang);
    ctx.fillStyle = '#c08a45';
    ctx.strokeStyle = '#7d5426'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(-len / 2, -6, len, 12, 4); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(125,84,38,0.6)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(-len / 2 + 4, -2); ctx.lineTo(len / 2 - 4, -2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-len / 2 + 4, 2); ctx.lineTo(len / 2 - 4, 2); ctx.stroke();
    ctx.restore();
  };
  return part;
}

// A rope: a chain of small points. The first point is pinned when anchored.
export function makeRope(world, x1, y1, x2, y2, segments = 8, anchored = true) {
  const pts = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const p = new Point(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, i === 0 && anchored ? 0 : 1.0, 3.5);
    pts.push(world.addPoint(p));
  }
  const cons = [];
  for (let i = 0; i < segments; i++) cons.push(link(world, pts[i], pts[i + 1], 1, 0.4, 'rope'));
  const part = basePart('rope', pts, cons);
  part.draw = (ctx) => {
    ctx.save();
    ctx.strokeStyle = '#8a6b3d'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();
    ctx.restore();
  };
  return part;
}

// A ball: one heavy point. The wrecking ball is big and steel.
export function makeBall(world, x, y, radius = 16, material = 'steel') {
  // The wrecker is heavy (mass ~6.7) so a slingshot hit carries momentum
  // to smash blocks apart. Heavier than this transfers LESS energy to a
  // light block (a very heavy projectile plows through and keeps its
  // energy instead of dumping it into the target).
  const inv = material === 'wrecker' ? 0.15 : material === 'rubber' ? 1.4 : 0.8;
  const p = world.addPoint(new Point(x, y, inv, radius));
  const part = basePart('ball', [p], []);
  part.radius = radius; part.material = material;
  part.draw = (ctx) => {
    const g = ctx.createRadialGradient(p.x - radius * 0.35, p.y - radius * 0.35, radius * 0.1, p.x, p.y, radius);
    if (material === 'wrecker') { g.addColorStop(0, '#5a636d'); g.addColorStop(1, '#23272c'); }
    else if (material === 'rubber') { g.addColorStop(0, '#e2574c'); g.addColorStop(1, '#8f2f26'); }
    else { g.addColorStop(0, '#aeb9c4'); g.addColorStop(1, '#5b6a77'); }
    ctx.save();
    ctx.beginPath(); ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
    ctx.fillStyle = g; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(p.x, p.y, radius * 0.55, Math.PI * 1.1, Math.PI * 1.6); ctx.stroke();
    ctx.restore();
  };
  return part;
}

// A wheel: hub + 6 rim points, spokes and rim constraints. It rolls.
export function makeWheel(world, x, y, radius = 22) {
  const hub = world.addPoint(new Point(x, y, 0.9, 6));
  const rim = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    rim.push(world.addPoint(new Point(x + Math.cos(a) * radius, y + Math.sin(a) * radius, 0.9, 6)));
  }
  const cons = [];
  for (let i = 0; i < 6; i++) {
    cons.push(link(world, hub, rim[i], 1, 0.3, 'metal'));
    cons.push(link(world, rim[i], rim[(i + 1) % 6], 1, 0.3, 'metal'));
  }
  const part = basePart('wheel', [hub, ...rim], cons);
  part.radius = radius;
  part.draw = (ctx) => {
    ctx.save();
    ctx.beginPath(); ctx.arc(hub.x, hub.y, radius, 0, Math.PI * 2);
    ctx.fillStyle = '#3d4750'; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = '#20262b'; ctx.stroke();
    ctx.strokeStyle = '#c8a24a'; ctx.lineWidth = 3;
    for (const r of rim) {
      ctx.beginPath(); ctx.moveTo(hub.x, hub.y); ctx.lineTo(r.x, r.y); ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(hub.x, hub.y, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#c8a24a'; ctx.fill();
    ctx.restore();
  };
  return part;
}

// A bomb: one point with a fuse. It blows up on hard impact or when clicked.
export function makeBomb(world, x, y) {
  const p = world.addPoint(new Point(x, y, 1.0, 12));
  const part = basePart('bomb', [p], []);
  part.fuse = 1.6; // seconds after arming before it pops on its own
  part.draw = (ctx, t) => {
    ctx.save();
    ctx.beginPath(); ctx.arc(p.x, p.y, 12, 0, Math.PI * 2);
    ctx.fillStyle = '#1d2126'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = '#000'; ctx.stroke();
    // Sparking fuse.
    const sx = p.x + 8, sy = p.y - 10;
    ctx.strokeStyle = '#c8a24a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(p.x + 4, p.y - 8); ctx.lineTo(sx, sy); ctx.stroke();
    const flick = 2 + Math.sin(t * 30) * 1.5;
    ctx.fillStyle = '#ffcf3f';
    ctx.beginPath(); ctx.arc(sx, sy, flick, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  };
  return part;
}
