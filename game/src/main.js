// Button & Brush: match flow, shot delivery, sweeping and the demo end.
// Four ends, six stones a side, hammer to the team that did not score.

import { MATCH, SHEET, TEAMS, WEIGHT, speedForWeightFraction, weightFractionForSpeed } from './config.js';
import { anyStoneMoving, makeStone, predictTrajectory, releaseStone, stepAllStones, stepStone, stoneOutReason, hogLineViolation, stoneSpeed } from './physics.js';
import { describeEndResult, hammerAfterEnd, houseStonesByCloseness, scoreEnd, stonesRemaining, throwOrder } from './score.js';
import { chooseAiShot } from './ai.js';
import { createSoundKit } from './audio.js';
import { aimAngleFromPoint, attachInput } from './input.js';
import {
  createIceTexture, drawBrushTrail, drawControlsStrip, drawEndSummary,
  drawMatchOver, drawPaused, drawScoreboard, drawSheet, drawShotPanel,
  drawStone, drawSweepers, drawTrajectory,
} from './render.js';

const canvas = document.getElementById('rink');
const ctx = canvas.getContext('2d');
const iceTexture = createIceTexture();
const sound = createSoundKit();

const state = {
  stones: [],
  scores: [0, 0],
  endScores: [],
  end: 1,
  hammer: 0,
  nextHammer: -1,
  order: [],
  thrown: 0,
  currentTeam: 0,
  stonesLeft: [MATCH.stonesPerTeam, MATCH.stonesPerTeam],
  phase: 'aiming',
  message: 'Draw to the button to open the end.',
  shotLabel: 'Your call, skip.',
  aimAngle: -0.05,
  curl: 1,
  chargeFraction: weightFractionForSpeed(WEIGHT.draw),
  currentSpeed: WEIGHT.draw,
  chargeDirection: 1,
  activeStone: null,
  brushTrail: [],
  sweep: { active: false, x: 0, y: 0, team: 0, time: 0 },
  sweepIntensity: 0,
  demo: false,
  difficulty: 'club',
  speedMultiplier: 1,
  paused: false,
  aiTimer: 0,
  aiShot: null,
  settleTimer: 0,
  summaryTimer: 0,
  endSummaryText: '',
  counted: [],
  winner: -1,
  time: 0,
  clackCooldown: 0,
  trailTimer: 0,
};
window.buttonAndBrush = state;

function isAiTurn() {
  return state.demo || state.currentTeam === 1;
}

function refreshStonesLeft() {
  state.stonesLeft = [
    stonesRemaining(state.order, state.thrown, 0),
    stonesRemaining(state.order, state.thrown, 1),
  ];
}

function suggestionForPlayer() {
  const ranked = houseStonesByCloseness(state.stones);
  if (!ranked.length) return 'Draw to the button.';
  if (ranked[0].stone.team === 0) return 'You hold shot rock — guard it or draw a second.';
  return 'Rivals hold shot rock — take it out or draw around it.';
}

function beginEnd() {
  state.stones = [];
  state.brushTrail = [];
  state.counted = [];
  state.order = throwOrder(state.hammer);
  state.thrown = 0;
  state.nextHammer = -1;
  beginTurn();
}

function beginTurn() {
  state.currentTeam = state.order[state.thrown];
  state.activeStone = null;
  state.sweep.active = false;
  state.sweepIntensity = 0;
  refreshStonesLeft();
  state.chargeFraction = weightFractionForSpeed(WEIGHT.draw);
  state.currentSpeed = WEIGHT.draw;
  if (isAiTurn()) {
    state.aiShot = chooseAiShot(state.stones, state.currentTeam, {
      difficulty: state.demo ? 'pro' : state.difficulty,
      stonesLeft: state.stonesLeft[state.currentTeam],
      hasHammer: state.hammer === state.currentTeam,
    });
    state.aimAngle = state.aiShot.angle;
    state.curl = state.aiShot.curl;
    state.currentSpeed = state.aiShot.speed;
    state.chargeFraction = weightFractionForSpeed(state.aiShot.speed);
    state.shotLabel = `${TEAMS[state.currentTeam].name}: ${state.aiShot.label}`;
    state.message = state.demo
      ? `${TEAMS[state.currentTeam].name} to throw — ${state.aiShot.label.toLowerCase()}.`
      : `Rivals are lining up: ${state.aiShot.label.toLowerCase()}.`;
    state.phase = 'aiAim';
    state.aiTimer = 1.15;
  } else {
    state.aiShot = null;
    state.curl = 1;
    state.aimAngle = -0.05;
    state.shotLabel = suggestionForPlayer();
    state.message = state.hammer === 0 && state.thrown === state.order.length - 1
      ? 'Last stone, hammer in hand. Make it count.'
      : suggestionForPlayer();
    state.phase = 'aiming';
  }
}

