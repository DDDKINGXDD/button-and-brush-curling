// The rival skip: reads the house, picks a shot worth playing, and aims it
// with the same trajectory simulation the player's preview uses.

import { SHEET, WEIGHT } from './config.js';
import { predictTrajectory } from './physics.js';
import { houseStonesByCloseness } from './score.js';

function gaussian(sigma) {
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return sigma * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

// Find the release angle whose simulated line finishes (draws and guards)
// or passes through (take-outs) nearest the target.
export function solveAimAngle(targetX, targetY, speed, curlDirection, mode) {
  let bestAngle = 0;
  let bestError = Infinity;
  for (let i = -40; i <= 40; i++) {
    const angle = i * 0.004;
    const flight = predictTrajectory(SHEET.centerX, SHEET.hackY, angle, speed, curlDirection);
    let error;
    if (mode === 'pass') {
      error = Infinity;
      for (const point of flight.points) {
        error = Math.min(error, Math.hypot(point.x - targetX, point.y - targetY));
      }
    } else {
      error = Math.hypot(flight.restX - targetX, flight.restY - targetY);
    }
    if (error < bestError) {
      bestError = error;
      bestAngle = angle;
    }
  }
  return bestAngle;
}

function buildShot(kind, label, targetX, targetY, speed, curlDirection, difficulty) {
  const mode = kind === 'takeout' ? 'pass' : 'rest';
  const trueAngle = solveAimAngle(targetX, targetY, speed, curlDirection, mode);
  const angleError = difficulty === 'pro' ? 0.0022 : 0.0055;
  const speedError = difficulty === 'pro' ? 3 : 7;
  return {
    kind,
    label,
    targetX,
    targetY,
    angle: trueAngle + gaussian(angleError),
    speed: speed + gaussian(speedError),
    curl: curlDirection,
  };
}

// stones: live stones; teamIndex: who is throwing; context carries the
// throw number, hammer and score so late-end choices make sense.
export function chooseAiShot(stones, teamIndex, context) {
  const difficulty = context.difficulty || 'club';
  const ranked = houseStonesByCloseness(stones);
  const mine = ranked.filter((entry) => entry.stone.team === teamIndex);
  const theirs = ranked.filter((entry) => entry.stone.team !== teamIndex);
  const shotRock = ranked[0]?.stone;
  const iHoldShot = shotRock && shotRock.team === teamIndex;
  let theyCount = 0;
  for (const entry of ranked) {
    if (entry.stone.team === teamIndex) break;
    theyCount++;
  }
  const stonesLeftForMe = context.stonesLeft;
  const curlTowardCentre = (x) => (x <= SHEET.centerX ? 1 : -1);

  // Guards: live stones sitting in front of the house, protecting counters.
  const guards = stones.filter((stone) => stone.inPlay &&
    stone.y > SHEET.teeY + SHEET.houseRadius - 6 && stone.y < SHEET.hogLineY &&
    Math.abs(stone.x - SHEET.centerX) < 110);
  const theirGuard = guards.find((stone) => stone.team !== teamIndex &&
    shotRock && Math.abs(stone.x - shotRock.x) < 64);

  // Late in the end, a guard hiding their shot rock has to go: peel it.
  if (theirGuard && !iHoldShot && stonesLeftForMe <= 2) {
    return buildShot('takeout', 'Peel the guard', theirGuard.x, theirGuard.y,
      WEIGHT.takeout, curlTowardCentre(theirGuard.x), difficulty);
  }

  // Opening without hammer: a corner guard invites a draw behind it later.
  if (!ranked.length && !context.hasHammer && stonesLeftForMe >= 5 && Math.random() < 0.45) {
    const side = Math.random() < 0.5 ? -72 : 72;
    return buildShot('guard', 'Corner guard to open', SHEET.centerX + side,
      SHEET.teeY + 150, WEIGHT.guard + 6, curlTowardCentre(SHEET.centerX + side), difficulty);
  }

  // Their shot rock is guarded: freeze tight in front of it instead of
  // crashing through the guard.
  if (theirGuard && !iHoldShot && Math.random() < 0.55) {
    const target = theirs[0].stone;
    return buildShot('draw', 'Freeze on shot rock', target.x,
      target.y + 38, WEIGHT.draw - 4, curlTowardCentre(target.x), difficulty);
  }

  // Facing two or more, or their shot rock late in the end: clear it out.
  if (theirs.length && (theyCount >= 2 || (stonesLeftForMe <= 2 && !iHoldShot))) {
    const target = theirs[0].stone;
    return buildShot('takeout', 'Take-out on shot rock', target.x, target.y,
      WEIGHT.takeout, curlTowardCentre(target.x), difficulty);
  }

  // Holding shot rock with stones to come: guard it, or draw a second.
  if (iHoldShot && stonesLeftForMe > 1) {
    if (Math.random() < 0.55) {
      const guardX = shotRock.x + (shotRock.x < SHEET.centerX ? -6 : 6);
      return buildShot('guard', 'Guard the shot rock', guardX, SHEET.teeY + 168,
        WEIGHT.guard, curlTowardCentre(guardX), difficulty);
    }
    const side = shotRock.x < SHEET.centerX ? 52 : -52;
    return buildShot('draw', 'Draw for a second counter', SHEET.centerX + side,
      SHEET.teeY + 26, WEIGHT.draw, curlTowardCentre(SHEET.centerX + side), difficulty);
  }

  // Their single shot rock early: hit it if it sits open, else draw around.
  if (theirs.length && !iHoldShot && Math.random() < 0.6) {
    const target = theirs[0].stone;
    return buildShot('takeout', 'Hit and stay', target.x, target.y,
      WEIGHT.takeout - 26, curlTowardCentre(target.x), difficulty);
  }

  // Empty house or last stone: draw to the button, favouring the open side.
  const openSide = mine.length && mine[0].stone.x < SHEET.centerX ? 34 : -34;
  const targetX = SHEET.centerX + (ranked.length ? openSide : (Math.random() < 0.5 ? -26 : 26));
  const targetY = SHEET.teeY + (context.hasHammer ? 6 : 30);
  return buildShot('draw', context.hasHammer ? 'Draw to the button' : 'Draw to the four-foot',
    targetX, targetY, WEIGHT.draw, curlTowardCentre(targetX), difficulty);
}
