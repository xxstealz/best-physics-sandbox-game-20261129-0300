// tools.js — the build toolbar and the slingshot. The toolbar itself is DOM buttons
// (index.html); this file owns what each tool does with the pointer: place parts,
// drag planks and ropes, grab and fling points, erase, and launch wrecking balls.

import { Point } from './physics.js';
import { makeBlock, makePlank, makeRope, makeBall, makeWheel, makeBomb } from './parts.js';

export const TOOL_DEFS = [
  { id: 'block', label: 'Block', key: '1', hint: 'Click to place a wooden block' },
  { id: 'plank', label: 'Plank', key: '2', hint: 'Drag to lay a plank' },
  { id: 'rope', label: 'Rope', key: '3', hint: 'Drag from a high point to hang a rope' },
  { id: 'ball', label: 'Ball', key: '4', hint: 'Click to drop a steel ball' },
  { id: 'wheel', label: 'Wheel', key: '5', hint: 'Click to place a rolling wheel' },
  { id: 'bomb', label: 'Bomb', key: '6', hint: 'Click to plant a bomb (click it again to blow it up)' },
  { id: 'grab', label: 'Grab', key: '7', hint: 'Drag parts around, fling them' },
  { id: 'erase', label: 'Erase', key: '8', hint: 'Click a part to remove it' },
];

export class Toolbelt {
  constructor(game) {
    this.game = game; // { world, parts, sounds, particles, addPart, removePart, launchBall, mode, ballsLeft }
    this.tool = 'block';
    this.dragStart = null;
    this.grabbed = null;
    this.sling = null; // {x, y} anchor of the slingshot drag
  }

  setTool(id) {
    this.tool = id;
    this.dragStart = null;
    this.grabbed = null;
    this.sling = null;
  }

  _nearestPoint(x, y, maxD = 34) {
    let best = null, bestD = maxD;
    for (const p of this.game.world.points) {
      if (p.dead || p.invMass === 0) continue;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) { bestD = d; best = p; }
    }
    return best;
  }

  _partAt(x, y, maxD = 40) {
    let best = null, bestD = maxD;
    for (const part of this.game.parts) {
      const c = part.center();
      const d = Math.hypot(c.x - x, c.y - y);
      if (d < bestD) { bestD = d; best = part; }
    }
    return best;
  }

  pointerDown(x, y) {
    const g = this.game;
    // Slingshot: in a job, dragging from the launch pad (left side, above ground) arms a ball.
    if (g.mode === 'job' && g.ballsLeft > 0 && x < 260 && y > g.world.groundY - 260) {
      this.sling = { x, y, ax: 130, ay: g.world.groundY - 120 };
      return;
    }
    // Bombs blow up when clicked again.
    if (this.tool === 'grab' || this.tool === 'erase' || this.tool === 'block' || this.tool === 'ball') {
      const bomb = this.game.parts.find((p) => p.kind === 'bomb' && Math.hypot(p.center().x - x, p.center().y - y) < 26);
      if (bomb && this.tool !== 'erase') {
        g.detonate(bomb);
        return;
      }
    }
    switch (this.tool) {
      case 'block': {
        const mat = g.blockMaterial || 'wood';
        // 56×40: a little smaller than the 64 px snap grid, so blocks the
        // player stacks side by side keep a gap and don't lean on their own.
        g.addPart(makeBlock(g.world, x, y, 56, 40, mat));
        g.sounds.pluck();
        break;
      }
      case 'ball':
        g.addPart(makeBall(g.world, x, y, 16, 'steel'));
        g.sounds.pluck();
        break;
      case 'wheel':
        g.addPart(makeWheel(g.world, x, y, 22));
        g.sounds.pluck();
        break;
      case 'bomb':
        g.addPart(makeBomb(g.world, x, y));
        g.sounds.pluck();
        break;
      case 'plank':
      case 'rope':
        this.dragStart = { x, y };
        break;
      case 'grab':
        this.grabbed = this._nearestPoint(x, y, 60);
        break;
      case 'erase': {
        const part = this._partAt(x, y, 46);
        if (part) { g.removePart(part); g.sounds.click(); }
        break;
      }
    }
  }

  pointerMove(x, y) {
    if (this.grabbed) {
      // Drag the point toward the cursor with a stiff spring (verlet-friendly).
      const p = this.grabbed;
      p.px = p.x; p.py = p.y;
      p.x += (x - p.x) * 0.45; p.y += (y - p.y) * 0.45;
    }
  }

  pointerUp(x, y) {
    const g = this.game;
    if (this.sling) {
      const dx = this.sling.ax - x, dy = this.sling.ay - y;
      const power = Math.min(1, Math.hypot(dx, dy) / 220);
      if (power > 0.12) {
        // Power 7.0: a full pull from the anchor (130,520) must reach the
        // tower at x≈800+. At 4.2 the strongest pull only carried the ball
        // to x≈640 and at 5.5 to x≈711, short of every structure — the
        // slingshot couldn't win. A medium pull now lands on the tower.
        g.launchBall(this.sling.ax, this.sling.ay, dx * 7.0, dy * 7.0);
      }
      this.sling = null;
      return;
    }
    if (this.dragStart) {
      const sx = this.dragStart.x, sy = this.dragStart.y;
      const len = Math.hypot(x - sx, y - sy);
      if (len > 24) {
        if (this.tool === 'plank') {
          const ang = Math.atan2(y - sy, x - sx);
          g.addPart(makePlank(g.world, (sx + x) / 2, (sy + y) / 2, Math.min(260, len), ang));
          g.sounds.pluck();
        } else if (this.tool === 'rope') {
          const anchored = sy < 200;
          g.addPart(makeRope(g.world, sx, sy, x, y, Math.max(4, Math.round(len / 22)), anchored));
          g.sounds.pluck();
        }
      }
      this.dragStart = null;
      return;
    }
    this.grabbed = null;
  }

  // Ghost preview while dragging a plank/rope, and the slingshot band.
  draw(ctx, mouse) {
    if (this.dragStart && (this.tool === 'plank' || this.tool === 'rope')) {
      const sx = this.dragStart.x, sy = this.dragStart.y;
      ctx.save();
      ctx.setLineDash([8, 6]);
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = this.tool === 'plank' ? 10 : 3;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(mouse.x, mouse.y); ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
    if (this.sling) {
      const ax = this.sling.ax, ay = this.sling.ay;
      const dx = ax - mouse.x, dy = ay - mouse.y;
      ctx.save();
      ctx.strokeStyle = '#ff5a3c'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(mouse.x, mouse.y); ctx.stroke();
      ctx.fillStyle = '#ff5a3c';
      ctx.beginPath(); ctx.arc(ax, ay, 10, 0, Math.PI * 2); ctx.fill();
      // Predicted direction arrow.
      const mag = Math.hypot(dx, dy);
      if (mag > 10) {
        ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 3;
        ctx.setLineDash([6, 6]);
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ax + (dx / mag) * 120, ay + (dy / mag) * 120); ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();
    }
  }
}