function throwStone(angle, speed, curl) {
  const stone = makeStone(state.currentTeam, SHEET.centerX, SHEET.hackY);
  releaseStone(stone, angle, speed, curl);
  state.stones.push(stone);
  state.activeStone = stone;
  state.phase = 'sliding';
  state.shotLabel = state.aiShot ? state.aiShot.label : 'Stone away — sweepers ready!';
  state.message = state.aiShot
    ? `${TEAMS[state.currentTeam].name} deliver: ${state.aiShot.label.toLowerCase()}.`
    : 'Stone away — brush ahead of it to sweep.';
  sound.ensureStarted();
  sound.release();
}

function finishShot() {
  state.sweep.active = false;
  state.sweepIntensity = 0;
  sound.setRumble(0);
  sound.setSwish(0);
  const removed = [];
  for (const stone of state.stones) {
    if (!stone.inPlay) continue;
    if (stoneOutReason(stone)) {
      stone.inPlay = false;
      removed.push('out of play');
    } else if (hogLineViolation(stone)) {
      stone.inPlay = false;
      removed.push('hog-line violation — stone removed');
    }
  }
  state.thrown++;
  refreshStonesLeft();
  if (state.thrown >= state.order.length) {
    finishEnd();
    return;
  }
  if (removed.length) state.message = `Stone ${removed[0]}.`;
  beginTurn();
  if (removed.length && !isAiTurn()) {
    state.message = `Stone ${removed[0]}. ${suggestionForPlayer()}`;
  }
}

function finishEnd() {
  const result = scoreEnd(state.stones);
  state.counted = result.counted;
  if (!result.blank) state.scores[result.scoringTeam] += result.points;
  state.endScores.push({ team: result.scoringTeam, points: result.points, blank: result.blank });
  state.endSummaryText = describeEndResult(result, TEAMS.map((team) => team.name));
  state.message = state.endSummaryText;
  if (result.points > 0) sound.chime(result.points);
  const matchDone = state.end >= MATCH.ends && state.scores[0] !== state.scores[1];
  if (matchDone) {
    state.winner = state.scores[0] > state.scores[1] ? 0 : 1;
    state.phase = 'matchOver';
    state.message = state.winner === 0
      ? 'You take the match. The button is yours.'
      : 'Rivals take the match. Run it back?';
    return;
  }
  state.nextHammer = hammerAfterEnd(state.hammer, result);
  state.phase = 'endSummary';
  state.summaryTimer = state.demo ? 3.4 : 4.5;
}

function advanceAfterSummary() {
  state.hammer = state.nextHammer;
  state.end++;
  if (state.end > MATCH.ends) {
    state.message = 'Scores level — one extra end decides it.';
  }
  beginEnd();
}

export function startMatch(demo) {
  state.demo = demo;
  state.scores = [0, 0];
  state.endScores = [];
  state.end = 1;
  state.hammer = 0;
  state.winner = -1;
  state.paused = false;
  beginEnd();
  state.message = demo
    ? 'Demo end: both rinks played by the AI skip.'
    : 'You hold the hammer in end one. Draw to the button.';
}

// Would this stone, left alone, finish short of where the skip wants it?
function predictedShortfall(stone, targetY) {
  const ghost = { ...stone };
  for (let i = 0; i < 600 && ghost.moving; i++) stepStone(ghost, 1 / 60, false);
  return ghost.y - targetY;
}

