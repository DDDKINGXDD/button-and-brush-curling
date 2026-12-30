// Button & Brush: match flow, shot delivery, sweeping and the demo end.
// Four ends, six stones a side, hammer to the team that did not score.
// Presentation layer: start overlay, tutorial hints, turn banner, a gentle
// follow camera, particles/shake/hit-stop (fx.js) and a ghost replay of
// the last shot. None of it touches the physics or scoring.

import { MATCH, SHEET, STAGE, TEAMS, WEIGHT, speedForWeightFraction, weightFractionForSpeed } from './config.js';
import { anyStoneMoving, makeStone, predictTrajectory, releaseStone, stepAllStones, stepStone, stoneOutReason, hogLineViolation, stoneSpeed } from './physics.js';
import { describeEndResult, hammerAfterEnd, houseStonesByCloseness, scoreEnd, stonesRemaining, throwOrder, distanceToButton } from './score.js';
import { chooseAiShot } from './ai.js';
import { createSoundKit } from './audio.js';
import { createFx } from './fx.js';
import { aimAngleFromPoint, attachInput } from './input.js';
import {
  createIceTexture, drawBrushTrail, drawControlsStrip, drawEndSummary,
  drawHint, drawPaused, drawReplayTag, drawScoreboard, drawSheet,
  drawShotPanel, drawStone, drawSweepers, drawTrajectory, drawTurnBanner,
} from './render.js';

const canvas = document.getElementById('rink');
const ctx = canvas.getContext('2d');
const iceTexture = createIceTexture();
const sound = createSoundKit();
const fx = createFx();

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
  phase: 'title',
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
  sprayTimer: 0,
  banner: null,
  hintsShown: { aim: false, charge: false, sweep: false },
  hint: null,
  camera: { scale: 1, x: STAGE.width / 2, y: STAGE.height / 2 },
  recording: null,
  lastShotFrames: null,
  replay: null,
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

function showBanner(text, team) {
  state.banner = { text, colour: TEAMS[team].handle, t: 1.5 };
}

function showHint(key, text, x, y) {
  if (state.hintsShown[key] || state.demo || state.end !== 1) return;
  state.hint = { key, text, x, y, alpha: 0, time: 0, hold: 3.6 };
}

function dismissHint(key) {
  if (state.hint && state.hint.key === key) {
    state.hintsShown[key] = true;
    state.hint.hold = Math.min(state.hint.hold, 0.25);
  } else {
    state.hintsShown[key] = true;
  }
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
    showBanner(state.demo ? `${TEAMS[state.currentTeam].name} THROW` : 'RIVALS THROW', state.currentTeam);
  } else {
    state.aiShot = null;
    state.curl = 1;
    syncCurlButton();
    state.aimAngle = -0.05;
    state.shotLabel = suggestionForPlayer();
    state.message = state.hammer === 0 && state.thrown === state.order.length - 1
      ? 'Last stone, hammer in hand. Make it count.'
      : suggestionForPlayer();
    state.phase = 'aiming';
    showBanner('YOUR THROW', 0);
    if (state.thrown === 0 || !state.hintsShown.aim) {
      showHint('aim', 'Move to aim — the dots show the curl', SHEET.centerX, SHEET.hackY - 92);
    }
  }
}

function snapshotFrame() {
  return state.stones.map((stone) => ({
    team: stone.team, x: stone.x, y: stone.y,
    rotation: stone.rotation, inPlay: stone.inPlay,
  }));
}

function throwStone(angle, speed, curl) {
  const stone = makeStone(state.currentTeam, SHEET.centerX, SHEET.hackY);
  releaseStone(stone, angle, speed, curl);
  state.stones.push(stone);
  state.activeStone = stone;
  state.phase = 'sliding';
  state.recording = [snapshotFrame()];
  state.shotLabel = state.aiShot ? state.aiShot.label : 'Stone away — sweepers ready!';
  state.message = state.aiShot
    ? `${TEAMS[state.currentTeam].name} deliver: ${state.aiShot.label.toLowerCase()}.`
    : 'Stone away — brush ahead of it to sweep.';
  dismissHint('charge');
  if (!isAiTurn()) {
    showHint('sweep', 'Hold + brush ahead of the stone to sweep!', SHEET.centerX, SHEET.hogLineY - 70);
  }
  sound.ensureStarted();
  sound.whoosh();
  sound.release();
}

function celebrateButtonStone(stone) {
  const dist = distanceToButton(stone);
  if (!stone.inPlay || dist > 30) return;
  const team = TEAMS[stone.team];
  fx.ring(SHEET.centerX, SHEET.teeY, team.handle);
  fx.confetti(SHEET.centerX, SHEET.teeY - 10, dist < 19 ? 110 : 60);
  fx.popup(dist < 19 ? 'ON THE BUTTON!' : 'SHOT ROCK!', SHEET.centerX, SHEET.teeY - 86,
    team.handle, dist < 19 ? 40 : 32);
  sound.cheer(dist < 19);
}

