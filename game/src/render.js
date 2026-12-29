// All drawing: the pebbled sheet, house, stones, sweepers, brush trails,
// scoreboard and weight meter. Canvas only, no image assets.

import { SHEET, STAGE, STONE_RADIUS, TEAMS, WEIGHT, weightFractionForSpeed, weightZoneLabel } from './config.js';

const INK = '#10233b';
const PANEL = 'rgba(13, 32, 54, 0.92)';
const PANEL_EDGE = 'rgba(148, 197, 255, 0.35)';
const PAPER = '#f4f8ff';
const MUTED = '#a9c2dd';

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h) {
  roundRect(ctx, x, y, w, h, 18);
  ctx.fillStyle = PANEL;
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 2;
  ctx.stroke();
}

function text(ctx, value, x, y, size, colour, align = 'left', weight = '700') {
  ctx.fillStyle = colour;
  ctx.font = `${weight} ${size}px "Trebuchet MS", "Segoe UI", sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(value, x, y);
}

function wrapText(ctx, value, x, y, maxWidth, lineHeight, size, colour, align = 'left') {
  ctx.font = `600 ${size}px "Trebuchet MS", "Segoe UI", sans-serif`;
  const words = String(value).split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = trial;
    }
  }
  if (line) lines.push(line);
  lines.forEach((entry, i) => text(ctx, entry, x, y + i * lineHeight, size, colour, align, '600'));
  return lines.length;
}

// Pebbled ice, baked once: pale blue base, soft skate lanes and thousands
// of tiny frozen droplets catching the light.
export function createIceTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = SHEET.halfWidth * 2;
  canvas.height = SHEET.bottom - SHEET.top;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
  gradient.addColorStop(0, '#dceefb');
  gradient.addColorStop(0.45, '#cfe6f7');
  gradient.addColorStop(1, '#e6f3fc');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < 26; i++) {
    ctx.fillStyle = `rgba(255,255,255,${0.05 + (i % 5) * 0.012})`;
    const laneX = (i * 53) % canvas.width;
    ctx.fillRect(laneX, 0, 9 + (i % 4) * 5, canvas.height);
  }
  let seed = 1234567;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  for (let i = 0; i < 5200; i++) {
    const x = rand() * canvas.width;
    const y = rand() * canvas.height;
    const r = 0.6 + rand() * 1.5;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.5)' : 'rgba(140,180,215,0.35)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  return canvas;
}

export function drawHouse(ctx) {
  const cx = SHEET.centerX;
  const cy = SHEET.teeY;
  const rings = [
    [SHEET.houseRadius, '#2f6fb4'],
    [84, '#f7fbff'],
    [48, '#d64541'],
    [19, '#f7fbff'],
  ];
  for (const [radius, colour] of rings) {
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = colour;
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(cx, cy, SHEET.houseRadius, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(16,35,59,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 5, 0, Math.PI * 2);
  ctx.fillStyle = '#2f6fb4';
  ctx.fill();
}

export function drawSheet(ctx, iceTexture) {
  // Rink surround: dark boards and a walkway with character.
  const surround = ctx.createLinearGradient(0, 0, STAGE.width, STAGE.height);
  surround.addColorStop(0, '#16283f');
  surround.addColorStop(0.5, '#1d3552');
  surround.addColorStop(1, '#122136');
  ctx.fillStyle = surround;
  ctx.fillRect(0, 0, STAGE.width, STAGE.height);
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  for (let x = 0; x < STAGE.width; x += 64) ctx.fillRect(x, 0, 2, STAGE.height);

  const left = SHEET.centerX - SHEET.halfWidth;
  const width = SHEET.halfWidth * 2;
  // Boards
  roundRect(ctx, left - 16, SHEET.top - 16, width + 32, SHEET.bottom - SHEET.top + 32, 22);
  ctx.fillStyle = '#5a3d24';
  ctx.fill();
  roundRect(ctx, left - 9, SHEET.top - 9, width + 18, SHEET.bottom - SHEET.top + 18, 16);
  ctx.fillStyle = '#8a6238';
  ctx.fill();
  // Ice
  ctx.save();
  roundRect(ctx, left, SHEET.top, width, SHEET.bottom - SHEET.top, 10);
  ctx.clip();
  ctx.drawImage(iceTexture, left, SHEET.top);
  // Free guard zone tint between hog line and house.
  ctx.fillStyle = 'rgba(87,182,169,0.10)';
  ctx.fillRect(left, SHEET.teeY + SHEET.houseRadius, width,
    SHEET.hogLineY - (SHEET.teeY + SHEET.houseRadius));
  drawHouse(ctx);
  // Lines
  ctx.strokeStyle = 'rgba(47,111,180,0.65)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(SHEET.centerX, SHEET.top);
  ctx.lineTo(SHEET.centerX, SHEET.bottom);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(left, SHEET.teeY);
  ctx.lineTo(left + width, SHEET.teeY);
  ctx.stroke();
  ctx.strokeStyle = '#d64541';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(left, SHEET.hogLineY);
  ctx.lineTo(left + width, SHEET.hogLineY);
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(left, SHEET.backLineY);
  ctx.lineTo(left + width, SHEET.backLineY);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(left, SHEET.nearHogLineY);
  ctx.lineTo(left + width, SHEET.nearHogLineY);
  ctx.stroke();
  // Hack: the foothold the delivery starts from.
  ctx.fillStyle = '#33475f';
  roundRect(ctx, SHEET.centerX - 34, SHEET.hackY + 14, 68, 12, 5);
  ctx.fill();
  ctx.fillStyle = '#f4f8ff';
  ctx.fillRect(SHEET.centerX - 3, SHEET.hackY + 14, 6, 12);
  text(ctx, 'HOG LINE', left + 8, SHEET.hogLineY - 16, 13, 'rgba(16,35,59,0.55)', 'left', '800');
  text(ctx, 'BACK LINE', left + 8, SHEET.backLineY + 16, 13, 'rgba(16,35,59,0.55)', 'left', '800');
  ctx.restore();
  roundRect(ctx, left, SHEET.top, width, SHEET.bottom - SHEET.top, 10);
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 2;
  ctx.stroke();
}

export function drawBrushTrail(ctx, trail) {
  for (const mark of trail) {
    const fade = Math.max(0, 1 - mark.age / 3.2);
    if (fade <= 0) continue;
    ctx.save();
    ctx.translate(mark.x, mark.y);
    ctx.rotate(mark.angle);
    ctx.fillStyle = `rgba(86,168,216,${0.5 * fade * mark.strength})`;
    roundRect(ctx, -21, -8, 42, 16, 8);
    ctx.fill();
    ctx.fillStyle = `rgba(255,255,255,${0.55 * fade * mark.strength})`;
    roundRect(ctx, -17, -5, 34, 10, 5);
    ctx.fill();
    ctx.strokeStyle = `rgba(52,120,175,${0.65 * fade * mark.strength})`;
    ctx.lineWidth = 1.4;
    for (let i = -14; i <= 14; i += 5) {
      ctx.beginPath();
      ctx.moveTo(i, -6);
      ctx.lineTo(i + 3, 6);
      ctx.stroke();
    }
    ctx.restore();
  }
}

export function drawStone(ctx, stone, highlighted, time) {
  const team = TEAMS[stone.team];
  ctx.save();
  ctx.translate(stone.x, stone.y);
  // Soft shadow
  ctx.beginPath();
  ctx.ellipse(3, 6, STONE_RADIUS + 2, STONE_RADIUS * 0.82, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(16,35,59,0.30)';
  ctx.fill();
  // Granite body
  const granite = ctx.createRadialGradient(-6, -7, 3, 0, 0, STONE_RADIUS + 2);
  granite.addColorStop(0, '#c9d2da');
  granite.addColorStop(0.55, '#8d9aa6');
  granite.addColorStop(1, '#5d6b78');
  ctx.beginPath();
  ctx.arc(0, 0, STONE_RADIUS, 0, Math.PI * 2);
  ctx.fillStyle = granite;
  ctx.fill();
  ctx.strokeStyle = 'rgba(16,35,59,0.55)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // Running band in team colour
  ctx.beginPath();
  ctx.arc(0, 0, STONE_RADIUS - 3.5, 0, Math.PI * 2);
  ctx.strokeStyle = team.band;
  ctx.lineWidth = 3.4;
  ctx.stroke();
  // Speckles
  ctx.fillStyle = 'rgba(40,55,70,0.5)';
  for (let i = 0; i < 7; i++) {
    const a = stone.rotation + i * 2.4;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * 10, Math.sin(a) * 10, 1.3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Handle: a bar across the top with a round or diamond grip, so the two
  // teams differ by shape as well as colour.
  ctx.rotate(stone.rotation);
  ctx.fillStyle = team.handleDark;
  roundRect(ctx, -12, -3.4, 24, 6.8, 3.4);
  ctx.fill();
  ctx.fillStyle = team.handle;
  roundRect(ctx, -12, -4.6, 24, 5.4, 2.7);
  ctx.fill();
  ctx.beginPath();
  if (team.shape === 'round') {
    ctx.arc(0, 0, 6.4, 0, Math.PI * 2);
  } else {
    ctx.moveTo(0, -7.6);
    ctx.lineTo(6.4, 0);
    ctx.lineTo(0, 7.6);
    ctx.lineTo(-6.4, 0);
    ctx.closePath();
  }
  ctx.fillStyle = team.handle;
  ctx.fill();
  ctx.strokeStyle = team.handleDark;
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-2, -2.4, 2, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fill();
  ctx.restore();
  if (highlighted) {
    const pulse = 3 + Math.sin(time * 5) * 1.6;
    ctx.beginPath();
    ctx.arc(stone.x, stone.y, STONE_RADIUS + 7 + pulse, 0, Math.PI * 2);
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 3.4;
    ctx.stroke();
  }
}

// Two sweepers working the brush ahead of a sliding stone.
export function drawSweepers(ctx, sweep) {
  if (!sweep || !sweep.active) return;
  const team = TEAMS[sweep.team];
  const bob = Math.sin(sweep.time * 16) * 3;
  for (const side of [-1, 1]) {
    const x = sweep.x + side * 34;
    const y = sweep.y + 16 + (side > 0 ? bob : -bob);
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.ellipse(2, 8, 15, 10, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(16,35,59,0.28)';
    ctx.fill();
    // Body leaning into the brush
    ctx.rotate(side * 0.35);
    roundRect(ctx, -10, -14, 20, 30, 9);
    ctx.fillStyle = team.handleDark;
    ctx.fill();
    roundRect(ctx, -10, -14, 20, 13, 6);
    ctx.fillStyle = team.handle;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, -19, 8, 0, Math.PI * 2);
    ctx.fillStyle = '#e8b98d';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, -21, 8, Math.PI, Math.PI * 2);
    ctx.fillStyle = team.handleDark;
    ctx.fill();
    ctx.restore();
    // Brush shaft down to the ice ahead of the stone
    ctx.strokeStyle = '#6b4a2a';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(x, y - 4);
    ctx.lineTo(sweep.x + side * 7, sweep.y - 4);
    ctx.stroke();
  }
  // Brush head
  ctx.save();
  ctx.translate(sweep.x, sweep.y - 6);
  ctx.rotate(Math.sin(sweep.time * 16) * 0.14);
  roundRect(ctx, -21, -6, 42, 12, 5);
  ctx.fillStyle = '#e4572e';
  ctx.fill();
  ctx.fillStyle = '#ffd9c9';
  for (let i = -18; i <= 18; i += 5) ctx.fillRect(i, 3, 2.6, 6);
  ctx.restore();
}

export function drawTrajectory(ctx, flight, colour) {
  if (!flight) return;
  flight.points.forEach((point, i) => {
    const fade = 1 - i / Math.max(1, flight.points.length);
    ctx.beginPath();
    ctx.arc(point.x, point.y, 4.6, 0, Math.PI * 2);
    ctx.fillStyle = colour;
    ctx.globalAlpha = 0.25 + fade * 0.7;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(16,35,59,0.5)';
    ctx.lineWidth = 1;
    ctx.stroke();
  });
  ctx.beginPath();
  ctx.arc(flight.restX, flight.restY, STONE_RADIUS, 0, Math.PI * 2);
  ctx.strokeStyle = colour;
  ctx.lineWidth = 2.6;
  ctx.setLineDash([5, 5]);
  ctx.stroke();
  ctx.setLineDash([]);
}

// A little hammer badge drawn, not typed, so it reads at thumbnail size.
export function drawHammerBadge(ctx, x, y, scale) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.rotate(-0.6);
  ctx.fillStyle = '#c98a4b';
  roundRect(ctx, -2.4, -2, 4.8, 22, 2.4);
  ctx.fill();
  ctx.fillStyle = '#e8eef4';
  roundRect(ctx, -11, -11, 22, 10, 3);
  ctx.fill();
  ctx.strokeStyle = 'rgba(16,35,59,0.5)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();
}

export function drawScoreboard(ctx, state) {
  panel(ctx, 24, 24, 404, 560);
  text(ctx, 'BUTTON & BRUSH', 226, 62, 35, PAPER, 'center', '900');
  text(ctx, 'a four-end curling match', 226, 92, 16, MUTED, 'center', '600');

  const endLabel = state.end > 4 ? 'EXTRA END' : `END ${state.end} OF 4`;
  roundRect(ctx, 96, 112, 260, 46, 12);
  ctx.fillStyle = '#f2a81d';
  ctx.fill();
  text(ctx, endLabel, 226, 136, 27, INK, 'center', '900');

  TEAMS.forEach((team, i) => {
    const y = 196 + i * 118;
    const active = state.currentTeam === i && state.phase !== 'endSummary' && state.phase !== 'matchOver';
    roundRect(ctx, 48, y - 44, 356, 100, 14);
    ctx.fillStyle = active ? 'rgba(255,210,63,0.16)' : 'rgba(255,255,255,0.05)';
    ctx.fill();
    ctx.strokeStyle = active ? '#ffd23f' : 'rgba(255,255,255,0.12)';
    ctx.lineWidth = active ? 2.6 : 1.4;
    ctx.stroke();
    // Team chip with the handle shape
    ctx.beginPath();
    ctx.arc(88, y + 4, 21, 0, Math.PI * 2);
    ctx.fillStyle = '#8d9aa6';
    ctx.fill();
    ctx.beginPath();
    if (team.shape === 'round') ctx.arc(88, y + 4, 10, 0, Math.PI * 2);
    else {
      ctx.moveTo(88, y - 8);
      ctx.lineTo(98, y + 4);
      ctx.lineTo(88, y + 16);
      ctx.lineTo(78, y + 4);
      ctx.closePath();
    }
    ctx.fillStyle = team.handle;
    ctx.fill();
    text(ctx, team.name, 124, y - 12, 27, PAPER, 'left', '900');
    if (state.hammer === i) {
      drawHammerBadge(ctx, 252, y - 14, 1.05);
      text(ctx, 'HAMMER', 272, y - 12, 17, '#ffd23f', 'left', '900');
    }
    text(ctx, String(state.scores[i]), 372, y + 2, 58, PAPER, 'center', '900');
    // Stones still to throw, as pips
    for (let s = 0; s < 6; s++) {
      ctx.beginPath();
      ctx.arc(132 + s * 26, y + 30, 9, 0, Math.PI * 2);
      ctx.fillStyle = s < state.stonesLeft[i] ? team.handle : 'rgba(255,255,255,0.14)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(16,35,59,0.6)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  });

  // Ends won so far, in the sport's own scoreboard spirit
  text(ctx, 'ENDS', 52, 448, 15, MUTED, 'left', '800');
  state.endScores.forEach((entry, i) => {
    const x = 116 + i * 62;
    roundRect(ctx, x, 428, 52, 40, 9);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fill();
    const label = entry.blank ? '0–0' : entry.team === 0 ? `${entry.points}–0` : `0–${entry.points}`;
    text(ctx, label, x + 26, 449, 17, PAPER, 'center', '800');
  });

  text(ctx, state.demo ? 'DEMO END — AI vs AI' : `RIVALS: ${state.difficulty.toUpperCase()}`,
    52, 502, 16, '#7fd1c0', 'left', '800');
  wrapText(ctx, state.message, 52, 534, 350, 24, 19, PAPER);
}

export function drawShotPanel(ctx, state) {
  panel(ctx, 852, 24, 404, 560);
  const thrower = TEAMS[state.currentTeam];
  text(ctx, 'THE SHOT', 1054, 60, 24, MUTED, 'center', '900');
  text(ctx, state.phase === 'sliding' ? `${thrower.name} — SLIDING` : `${thrower.name} TO THROW`,
    1054, 96, 27, thrower.handle, 'center', '900');
  wrapText(ctx, state.shotLabel, 1054, 130, 350, 24, 19, PAPER, 'center');

  // Weight meter with labelled zones
  const meterX = 1010;
  const meterTop = 200;
  const meterHeight = 230;
  const meterWidth = 64;
  text(ctx, 'WEIGHT', meterX + meterWidth / 2, meterTop - 22, 17, MUTED, 'center', '900');
  let zoneBottom = meterTop + meterHeight;
  for (const zone of WEIGHT.zones) {
    const topFraction = weightFractionForSpeed(zone.upTo);
    const zoneTop = meterTop + meterHeight * (1 - topFraction);
    ctx.fillStyle = zone.colour;
    ctx.globalAlpha = 0.82;
    ctx.fillRect(meterX, zoneTop, meterWidth, zoneBottom - zoneTop);
    ctx.globalAlpha = 1;
    text(ctx, zone.label, meterX + meterWidth + 14, (zoneTop + zoneBottom) / 2, 17, PAPER, 'left', '800');
    zoneBottom = zoneTop;
  }
  roundRect(ctx, meterX, meterTop, meterWidth, meterHeight, 10);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
  const markerY = meterTop + meterHeight * (1 - state.chargeFraction);
  ctx.beginPath();
  ctx.moveTo(meterX - 16, markerY);
  ctx.lineTo(meterX - 2, markerY - 9);
  ctx.lineTo(meterX - 2, markerY + 9);
  ctx.closePath();
  ctx.fillStyle = '#ffd23f';
  ctx.fill();
  ctx.fillRect(meterX, markerY - 2, meterWidth, 4);
  text(ctx, weightZoneLabel(state.currentSpeed), meterX + meterWidth / 2,
    meterTop + meterHeight + 26, 20, '#ffd23f', 'center', '900');

  // Curl direction
  const curlY = 500;
  text(ctx, 'CURL', 930, curlY, 16, MUTED, 'left', '900');
  const arrow = state.curl > 0 ? '— bends right →' : '← bends left —';
  text(ctx, arrow, 1010, curlY, 19, PAPER, 'left', '800');
  text(ctx, state.curl > 0 ? 'OUT-TURN' : 'IN-TURN', 930, curlY + 28, 15, MUTED, 'left', '700');
  text(ctx, 'A / D to change turn', 1010, curlY + 28, 15, MUTED, 'left', '600');

  if (state.phase === 'sliding') {
    text(ctx, 'SWEEPING', 930, curlY + 62, 16, MUTED, 'left', '900');
    roundRect(ctx, 1050, curlY + 52, 150, 18, 9);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fill();
    roundRect(ctx, 1050, curlY + 52, 150 * Math.min(1, state.sweepIntensity), 18, 9);
    ctx.fillStyle = '#57b6a9';
    ctx.fill();
  }
}

export function drawControlsStrip(ctx, state) {
  panel(ctx, 24, 600, 404, 96);
  const lines = state.phase === 'sliding'
    ? ['Hold mouse or S and brush ahead', 'of the stone to sweep it farther', 'and straighten its line.']
    : ['Mouse aims · hold mouse or Space', 'to set weight, release to throw.', 'A/D curl · H help · P pause · M mute'];
  lines.forEach((line, i) => text(ctx, line, 48, 628 + i * 26, 17, PAPER, 'left', '600'));
  panel(ctx, 852, 600, 404, 96);
  text(ctx, 'Last stone wins ends.', 876, 628, 18, '#ffd23f', 'left', '800');
  text(ctx, 'Guard your shot rock, take out', 876, 654, 17, PAPER, 'left', '600');
  text(ctx, 'theirs, draw to the button.', 876, 680, 17, PAPER, 'left', '600');
}

export function drawEndSummary(ctx, state) {
  ctx.fillStyle = 'rgba(10, 24, 42, 0.55)';
  ctx.fillRect(428, 0, 424, STAGE.height);
  panel(ctx, 452, 238, 376, 252);
  text(ctx, state.end > 4 ? 'EXTRA END' : `END ${state.end} COMPLETE`, 640, 282, 30, PAPER, 'center', '900');
  wrapText(ctx, state.endSummaryText, 640, 330, 320, 30, 23, '#ffd23f', 'center');
  text(ctx, `${TEAMS[0].name}  ${state.scores[0]} — ${state.scores[1]}  ${TEAMS[1].name}`,
    640, 402, 34, PAPER, 'center', '900');
  if (state.nextHammer >= 0) {
    drawHammerBadge(ctx, 548, 448, 1.1);
    text(ctx, `Hammer: ${TEAMS[state.nextHammer].name}`, 660, 448, 21, PAPER, 'center', '800');
  }
}

export function drawMatchOver(ctx, state) {
  ctx.fillStyle = 'rgba(10, 24, 42, 0.62)';
  ctx.fillRect(0, 0, STAGE.width, STAGE.height);
  panel(ctx, 390, 196, 500, 330);
  const winner = TEAMS[state.winner];
  text(ctx, 'MATCH RESULT', 640, 248, 24, MUTED, 'center', '900');
  text(ctx, `${winner.name} WIN`, 640, 306, 52, winner.handle, 'center', '900');
  text(ctx, `${state.scores[0]} — ${state.scores[1]}`, 640, 372, 64, PAPER, 'center', '900');
  wrapText(ctx, state.message, 640, 432, 420, 28, 20, PAPER, 'center');
  text(ctx, 'Press New match to play again', 640, 492, 18, MUTED, 'center', '700');
}

export function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(10, 24, 42, 0.55)';
  ctx.fillRect(0, 0, STAGE.width, STAGE.height);
  text(ctx, 'PAUSED', 640, 340, 54, PAPER, 'center', '900');
  text(ctx, 'Press P to resume', 640, 392, 22, MUTED, 'center', '700');
}