function updateSweeping(dt, input) {
  const stone = state.activeStone;
  state.sweepIntensity = 0;
  state.sweep.active = false;
  if (!stone || state.phase !== 'sliding' || !stone.moving) return null;
  let sweeping = false;
  let brushX = stone.x;
  let brushY = stone.y - 36;

  if (isAiTurn()) {
    const targetY = state.aiShot ? state.aiShot.targetY : SHEET.teeY;
    const shortfall = predictedShortfall(stone, targetY);
    const inSweepZone = stone.y < SHEET.hogLineY + 90 && stone.y > SHEET.teeY - 60;
    sweeping = inSweepZone && (shortfall > 14 || (state.aiShot?.kind === 'takeout' && stone.y > SHEET.teeY + 120));
    state.sweepIntensity = sweeping ? 0.85 : 0;
  } else {
    const wantsSweep = input.pointerDown || input.keyHeld('s');
    const pointer = input.pointer;
    const nearStone = Math.hypot(pointer.x - stone.x, pointer.y - (stone.y - 30)) < 150;
    if (wantsSweep && nearStone) {
      brushX = Math.max(SHEET.centerX - SHEET.halfWidth + 24,
        Math.min(SHEET.centerX + SHEET.halfWidth - 24, pointer.x));
      brushY = Math.min(stone.y - 18, Math.max(stone.y - 78, pointer.y));
      state.sweepIntensity = Math.min(1, 0.45 + input.pointerSpeed / 26);
      sweeping = state.sweepIntensity > 0.3;
    }
  }

  if (sweeping) {
    state.sweep = {
      active: true, x: brushX, y: brushY, team: stone.team, time: state.time,
    };
    state.trailTimer -= dt;
    if (state.trailTimer <= 0) {
      state.trailTimer = 0.045;
      state.brushTrail.push({
        x: brushX, y: brushY, age: 0,
        angle: Math.atan2(stone.vy, stone.vx) + Math.PI / 2,
        strength: 0.55 + state.sweepIntensity * 0.45,
      });
      if (state.brushTrail.length > 220) state.brushTrail.shift();
    }
    sound.setSwish(0.1 + state.sweepIntensity * 0.2);
    return stone;
  }
  sound.setSwish(0);
  return null;
}

function update(dt, input) {
  state.time += dt;
  state.clackCooldown = Math.max(0, state.clackCooldown - dt);
  for (const mark of state.brushTrail) mark.age += dt;
  state.brushTrail = state.brushTrail.filter((mark) => mark.age < 3.4);

  if (state.phase === 'charging') {
    state.chargeFraction += state.chargeDirection * dt * 0.5;
    if (state.chargeFraction >= 1) {
      state.chargeFraction = 1;
      state.chargeDirection = -1;
    } else if (state.chargeFraction <= 0) {
      state.chargeFraction = 0;
      state.chargeDirection = 1;
    }
    state.currentSpeed = speedForWeightFraction(state.chargeFraction);
  }

  if (state.phase === 'aiAim') {
    state.aiTimer -= dt;
    if (state.aiTimer <= 0 && state.aiShot) {
      throwStone(state.aiShot.angle, state.aiShot.speed, state.aiShot.curl);
    }
  }

  if (state.phase === 'sliding') {
    const sweptStone = updateSweeping(dt, input);
    const hardestHit = stepAllStones(state.stones, dt, sweptStone);
    if (hardestHit > 28 && state.clackCooldown <= 0) {
      sound.clack(hardestHit);
      state.clackCooldown = 0.12;
      if (hardestHit > 90) state.message = 'Take-out! Granite on granite.';
    }
    const active = state.activeStone;
    sound.setRumble(active && active.moving ? Math.min(0.42, stoneSpeed(active) / 700) : 0);
    for (const stone of state.stones) {
      if (stone.inPlay && stoneOutReason(stone) && stone !== active) stone.inPlay = false;
    }
    if (!anyStoneMoving(state.stones)) {
      state.phase = 'settling';
      state.settleTimer = 0.55;
    }
  } else if (state.phase === 'settling') {
    state.settleTimer -= dt;
    if (state.settleTimer <= 0) finishShot();
  } else if (state.phase === 'endSummary') {
    state.summaryTimer -= dt;
    if (state.summaryTimer <= 0) advanceAfterSummary();
  }
  input.decayPointerSpeed();
}

function currentTrajectory() {
  if (state.phase !== 'aiming' && state.phase !== 'charging' && state.phase !== 'aiAim') return null;
  return predictTrajectory(SHEET.centerX, SHEET.hackY, state.aimAngle, state.currentSpeed, state.curl);
}

