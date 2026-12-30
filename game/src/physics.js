// Stone physics: sliding friction, late curl, sweeping and collisions.
// Everything works in stage pixels and seconds so the trajectory preview,
// the AI and the live shot all share one honest simulation.

import { ICE, SHEET, STONE_RADIUS } from './config.js';

export function makeStone(teamIndex, x, y) {
  return {
    team: teamIndex,
    x,
    y,
    vx: 0,
    vy: 0,
    curl: 1,
    rotation: Math.random() * Math.PI * 2,
    spin: 0,
    moving: false,
    inPlay: true,
    touched: false,
    crossedHog: false,
    thrown: false,
  };
}

export function stoneSpeed(stone) {
  return Math.hypot(stone.vx, stone.vy);
}

export function releaseStone(stone, angle, speed, curlDirection) {
  stone.vx = Math.sin(angle) * speed;
  stone.vy = -Math.cos(angle) * speed;
  stone.curl = curlDirection;
  stone.spin = curlDirection * 1.6;
  stone.moving = true;
  stone.thrown = true;
  stone.touched = false;
  stone.crossedHog = false;
}

// Advance one stone. Sweeping warms the ice ahead of it: friction drops so
// it travels farther, and the sideways bite drops so the line straightens.
// That pair is what lets a sweeper visibly bend a shot back on line.
export function stepStone(stone, dt, sweeping) {
  if (!stone.moving) return;
  const speed = stoneSpeed(stone);
  if (speed <= ICE.stopSpeed) {
    stone.vx = 0;
    stone.vy = 0;
    stone.moving = false;
    return;
  }
  const ux = stone.vx / speed;
  const uy = stone.vy / speed;
  const friction = ICE.friction * (sweeping ? ICE.sweptFrictionScale : 1);
  // Curl is gentle at release and hooks harder as the stone dies.
  const lateHook = 0.35 + 0.85 * Math.max(0, 1 - speed / 240);
  const curlAccel = ICE.curlStrength * lateHook * (sweeping ? ICE.sweptCurlScale : 1);
  // Sideways direction, rotated by the chosen turn. In-turn curls left
  // for a right-handed delivery in this rink's convention.
  const sideX = -uy * stone.curl;
  const sideY = ux * stone.curl;
  stone.vx += (sideX * curlAccel - ux * friction) * dt;
  stone.vy += (sideY * curlAccel - uy * friction) * dt;
  stone.x += stone.vx * dt;
  stone.y += stone.vy * dt;
  stone.rotation += stone.spin * dt * Math.min(1, speed / 160);
  if (stone.y < SHEET.hogLineY) stone.crossedHog = true;
}

// Equal-mass elastic collision: the stones swap the part of their velocity
// that runs through the line of centres, losing a little pace to the clack.
export function collideStones(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const minDist = STONE_RADIUS * 2;
  const distSq = dx * dx + dy * dy;
  if (distSq >= minDist * minDist || distSq === 0) return 0;
  const dist = Math.sqrt(distSq);
  const nx = dx / dist;
  const ny = dy / dist;
  const overlap = (minDist - dist) / 2;
  a.x -= nx * overlap;
  a.y -= ny * overlap;
  b.x += nx * overlap;
  b.y += ny * overlap;
  const aNormal = a.vx * nx + a.vy * ny;
  const bNormal = b.vx * nx + b.vy * ny;
  const closing = aNormal - bNormal;
  if (closing <= 0) return 0;
  const impulse = closing * ICE.restitution;
  a.vx -= impulse * nx;
  a.vy -= impulse * ny;
  b.vx += impulse * nx;
  b.vy += impulse * ny;
  a.moving = stoneSpeed(a) > ICE.stopSpeed;
  b.moving = stoneSpeed(b) > ICE.stopSpeed;
  a.touched = true;
  b.touched = true;
  // A struck stone picks up a whisper of turn from the contact.
  b.spin += (a.spin - b.spin) * 0.25;
  return closing;
}

// onCollide(x, y, closingSpeed) is optional presentation hook (particles,
// sound); the simulation itself is identical with or without it.
export function stepAllStones(stones, dt, sweptStone, onCollide) {
  let hardestHit = 0;
  const subSteps = 3;
  const slice = dt / subSteps;
  for (let s = 0; s < subSteps; s++) {
    for (const stone of stones) {
      if (stone.inPlay) stepStone(stone, slice, stone === sweptStone);
    }
    for (let i = 0; i < stones.length; i++) {
      for (let j = i + 1; j < stones.length; j++) {
        if (stones[i].inPlay && stones[j].inPlay) {
          const closing = collideStones(stones[i], stones[j]);
          if (closing > 0 && onCollide) {
            onCollide((stones[i].x + stones[j].x) / 2,
              (stones[i].y + stones[j].y) / 2, closing);
          }
          hardestHit = Math.max(hardestHit, closing);
        }
      }
    }
  }
  for (const stone of stones) {
    if (stone.moving && stoneSpeed(stone) <= ICE.stopSpeed) {
      stone.vx = 0;
      stone.vy = 0;
      stone.moving = false;
    }
  }
  return hardestHit;
}

export function anyStoneMoving(stones) {
  return stones.some((stone) => stone.inPlay && stone.moving);
}

// A stone is out when it leaves the sheet, passes the back line, or fails
// to cross the far hog line without touching another stone.
export function stoneOutReason(stone) {
  if (Math.abs(stone.x - SHEET.centerX) > SHEET.halfWidth + STONE_RADIUS) return 'side';
  if (stone.y < SHEET.backLineY - STONE_RADIUS) return 'back';
  if (stone.y > SHEET.bottom + STONE_RADIUS) return 'near';
  return null;
}

export function hogLineViolation(stone) {
  return stone.thrown && !stone.crossedHog && !stone.touched &&
    stone.y > SHEET.hogLineY + STONE_RADIUS;
}

// Simulate a shot on empty ice for the aiming dots. Returns sampled points
// and where the stone would come to rest.
export function predictTrajectory(startX, startY, angle, speed, curlDirection) {
  const ghost = makeStone(0, startX, startY);
  releaseStone(ghost, angle, speed, curlDirection);
  const points = [];
  let sinceSample = 0;
  for (let i = 0; i < 900 && ghost.moving; i++) {
    stepStone(ghost, 1 / 60, false);
    sinceSample++;
    if (sinceSample >= 7) {
      points.push({ x: ghost.x, y: ghost.y });
      sinceSample = 0;
    }
    if (stoneOutReason(ghost)) break;
  }
  return { points, restX: ghost.x, restY: ghost.y };
}
