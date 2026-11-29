// levels.js — the demolition jobs and the free-play sandbox.
// A job is a pre-built structure, a ball limit and a collapse target. A target block
// counts as "down" once it has fallen to the ground (its centre near ground level);
// blocks that start on the ground are never targets.

import { makeBlock, makePlank, makeRope, makeWheel } from './parts.js';

function tower(world, cx, baseY, cols, rows, bw, bh) {
  const targets = [];
  for (let r = 0; r < rows; r++) {
    const y = baseY - bh / 2 - r * bh;
    for (let c = 0; c < cols; c++) {
      const x = cx + (c - (cols - 1) / 2) * bw;
      const mat = r === 0 ? 'stone' : (r % 3 === 2 ? 'metal' : 'wood');
      // Blocks are 12 px narrower than their grid slot: same-row neighbours
      // end up 12 px apart, so their corner points never touch. With only a
      // 7 px gap the corners graze each other and the whole tower slowly
      // leans and buckles on its own (verified in isolation).
      const b = makeBlock(world, x, y, bw - 12, bh - 7, mat);
      targets.push(b);
    }
    // A plank floor every two rows so the tower has something to snap.
    // It starts a few px above the block tops and settles onto them.
    if (r % 2 === 1 && r < rows - 1) {
      makePlank(world, cx, baseY - (r + 1) * bh - 7, cols * bw + 20, 0);
    }
  }
  return targets;
}

export const JOBS = [
  {
    id: 'job1',
    name: 'First Topple',
    brief: 'Knock the tower down! 60% of its blocks must hit the ground.',
    targetPct: 60,
    balls: 3,
    build(world) {
      return tower(world, 880, world.groundY, 3, 4, 64, 46);
    },
  },
  {
    id: 'job2',
    name: 'Bridge Over Trouble',
    brief: 'Two stone pillars, one plank bridge, a load of crates. Drop 65% of them.',
    targetPct: 65,
    balls: 3,
    build(world) {
      const targets = [];
      const gy = world.groundY;
      // Pillars.
      for (const px of [700, 1060]) {
        for (let r = 0; r < 3; r++) {
          targets.push(makeBlock(world, px, gy - 23 - r * 46, 58, 39, 'stone'));
        }
      }
      // Bridge deck: three planks across the gap.
      for (const px of [790, 880, 970]) {
        makePlank(world, px, gy - 150, 100, 0);
      }
      // Crates stacked on the bridge.
      for (const [x, y, m] of [
        [790, gy - 195, 'wood'], [880, gy - 195, 'wood'], [970, gy - 195, 'metal'],
        [835, gy - 240, 'wood'], [925, gy - 240, 'wood'], [880, gy - 285, 'metal'],
      ]) targets.push(makeBlock(world, x, y, 56, 39, m));
      return targets;
    },
  },
  {
    id: 'job3',
    name: "The Crane's Nest",
    brief: 'A tall tower with a rope-hung platform and loose wheels. Bring 65% down.',
    targetPct: 65,
    balls: 4,
    build(world) {
      const targets = tower(world, 880, world.groundY, 2, 6, 62, 44);
      // A platform hung from a rope above the tower, with a wheel resting on it.
      makeRope(world, 880, 90, 880, 210, 6, true);
      makePlank(world, 880, 215, 150, 0);
      makeWheel(world, 880, 180, 20);
      targets.push(makeBlock(world, 830, 175, 50, 40, 'wood'));
      targets.push(makeBlock(world, 930, 175, 50, 40, 'wood'));
      return targets;
    },
  },
];

export const SANDBOX = {
  id: 'sandbox',
  name: 'Free Sandbox',
  brief: 'No limits. Build anything, blow it up, and start over.',
};

// How much of the job's structure has fallen: share of target blocks displaced
// far from where they were built. Blocks that only settle a few px do not count;
// blocks that tumble, fall or get shoved aside do.
export function downPct(world, targets) {
  if (!targets || targets.length === 0) return 0;
  let down = 0;
  for (const t of targets) {
    const c = t.center();
    const sx = t.startX ?? c.x, sy = t.startY ?? c.y;
    if (Math.hypot(c.x - sx, c.y - sy) > 90) down++;
  }
  return Math.round((down / targets.length) * 100);
}

// Stars: 3 if finished with balls to spare and a big collapse, 2 for a solid job, 1 for scraping through.
export function starsFor(pct, ballsLeft, ballsTotal) {
  if (pct >= 90 && ballsLeft >= 1) return 3;
  if (pct >= 75 || ballsLeft >= 2) return 2;
  return 1;
}