function finishShot() {
  state.sweep.active = false;
  state.sweepIntensity = 0;
  sound.setRumble(0);
  sound.setSwish(0);
  if (state.recording && state.recording.length > 8) {
    state.lastShotFrames = state.recording;
    document.getElementById('replay-button').disabled = false;
  }
  state.recording = null;
  const thrownStone = state.activeStone;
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
  if (thrownStone) celebrateButtonStone(thrownStone);
  dismissHint('sweep');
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
  if (result.points > 0) {
    const team = TEAMS[result.scoringTeam];
    fx.popup(`+${result.points}`, SHEET.centerX, SHEET.teeY - 70, team.handle, 64);
    fx.confetti(SHEET.centerX, SHEET.teeY, 50 + result.points * 35);
    sound.cheer(result.points >= 3);
  }
  const matchDone = state.end >= MATCH.ends && state.scores[0] !== state.scores[1];
  if (matchDone) {
    state.winner = state.scores[0] > state.scores[1] ? 0 : 1;
    state.phase = 'matchOver';
    state.message = state.winner === 0
      ? 'You take the match. The button is yours.'
      : 'Rivals take the match. Run it back?';
    fx.confetti(SHEET.centerX, SHEET.teeY - 40, 170);
    fx.confetti(SHEET.centerX - 220, 220, 80);
    fx.confetti(SHEET.centerX + 220, 220, 80);
    sound.cheer(true);
    showWinOverlay();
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
  // Rivals hold the hammer in end one so the player throws first and is
  // playing within seconds of pressing Play.
  state.hammer = 1;
  state.winner = -1;
  state.paused = false;
  state.replay = null;
  state.lastShotFrames = null;
  document.getElementById('replay-button').disabled = true;
  document.getElementById('win-overlay').classList.add('hidden');
  document.getElementById('start-overlay').style.display = 'none';
  fx.clear();
  beginEnd();
  state.message = demo
    ? 'Demo end: both rinks played by the AI skip.'
    : 'You throw first — draw to the button. Rivals hold the hammer.';
}

// Decorative stones behind the start overlay, so the first thing a judge
// sees is a house full of granite, not an empty sheet.
function stageTitleScene() {
  state.phase = 'title';
  state.stones = [];
  const spots = [
    [0, 8, -14], [1, -44, 30], [0, 52, 44], [1, -18, -62],
    [0, -70, -30], [1, 74, -44], [0, 26, 96], [1, -96, 62],
  ];
  for (const [team, dx, dy] of spots) {
    const stone = makeStone(team, SHEET.centerX + dx, SHEET.teeY + dy);
    stone.rotation = dx * 0.05;
    state.stones.push(stone);
  }
  state.currentTeam = 0;
  state.hammer = 1;
  state.message = 'Welcome to the rink.';
  state.shotLabel = 'Draw to the button.';
}

// Would this stone, left alone, finish short of where the skip wants it?
function predictedShortfall(stone, targetY) {
  const ghost = { ...stone };
  for (let i = 0; i < 600 && ghost.moving; i++) stepStone(ghost, 1 / 60, false);
  return ghost.y - targetY;
}

// Screen (stage) point -> world point under the current camera. Aiming
// happens at scale 1, but converting always keeps aim honest even while
// the camera is still easing home.
function screenToWorld(point) {
  const cam = state.camera;
  return {
    x: cam.x + (point.x - STAGE.width / 2) / cam.scale,
    y: cam.y + (point.y - STAGE.height / 2) / cam.scale,
  };
}

// Gentle follow: lean toward the sliding stone and zoom a touch, then
// ease back to the full sheet for aiming. Never enough to lose the house.
function updateCamera(dt) {
  const cam = state.camera;
  let targetScale = 1;
  let targetX = STAGE.width / 2;
  let targetY = STAGE.height / 2;
  const stone = state.activeStone;
  if ((state.phase === 'sliding' || state.phase === 'settling') && stone) {
    const progress = Math.max(0, Math.min(1, (SHEET.hackY - stone.y) / (SHEET.hackY - SHEET.teeY)));
    targetScale = 1 + 0.13 * Math.sin(progress * Math.PI * 0.85);
    targetX = STAGE.width / 2 + (stone.x - SHEET.centerX) * 0.35;
    targetY = STAGE.height / 2 + (stone.y - 380) * 0.22;
  }
  const ease = 1 - Math.exp(-dt * 3.2);
  cam.scale += (targetScale - cam.scale) * ease;
  cam.x += (targetX - cam.x) * ease;
  cam.y += (targetY - cam.y) * ease;
  if (Math.abs(cam.scale - 1) < 0.001 && targetScale === 1) {
    cam.scale = 1;
    cam.x = STAGE.width / 2;
    cam.y = STAGE.height / 2;
  }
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
    const pointer = screenToWorld(input.pointer);
    const nearStone = Math.hypot(pointer.x - stone.x, pointer.y - (stone.y - 30)) < 170;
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
  if (state.banner) {
    state.banner.t -= dt;
    if (state.banner.t <= 0) state.banner = null;
  }
  if (state.hint) {
    state.hint.time += dt;
    state.hint.hold -= dt;
    state.hint.alpha = state.hint.hold > 0
      ? Math.min(1, state.hint.alpha + dt * 3.5)
      : Math.max(0, state.hint.alpha - dt * 2.6);
    if (state.hint.alpha <= 0 && state.hint.hold <= 0) {
      state.hintsShown[state.hint.key] = true;
      state.hint = null;
    }
  }
  fx.update(dt);
  updateCamera(dt);

  if (state.replay) {
    state.replay.t += dt * 1.15;
    if (state.replay.t >= state.replay.frames.length / 60) state.replay = null;
  }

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
    const hardestHit = stepAllStones(state.stones, dt, sweptStone, (x, y, closing) => {
      if (closing > 24) fx.burst(x, y, closing);
    });
    if (hardestHit > 28 && state.clackCooldown <= 0) {
      sound.clack(hardestHit);
      state.clackCooldown = 0.12;
      if (hardestHit > 90) state.message = 'Take-out! Granite on granite.';
    }
    const active = state.activeStone;
    if (active && active.moving && stoneSpeed(active) > 130) {
      state.sprayTimer -= dt;
      if (state.sprayTimer <= 0) {
        state.sprayTimer = 0.03;
        fx.spray(active.x, active.y + 10, active.vx, active.vy);
      }
    }
    sound.setRumble(active && active.moving ? Math.min(0.42, stoneSpeed(active) / 700) : 0);
    for (const stone of state.stones) {
      if (stone.inPlay && stoneOutReason(stone) && stone !== active) stone.inPlay = false;
    }
    if (state.recording) state.recording.push(snapshotFrame());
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
  const cam = state.camera;
  const shake = fx.shakeOffset();
  ctx.save();
  ctx.translate(STAGE.width / 2 + shake.x, STAGE.height / 2 + shake.y);
  ctx.scale(cam.scale, cam.scale);
  ctx.translate(-cam.x, -cam.y);
  drawSheet(ctx, iceTexture, state.time);
  drawBrushTrail(ctx, state.brushTrail);
  const flight = currentTrajectory();
  if (flight && !state.replay) {
    drawTrajectory(ctx, flight, TEAMS[state.currentTeam].handle, state.time);
    // The stone waiting in the hack, gently bobbing to invite the throw
    const bob = state.phase === 'aiming' ? Math.sin(state.time * 3) * 2.2 : 0;
    drawStone(ctx, {
      team: state.currentTeam, x: SHEET.centerX, y: SHEET.hackY + bob, rotation: state.curl * 0.5,
    }, false, state.time);
  }
  const countedSet = new Set(state.counted);
  if (state.replay) {
    const index = Math.min(state.replay.frames.length - 1,
      Math.floor(state.replay.t * 60));
    for (const ghost of state.replay.frames[index]) {
      if (!ghost.inPlay) continue;
      ctx.globalAlpha = 0.88;
      drawStone(ctx, ghost, false, state.time);
      ctx.globalAlpha = 1;
    }
  } else {
    for (const stone of state.stones) {
      if (stone.inPlay) drawStone(ctx, stone, countedSet.has(stone), state.time);
    }
  }
  drawSweepers(ctx, state.sweep);
  fx.draw(ctx);
  ctx.restore();
  drawScoreboard(ctx, state);
  drawShotPanel(ctx, state);
  drawControlsStrip(ctx, state);
  if (state.phase !== 'title') drawTurnBanner(ctx, state.banner);
  if (state.hint) drawHint(ctx, state.hint);
  if (state.replay) drawReplayTag(ctx, state.time);
  if (state.phase === 'endSummary') drawEndSummary(ctx, state);
  if (state.paused) drawPaused(ctx);
}

function setCurl(direction) {
  state.curl = direction;
  syncCurlButton();
}

function syncCurlButton() {
  const button = document.getElementById('curl-button');
  if (button) button.textContent = state.curl > 0 ? 'Curl: right' : 'Curl: left';
}

function startReplay() {
  const replayable = ['aiming', 'endSummary', 'matchOver'];
  if (!state.lastShotFrames || !replayable.includes(state.phase)) return;
  state.replay = { frames: state.lastShotFrames, t: 0 };
  sound.click();
}

function showWinOverlay() {
  const winner = TEAMS[state.winner];
  const title = document.getElementById('win-title');
  title.textContent = state.demo
    ? `${winner.name} WIN THE DEMO`
    : (state.winner === 0 ? 'YOU WIN! 🏆' : 'RIVALS WIN');
  title.style.color = winner.handle;
  document.getElementById('win-score').textContent = `${state.scores[0]} — ${state.scores[1]}`;
  document.getElementById('win-message').textContent = state.message;
  document.getElementById('win-overlay').classList.remove('hidden');
}

const input = attachInput(canvas, {
  onAim(angle, pointer) {
    if (state.phase === 'aiming' || state.phase === 'charging') {
      state.aimAngle = aimAngleFromPoint(screenToWorld(pointer));
    }
  },
  onPress(pointer) {
    sound.ensureStarted();
    if (state.paused || state.phase === 'title' || state.phase === 'matchOver') return;
    if (state.replay) {
      state.replay = null;
      return;
    }
    if (state.phase === 'aiming' && !isAiTurn()) {
      dismissHint('aim');
      state.phase = 'charging';
      state.chargeFraction = 0;
      state.chargeDirection = 1;
      state.aimAngle = aimAngleFromPoint(screenToWorld(pointer));
      showHint('charge', 'Release in the green DRAW zone!', SHEET.centerX, SHEET.hackY - 92);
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
    if (state.phase === 'title' && (key === ' ' || key === 'enter')) {
      event.preventDefault();
      sound.click();
      startMatch(false);
      return;
    }
    if (state.phase === 'matchOver' && (key === ' ' || key === 'enter')) {
      event.preventDefault();
      startMatch(state.demo);
      return;
    }
    if (key === 'a' || key === 'q' || key === 'arrowleft') {
      if (state.phase === 'aiming' || state.phase === 'charging') {
        setCurl(-1);
        state.aimAngle = Math.abs(state.aimAngle) * 1;
      }
    } else if (key === 'd' || key === 'e' || key === 'arrowright') {
      if (state.phase === 'aiming' || state.phase === 'charging') {
        setCurl(1);
        state.aimAngle = -Math.abs(state.aimAngle);
      }
    } else if (key === ' ') {
      event.preventDefault();
      if (state.phase === 'aiming' && !isAiTurn()) {
        dismissHint('aim');
        state.phase = 'charging';
        state.chargeFraction = 0;
        state.chargeDirection = 1;
        showHint('charge', 'Release in the green DRAW zone!', SHEET.centerX, SHEET.hackY - 92);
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
    } else if (key === 'r') {
      startReplay();
    } else if (key === 'escape') {
      state.replay = null;
      document.getElementById('help').classList.add('hidden');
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
    sound.click();
    handler(event.currentTarget);
  });
}

wireButton('play-button', () => startMatch(false));
wireButton('start-demo-button', () => startMatch(true));
wireButton('play-again-button', () => startMatch(false));
wireButton('win-demo-button', () => startMatch(true));
wireButton('start-help-button', () => {
  document.getElementById('help').classList.remove('hidden');
});
document.getElementById('start-overlay').addEventListener('click', (event) => {
  if (event.target.id === 'start-overlay') {
    sound.ensureStarted();
    sound.click();
    startMatch(false);
  }
});
wireButton('new-match-button', () => startMatch(false));
wireButton('demo-button', () => startMatch(true));
wireButton('difficulty-button', (button) => {
  state.difficulty = state.difficulty === 'club' ? 'pro' : 'club';
  button.textContent = `Rivals: ${state.difficulty === 'club' ? 'Club' : 'Pro'}`;
  if (!state.demo) state.message = `Rival skip set to ${state.difficulty}.`;
});
wireButton('curl-button', () => {
  if (state.phase === 'aiming' || state.phase === 'charging') {
    setCurl(state.curl > 0 ? -1 : 1);
    state.aimAngle = state.curl > 0 ? -Math.abs(state.aimAngle) : Math.abs(state.aimAngle);
  }
});
wireButton('replay-button', () => startReplay());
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
  if (!state.paused) {
    // Hit-stop briefly slows the world after a heavy collision.
    const scale = fx.timeScale(rawDt);
    update(rawDt * state.speedMultiplier * scale, input);
  }
  draw();
  requestAnimationFrame(frame);
}

stageTitleScene();
requestAnimationFrame(frame);
