// Node test suite: rules, physics hooks, AI choices and FX numbers.
// Run: node --test tests/game.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { PERFECT_WEIGHT, SHEET, WEIGHT, endDifficulty, isPerfectWeight } from '../game/src/config.js';
import { makeStone, releaseStone, stepAllStones, predictTrajectory } from '../game/src/physics.js';
import { scoreEnd, hammerAfterEnd, throwOrder, projectedScore, gradeShot } from '../game/src/score.js';
import { chooseAiShot, aiErrorScale } from '../game/src/ai.js';
import { createFx, burstSizeForImpact, shakeForImpact, hitStopForImpact } from '../game/src/fx.js';

function stoneAt(team, dx, dy) {
  const stone = makeStone(team, SHEET.centerX + dx, SHEET.teeY + dy);
  return stone;
}

test('scoring: only the closest rink counts', () => {
  const result = scoreEnd([stoneAt(0, 10, 0), stoneAt(0, -30, 20), stoneAt(1, 60, 0)]);
  assert.equal(result.scoringTeam, 0);
  assert.equal(result.points, 2);
  assert.equal(scoreEnd([]).blank, true);
});

test('hammer passes to the rink that did not score, stays on a blank', () => {
  assert.equal(hammerAfterEnd(0, { blank: false, scoringTeam: 0 }), 1);
  assert.equal(hammerAfterEnd(0, { blank: true, scoringTeam: -1 }), 0);
  const order = throwOrder(0);
  assert.equal(order.length, 12);
  assert.equal(order[order.length - 1], 0);
});

test('collision hook reports contact point and closing speed', () => {
  const thrown = makeStone(0, SHEET.centerX, SHEET.teeY + 120);
  releaseStone(thrown, 0, WEIGHT.takeout, 1);
  const target = stoneAt(1, 0, 0);
  const hits = [];
  for (let i = 0; i < 240 && !hits.length; i++) {
    stepAllStones([thrown, target], 1 / 60, null, (x, y, closing) => hits.push({ x, y, closing }));
  }
  assert.ok(hits.length >= 1, 'expected a collision');
  assert.ok(hits[0].closing > 60);
  assert.ok(Math.abs(hits[0].x - SHEET.centerX) < 40);
});

test('draw weight trajectory finishes in the house', () => {
  const flight = predictTrajectory(SHEET.centerX, SHEET.hackY, -0.05, WEIGHT.draw, 1);
  const dist = Math.hypot(flight.restX - SHEET.centerX, flight.restY - SHEET.teeY);
  assert.ok(dist < SHEET.houseRadius + 40, `rest distance ${dist}`);
});

test('AI always returns a legal shot shape', () => {
  const boards = [
    [],
    [stoneAt(0, 5, 0)],
    [stoneAt(0, 5, 0), stoneAt(0, -20, 25)],
    [stoneAt(0, 0, 0), stoneAt(0, 4, 150)], // shot rock behind a guard
    [stoneAt(1, 0, 0), stoneAt(1, -4, 150)],
  ];
  for (const stones of boards) {
    for (let trial = 0; trial < 12; trial++) {
      const shot = chooseAiShot(stones, 1, {
        difficulty: trial % 2 ? 'pro' : 'club',
        stonesLeft: 1 + (trial % 6),
        hasHammer: trial % 3 === 0,
      });
      assert.ok(['draw', 'guard', 'takeout'].includes(shot.kind), shot.kind);
      assert.ok(Math.abs(shot.angle) < 0.25);
      assert.ok(shot.speed > WEIGHT.min - 30 && shot.speed < WEIGHT.max + 30);
      assert.ok(shot.curl === 1 || shot.curl === -1);
      assert.ok(shot.label.length > 3);
    }
  }
});

test('fx impact scaling is monotonic and bounded', () => {
  assert.equal(burstSizeForImpact(0), 0);
  assert.ok(burstSizeForImpact(200) > burstSizeForImpact(50));
  assert.ok(burstSizeForImpact(10000) <= 42);
  assert.equal(shakeForImpact(30), 0);
  assert.ok(shakeForImpact(200) > 0 && shakeForImpact(10000) <= 7);
  assert.equal(hitStopForImpact(50), 0);
  assert.ok(hitStopForImpact(300) > 0 && hitStopForImpact(10000) <= 0.09);
});