function draw() {
  drawSheet(ctx, iceTexture);
  drawBrushTrail(ctx, state.brushTrail);
  const flight = currentTrajectory();
  if (flight) {
    drawTrajectory(ctx, flight, TEAMS[state.currentTeam].handle);
    // The stone waiting in the hack
    drawStone(ctx, {
      team: state.currentTeam, x: SHEET.centerX, y: SHEET.hackY, rotation: state.curl * 0.5,
    }, false, state.time);
  }
  const countedSet = new Set(state.counted);
  for (const stone of state.stones) {
    if (stone.inPlay) drawStone(ctx, stone, countedSet.has(stone), state.time);
  }
  drawSweepers(ctx, state.sweep);
  drawScoreboard(ctx, state);
  drawShotPanel(ctx, state);
  drawControlsStrip(ctx, state);
  if (state.phase === 'endSummary') drawEndSummary(ctx, state);
  if (state.phase === 'matchOver') drawMatchOver(ctx, state);
  if (state.paused) drawPaused(ctx);
}

const input = attachInput(canvas, {
  onAim(angle) {
    if (state.phase === 'aiming' || state.phase === 'charging') state.aimAngle = angle;
  },
  onPress(pointer) {
    sound.ensureStarted();
    if (state.paused) return;
    if (state.phase === 'aiming' && !isAiTurn()) {
      state.phase = 'charging';
      state.chargeFraction = 0;
      state.chargeDirection = 1;
      state.aimAngle = aimAngleFromPoint(pointer);
    } else if (state.phase === 'endSummary') {
      advanceAfterSummary();
    }
  },
  onRelease() {
    if (state.phase === 'charging' && !isAiTurn()) {
      throwStone(state.aimAngle, state.currentSpeed, state.curl);
    }
  },
  onKeyDown(key, event) {
    sound.ensureStarted();
    if (key === 'a' || key === 'q' || key === 'arrowleft') {
      if (state.phase === 'aiming' || state.phase === 'charging') {
        state.curl = -1;
        state.aimAngle = Math.abs(state.aimAngle) * 1;
      }
    } else if (key === 'd' || key === 'e' || key === 'arrowright') {
      if (state.phase === 'aiming' || state.phase === 'charging') {
        state.curl = 1;
        state.aimAngle = -Math.abs(state.aimAngle);
      }
    } else if (key === ' ') {
      event.preventDefault();
      if (state.phase === 'aiming' && !isAiTurn()) {
        state.phase = 'charging';
        state.chargeFraction = 0;
        state.chargeDirection = 1;
      } else if (state.phase === 'endSummary') {
        advanceAfterSummary();
      }
    } else if (key === 'p') {
      state.paused = !state.paused;
    } else if (key === 'm') {
      const muted = sound.toggleMute();
      document.getElementById('sound-button').textContent = muted ? 'Sound: off' : 'Sound: on';
    } else if (key === 'h') {
      document.getElementById('help').classList.toggle('hidden');
    }
  },
  onKeyUp(key) {
    if (key === ' ' && state.phase === 'charging' && !isAiTurn()) {
      throwStone(state.aimAngle, state.currentSpeed, state.curl);
    }
  },
});

function wireButton(id, handler) {
  document.getElementById(id).addEventListener('click', (event) => {
    event.stopPropagation();
    sound.ensureStarted();
    handler(event.currentTarget);
  });
}

wireButton('new-match-button', () => startMatch(false));
wireButton('demo-button', () => startMatch(true));
wireButton('difficulty-button', (button) => {
  state.difficulty = state.difficulty === 'club' ? 'pro' : 'club';
  button.textContent = `Rivals: ${state.difficulty === 'club' ? 'Club' : 'Pro'}`;
  if (!state.demo) state.message = `Rival skip set to ${state.difficulty}.`;
});
wireButton('speed-button', (button) => {
  state.speedMultiplier = state.speedMultiplier >= 4 ? 1 : state.speedMultiplier * 2;
  button.textContent = `Speed: ${state.speedMultiplier}x`;
});
wireButton('sound-button', (button) => {
  const muted = sound.toggleMute();
  button.textContent = muted ? 'Sound: off' : 'Sound: on';
});
wireButton('help-button', () => {
  document.getElementById('help').classList.toggle('hidden');
});
wireButton('help-close', () => {
  document.getElementById('help').classList.add('hidden');
});

let lastFrame = performance.now();
function frame(now) {
  const rawDt = Math.min(0.033, (now - lastFrame) / 1000);
  lastFrame = now;
  if (!state.paused) update(rawDt * state.speedMultiplier, input);
  draw();
  requestAnimationFrame(frame);
}

startMatch(false);
requestAnimationFrame(frame);