test('fx particles spawn, age out, and popups expire', () => {
  let seed = 42;
  const fx = createFx(() => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  });
  fx.burst(640, 196, 180);
  fx.confetti(640, 196, 60);
  fx.spray(640, 400, 0, -200);
  fx.popup('+2', 640, 126);
  assert.ok(fx.particleCount > 60);
  assert.equal(fx.popupCount, 1);
  for (let i = 0; i < 240; i++) fx.update(1 / 60);
  assert.equal(fx.particleCount, 0);
  assert.equal(fx.popupCount, 0);
});

test('hit-stop slows time briefly then recovers', () => {
  const fx = createFx(() => 0.5);
  assert.equal(fx.timeScale(1 / 60), 1);
  fx.burst(0, 0, 260);
  assert.ok(fx.timeScale(1 / 60) < 1);
  let scale = 0;
  for (let i = 0; i < 30; i++) scale = fx.timeScale(1 / 60);
  assert.equal(scale, 1);
});

test('projected score names the live leader mid-end', () => {
  assert.equal(projectedScore([]).blank, true);
  const live = projectedScore([stoneAt(0, 12, 0), stoneAt(0, -40, 10), stoneAt(1, 70, 0)]);
  assert.equal(live.leader, 0);
  assert.equal(live.points, 2);
  assert.equal(live.counted.length, 2);
  assert.ok(live.shotDistance < 20);
});

test('shot grading: button, counting, take-out flip, guard, removed', () => {
  const empty = projectedScore([]);
  const onButton = stoneAt(0, 4, -3);
  assert.equal(gradeShot({
    before: empty, after: projectedScore([onButton]), thrownStone: onButton,
  }).grade, 'button');

  const counting = stoneAt(0, 45, 20);
  const grade = gradeShot({
    before: empty, after: projectedScore([counting]), thrownStone: counting,
  });
  assert.equal(grade.grade, 'counting');
  assert.match(grade.label, /SHOT ROCK/);

  // Rival was counting, thrown stone knocks theirs out and stays counting.
  const rival = stoneAt(1, 10, 0);
  const before = projectedScore([rival]);
  rival.inPlay = false;
  const hitter = stoneAt(0, 30, 30);
  assert.equal(gradeShot({
    before, after: projectedScore([rival, hitter]),
    thrownStone: hitter, removedRivals: 1,
  }).grade, 'takeout');

  const guard = stoneAt(0, 0, 165);
  assert.equal(gradeShot({
    before: empty, after: projectedScore([guard]), thrownStone: guard,
  }).grade, 'guard');

  const hogged = stoneAt(0, 0, 300);
  hogged.inPlay = false;
  assert.equal(gradeShot({
    before: empty, after: projectedScore([hogged]),
    thrownStone: hogged, removed: true,
  }).grade, 'removed');
});

test('difficulty curve: rival sharpens every end, pro stays sharper', () => {
  const club = [1, 2, 3, 4].map((end) => aiErrorScale('club', end));
  for (let i = 1; i < club.length; i++) assert.ok(club[i] < club[i - 1], club.join(','));
  assert.ok(club[0] > 2, 'end one is a warm-up');
  assert.ok(club[3] < 1, 'decider is sharper than old club level');
  for (let end = 1; end <= 4; end++) {
    assert.ok(aiErrorScale('pro', end) < aiErrorScale('club', end));
  }
  assert.equal(endDifficulty(1).label, 'WARM-UP');
  assert.equal(endDifficulty(99).label, 'THE DECIDER');
});

test('perfect weight band sits inside draw weight', () => {
  assert.ok(isPerfectWeight(WEIGHT.draw));
  assert.ok(!isPerfectWeight(WEIGHT.guard));
  assert.ok(!isPerfectWeight(WEIGHT.takeout));
  assert.ok(PERFECT_WEIGHT.low > WEIGHT.zones[0].upTo);
  assert.ok(PERFECT_WEIGHT.high <= WEIGHT.zones[1].upTo);
});

test('fx trail and stars spawn and age out', () => {
  const fx = createFx(() => 0.5);
  fx.trail(640, 400, '#f2a81d');
  fx.stars(640, 196, 12);
  fx.popup('SHOT ROCK!', 640, 104, '#f2a81d', 36, 'YOU counting +1');
  assert.equal(fx.particleCount, 13);
  assert.equal(fx.popupCount, 1);
  for (let i = 0; i < 240; i++) fx.update(1 / 60);
  assert.equal(fx.particleCount, 0);
  assert.equal(fx.popupCount, 0);
});
