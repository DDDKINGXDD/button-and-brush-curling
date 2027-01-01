// All drawing: the pebbled sheet, house, stones, sweepers, brush trails,
// scoreboard and weight meter. Canvas only, no image assets.

import {
  PERFECT_WEIGHT, SHEET, STAGE, STONE_RADIUS, TEAMS, WEIGHT,
  endDifficulty, isPerfectWeight, weightFractionForSpeed, weightZoneLabel,
} from './config.js';

const INK = '#10233b';
const PANEL_EDGE = 'rgba(148, 197, 255, 0.35)';
const PAPER = '#f4f8ff';
const MUTED = '#a9c2dd';
const FONT = '"Avenir Next", "Trebuchet MS", "Segoe UI", system-ui, sans-serif';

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
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  const gradient = ctx.createLinearGradient(x, y, x, y + h);
  gradient.addColorStop(0, 'rgba(22, 48, 78, 0.96)');
  gradient.addColorStop(1, 'rgba(10, 26, 46, 0.96)');
  roundRect(ctx, x, y, w, h, 18);
  ctx.fillStyle = gradient;
  ctx.fill();
  ctx.restore();
  roundRect(ctx, x, y, w, h, 18);
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 2;
  ctx.stroke();
  // Hairline of light along the top edge, like arena glass.
  ctx.beginPath();
  ctx.moveTo(x + 20, y + 1.5);
  ctx.lineTo(x + w - 20, y + 1.5);
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

function text(ctx, value, x, y, size, colour, align = 'left', weight = '700') {
  ctx.fillStyle = colour;
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(value, x, y);
}

function wrapText(ctx, value, x, y, maxWidth, lineHeight, size, colour, align = 'left') {
  ctx.font = `600 ${size}px ${FONT}`;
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
  // Soft shadow under the painted house, as if lit from the rafters.
  ctx.beginPath();
  ctx.ellipse(cx + 4, cy + 9, SHEET.houseRadius + 5, SHEET.houseRadius * 0.97, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(70, 110, 150, 0.20)';
  ctx.fill();
  for (const [radius, colour] of rings) {
    const gloss = ctx.createRadialGradient(cx - radius * 0.35, cy - radius * 0.4, radius * 0.1, cx, cy, radius);
    gloss.addColorStop(0, colour);
    gloss.addColorStop(1, colour);
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = gloss;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy, radius - 1, Math.PI * 1.05, Math.PI * 1.55);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 3;
    ctx.stroke();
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

// Deterministic crowd: rows of heads in team colours, bobbing gently.
// Precomputed once so the arena feels alive for almost no per-frame cost.
const CROWD = (() => {
  const dots = [];
  let seed = 987654;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  const colours = ['#f2a81d', '#7c4dff', '#57b6a9', '#d64541', '#e8eef4', '#7fb2dd'];
  for (let row = 0; row < 3; row++) {
    for (let x = 14; x < STAGE.width; x += 26) {
      dots.push({
        x: x + rand() * 10, y: 8 + row * 11 + rand() * 4,
        r: 3.4 + rand() * 1.8, colour: colours[Math.floor(rand() * colours.length)],
        phase: rand() * Math.PI * 2,
      });
      dots.push({
        x: x + rand() * 10, y: STAGE.height - 30 + row * 11 + rand() * 4,
        r: 3.4 + rand() * 1.8, colour: colours[Math.floor(rand() * colours.length)],
        phase: rand() * Math.PI * 2,
      });
    }
  }
  return dots;
})();

function drawCrowd(ctx, time, excitement = 0) {
  for (const dot of CROWD) {
    // A big shot gets the whole arena bouncing; calm ice, gentle bob.
    const bob = Math.sin(time * (2.2 + excitement * 5) + dot.phase)
      * (1.6 + excitement * 4.5);
    ctx.beginPath();
    ctx.arc(dot.x, dot.y + bob, dot.r, 0, Math.PI * 2);
    ctx.fillStyle = dot.colour;
    ctx.globalAlpha = 0.55;
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// Bunting flags strung across the top and bottom of the arena.
function drawBunting(ctx, time) {
  const colours = ['#f2a81d', '#57b6a9', '#d64541', '#7c4dff', '#f7fbff'];
  for (const baseY of [2, STAGE.height - 4]) {
    const flip = baseY < STAGE.height / 2 ? 1 : -1;
    for (let i = 0; i < 40; i++) {
      const x = 16 + i * 32;
      const sway = Math.sin(time * 1.8 + i * 0.7) * 2;
      ctx.beginPath();
      ctx.moveTo(x, baseY);
      ctx.lineTo(x + 20, baseY);
      ctx.lineTo(x + 10 + sway, baseY + flip * 15);
      ctx.closePath();
      ctx.fillStyle = colours[i % colours.length];
      ctx.globalAlpha = 0.8;
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

// Sponsor-style vertical banners in the gaps beside the sheet.
function drawSideBanners(ctx) {
  const banners = [
    { x: 441, label: 'BUTTON & BRUSH', colour: '#f2a81d' },
    { x: 839, label: 'DRAW TO THE BUTTON', colour: '#57b6a9' },
  ];
  for (const banner of banners) {
    roundRect(ctx, banner.x - 11, 120, 22, 480, 10);
    ctx.fillStyle = 'rgba(13,32,54,0.9)';
    ctx.fill();
    ctx.strokeStyle = banner.colour;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.save();
    ctx.translate(banner.x, 360);
    ctx.rotate(-Math.PI / 2);
    text(ctx, banner.label, 0, 1, 15, banner.colour, 'center', '900');
    ctx.restore();
  }
}

// Twinkling sparkles baked at fixed spots on the ice.
const SPARKLES = (() => {
  const points = [];
  let seed = 24680;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  for (let i = 0; i < 90; i++) {
    points.push({
      x: SHEET.centerX - SHEET.halfWidth + rand() * SHEET.halfWidth * 2,
      y: SHEET.top + rand() * (SHEET.bottom - SHEET.top),
      phase: rand() * Math.PI * 2,
    });
  }
  return points;
})();

export function drawSheet(ctx, iceTexture, time = 0, excitement = 0) {
  // Rink surround: dark boards and a walkway with character.
  const surround = ctx.createLinearGradient(0, 0, STAGE.width, STAGE.height);
  surround.addColorStop(0, '#16283f');
  surround.addColorStop(0.5, '#1d3552');
  surround.addColorStop(1, '#122136');
  ctx.fillStyle = surround;
  ctx.fillRect(0, 0, STAGE.width, STAGE.height);
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  for (let x = 0; x < STAGE.width; x += 64) ctx.fillRect(x, 0, 2, STAGE.height);
  drawCrowd(ctx, time, excitement);
  drawBunting(ctx, time);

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
  // The house breathes: a soft halo that swells when the crowd is up,
  // so the target always reads as the place where points live.
  const halo = 0.10 + excitement * 0.22 + Math.sin(time * 2.4) * 0.03;
  const haloGrad = ctx.createRadialGradient(
    SHEET.centerX, SHEET.teeY, SHEET.houseRadius * 0.7,
    SHEET.centerX, SHEET.teeY, SHEET.houseRadius * 1.45);
  haloGrad.addColorStop(0, `rgba(255,210,63,${halo})`);
  haloGrad.addColorStop(1, 'rgba(255,210,63,0)');
  ctx.beginPath();
  ctx.arc(SHEET.centerX, SHEET.teeY, SHEET.houseRadius * 1.45, 0, Math.PI * 2);
  ctx.fillStyle = haloGrad;
  ctx.fill();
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
  // Arena-light sheen sweeping slowly across the ice, plus twinkles.
  const sheenX = left + ((time * 26) % (width + 340)) - 170;
  const sheen = ctx.createLinearGradient(sheenX - 110, SHEET.top, sheenX + 110, SHEET.bottom);
  sheen.addColorStop(0, 'rgba(255,255,255,0)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0.13)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(left, SHEET.top, width, SHEET.bottom - SHEET.top);
  for (const sparkle of SPARKLES) {
    const twinkle = 0.5 + 0.5 * Math.sin(time * 2.6 + sparkle.phase);
    if (twinkle < 0.72) continue;
    ctx.globalAlpha = (twinkle - 0.72) * 2.4;
    ctx.fillStyle = '#ffffff';
    const r = 2.6;
    ctx.beginPath();
    ctx.moveTo(sparkle.x, sparkle.y - r);
    ctx.lineTo(sparkle.x + r * 0.4, sparkle.y);
    ctx.lineTo(sparkle.x, sparkle.y + r);
    ctx.lineTo(sparkle.x - r * 0.4, sparkle.y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  roundRect(ctx, left, SHEET.top, width, SHEET.bottom - SHEET.top, 10);
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 2;
  ctx.stroke();
  drawSideBanners(ctx);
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
  // Glossy crescent on the granite shoulder.
  ctx.save();
  ctx.translate(stone.x, stone.y);
  ctx.beginPath();
  ctx.arc(0, 0, STONE_RADIUS - 2.5, Math.PI * 1.08, Math.PI * 1.52);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.stroke();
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

export function drawTrajectory(ctx, flight, colour, time = 0) {
  if (!flight) return;
  flight.points.forEach((point, i) => {
    const fade = 1 - i / Math.max(1, flight.points.length);
    // A pulse of bigger dots runs down the line toward the house.
    const pulse = 1 + 0.45 * Math.max(0, Math.sin(time * 7 - i * 0.85));
    ctx.beginPath();
    ctx.arc(point.x, point.y, 4.6 * pulse, 0, Math.PI * 2);
    ctx.fillStyle = colour;
    ctx.globalAlpha = 0.25 + fade * 0.7;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(16,35,59,0.5)';
    ctx.lineWidth = 1;
    ctx.stroke();
  });
  // Ghost of where the stone comes to rest, colour-coded by outcome so
  // weight mistakes are visible before the throw, not after it.
  const restDist = Math.hypot(flight.restX - SHEET.centerX, flight.restY - SHEET.teeY);
  let outcome;
  let outcomeColour;
  if (flight.restY > SHEET.hogLineY) {
    outcome = 'TOO LIGHT!';
    outcomeColour = '#e4572e';
  } else if (restDist <= SHEET.houseRadius + STONE_RADIUS) {
    outcome = restDist <= 30 ? 'ON THE BUTTON!' : 'IN THE HOUSE';
    outcomeColour = '#57b64f';
  } else if (flight.restY < SHEET.backLineY) {
    outcome = 'THROUGH!';
    outcomeColour = '#e4572e';
  } else {
    outcome = 'GUARD';
    outcomeColour = '#57b6a9';
  }
  ctx.save();
  ctx.globalAlpha = 0.45;
  ctx.beginPath();
  ctx.arc(flight.restX, flight.restY, STONE_RADIUS, 0, Math.PI * 2);
  ctx.fillStyle = '#dfe9f2';
  ctx.fill();
  ctx.restore();
  const pulse = 2 + Math.sin(time * 6) * 1.4;
  ctx.beginPath();
  ctx.arc(flight.restX, flight.restY, STONE_RADIUS + 3 + pulse, 0, Math.PI * 2);
  ctx.strokeStyle = outcomeColour;
  ctx.lineWidth = 3.2;
  ctx.setLineDash([6, 5]);
  ctx.stroke();
  ctx.setLineDash([]);
  // Outcome tag riding beside the ghost.
  ctx.font = `900 15px ${FONT}`;
  const tagWidth = ctx.measureText(outcome).width + 22;
  const tagX = Math.max(SHEET.centerX - SHEET.halfWidth + 4,
    Math.min(SHEET.centerX + SHEET.halfWidth - tagWidth - 4, flight.restX - tagWidth / 2));
  const tagY = Math.max(SHEET.top + 16, flight.restY - STONE_RADIUS - 20);
  roundRect(ctx, tagX, tagY - 13, tagWidth, 26, 13);
  ctx.fillStyle = outcomeColour;
  ctx.fill();
  ctx.strokeStyle = 'rgba(16,35,59,0.6)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  text(ctx, outcome, tagX + tagWidth / 2, tagY + 1, 15, '#ffffff', 'center', '900');
}

// Expanding target rings on the button while the player aims: the goal
// literally pulses, no rulebook required.
export function drawTargetPulse(ctx, time) {
  for (let i = 0; i < 3; i++) {
    const phase = ((time * 0.55 + i / 3) % 1);
    ctx.beginPath();
    ctx.arc(SHEET.centerX, SHEET.teeY, 14 + phase * 52, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255,210,63,${(1 - phase) * 0.75})`;
    ctx.lineWidth = 3.4 - phase * 2;
    ctx.stroke();
  }
  const star = 7 + Math.sin(time * 5) * 1.6;
  ctx.beginPath();
  ctx.moveTo(SHEET.centerX, SHEET.teeY - star);
  ctx.quadraticCurveTo(SHEET.centerX, SHEET.teeY, SHEET.centerX + star, SHEET.teeY);
  ctx.quadraticCurveTo(SHEET.centerX, SHEET.teeY, SHEET.centerX, SHEET.teeY + star);
  ctx.quadraticCurveTo(SHEET.centerX, SHEET.teeY, SHEET.centerX - star, SHEET.teeY);
  ctx.quadraticCurveTo(SHEET.centerX, SHEET.teeY, SHEET.centerX, SHEET.teeY - star);
  ctx.fillStyle = '#ffd23f';
  ctx.fill();
}

// Numbered badges on the stones that are counting right now, with a
// crown on shot rock. Scoring stops being a rule and becomes a picture.
export function drawCountingBadges(ctx, counted, time) {
  counted.forEach((stone, i) => {
    const bob = Math.sin(time * 4 + i) * 1.6;
    const bx = stone.x + STONE_RADIUS - 2;
    const by = stone.y - STONE_RADIUS + 2 + bob;
    ctx.beginPath();
    ctx.arc(bx, by, 11, 0, Math.PI * 2);
    ctx.fillStyle = '#ffd23f';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.stroke();
    text(ctx, String(i + 1), bx, by + 1, 14, INK, 'center', '900');
    if (i === 0) {
      // Little crown over shot rock.
      const cy = stone.y - STONE_RADIUS - 13 + bob;
      ctx.beginPath();
      ctx.moveTo(stone.x - 11, cy + 6);
      ctx.lineTo(stone.x - 11, cy - 4);
      ctx.lineTo(stone.x - 5, cy + 1);
      ctx.lineTo(stone.x, cy - 8);
      ctx.lineTo(stone.x + 5, cy + 1);
      ctx.lineTo(stone.x + 11, cy - 4);
      ctx.lineTo(stone.x + 11, cy + 6);
      ctx.closePath();
      ctx.fillStyle = '#ffd23f';
      ctx.fill();
      ctx.strokeStyle = 'rgba(16,35,59,0.7)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  });
}

// The live score pill under the house: who is counting, by how much,
// and what to do about it. Pops when the count changes.
export function drawLiveScore(ctx, state) {
  if (state.phase === 'title' || state.phase === 'matchOver') return;
  const projected = state.projected;
  if (!projected) return;
  let label;
  let colour;
  if (projected.blank) {
    label = 'HOUSE EMPTY — DRAW IN!';
    colour = '#57b6a9';
  } else if (projected.leader === 0) {
    label = `YOU +${projected.points} COUNTING — GUARD IT!`;
    colour = TEAMS[0].handle;
  } else {
    label = `RIVALS +${projected.points} — TAKE IT OUT!`;
    colour = TEAMS[1].handle;
  }
  if (state.demo && !projected.blank) {
    label = `${TEAMS[projected.leader].name} COUNTING +${projected.points}`;
  }
  const pop = 1 + Math.max(0, state.livePulse || 0) * 0.16;
  ctx.save();
  ctx.translate(SHEET.centerX, SHEET.teeY + SHEET.houseRadius + 30);
  ctx.scale(pop, pop);
  ctx.font = `900 19px ${FONT}`;
  const width = ctx.measureText(label).width + 44;
  ctx.shadowColor = 'rgba(0,0,0,0.4)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 4;
  roundRect(ctx, -width / 2, -19, width, 38, 19);
  ctx.fillStyle = colour;
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(16,35,59,0.65)';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  text(ctx, label, 0, 1, 19, projected.leader === 1 ? '#ffffff' : INK, 'center', '900');
  ctx.restore();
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

  const endLabel = state.end > 4
    ? 'EXTRA END — WINNER TAKES IT'
    : `END ${state.end} OF 4 · ${endDifficulty(state.end).label}`;
  roundRect(ctx, 66, 112, 320, 46, 12);
  ctx.fillStyle = '#f2a81d';
  ctx.fill();
  text(ctx, endLabel, 226, 136, endLabel.length > 22 ? 21 : 25, INK, 'center', '900');
  // End progress pips: how much match is left, at a glance.
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.arc(196 + i * 20, 168, 6, 0, Math.PI * 2);
    ctx.fillStyle = i < state.end - 1 ? '#ffd23f'
      : i === state.end - 1 ? '#ffffff' : 'rgba(255,255,255,0.25)';
    ctx.fill();
  }

  TEAMS.forEach((team, i) => {
    const y = 220 + i * 118;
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
    // Stones still to throw, as little stones with handles
    for (let s = 0; s < 6; s++) {
      const px = 132 + s * 26;
      const py = y + 30;
      const remaining = s < state.stonesLeft[i];
      ctx.beginPath();
      ctx.arc(px, py + 1.5, 9.5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(px, py, 9.5, 0, Math.PI * 2);
      ctx.fillStyle = remaining ? '#9fb0bf' : 'rgba(255,255,255,0.10)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(16,35,59,0.6)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      if (remaining) {
        ctx.beginPath();
        if (team.shape === 'round') ctx.arc(px, py, 4.4, 0, Math.PI * 2);
        else {
          ctx.moveTo(px, py - 5.4);
          ctx.lineTo(px + 4.4, py);
          ctx.lineTo(px, py + 5.4);
          ctx.lineTo(px - 4.4, py);
          ctx.closePath();
        }
        ctx.fillStyle = team.handle;
        ctx.fill();
      }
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

  // Who is winning the match, in words, plus any hot streak.
  const diff = state.scores[0] - state.scores[1];
  const leadLabel = state.phase === 'title' ? 'FIRST LEAD TAKES THE CROWD'
    : diff === 0 ? 'MATCH LEVEL — NEXT POINT IS HUGE'
      : diff > 0 ? `YOU LEAD BY ${diff}` : `RIVALS LEAD BY ${-diff}`;
  text(ctx, leadLabel, 52, 482, 17, diff > 0 ? '#ffd23f' : diff < 0 ? '#c4a8ff' : PAPER, 'left', '900');
  if (state.streak >= 2 && !state.demo) {
    text(ctx, `🔥 ON FIRE x${state.streak}`, 376, 482, 17, '#ff9a3d', 'right', '900');
  }
  text(ctx, state.demo ? 'DEMO END — AI vs AI' : `RIVALS: ${state.difficulty.toUpperCase()} · ${endDifficulty(state.end).label}`,
    52, 510, 15, '#7fd1c0', 'left', '800');
  wrapText(ctx, state.message, 52, 538, 350, 23, 18, PAPER);
}

export function drawShotPanel(ctx, state) {
  panel(ctx, 852, 24, 404, 560);
  const thrower = TEAMS[state.currentTeam];
  text(ctx, 'THE SHOT', 1054, 60, 24, MUTED, 'center', '900');
  text(ctx, state.phase === 'sliding' ? `${thrower.name} — SLIDING` : `${thrower.name} TO THROW`,
    1054, 96, 27, thrower.handle, 'center', '900');
  wrapText(ctx, state.shotLabel, 1054, 128, 350, 24, 19, PAPER, 'center');
  // Live count, repeated big beside the meter for anyone watching the
  // right-hand panel instead of the house.
  if (state.projected && state.phase !== 'title') {
    const p = state.projected;
    const countLabel = p.blank ? 'COUNTING: NOBODY YET'
      : `COUNTING: ${TEAMS[p.leader].name} +${p.points}`;
    text(ctx, countLabel, 1054, 168, 20,
      p.blank ? MUTED : TEAMS[p.leader].handle, 'center', '900');
  }

  // Weight meter with labelled zones
  const meterX = 1010;
  const meterTop = 224;
  const meterHeight = 200;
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
  // Perfect-weight band glowing inside DRAW: release here, get the ding.
  const perfectTop = meterTop + meterHeight * (1 - weightFractionForSpeed(PERFECT_WEIGHT.high));
  const perfectBottom = meterTop + meterHeight * (1 - weightFractionForSpeed(PERFECT_WEIGHT.low));
  const glow = 0.55 + Math.sin(state.time * 6) * 0.3;
  ctx.fillStyle = `rgba(255,210,63,${glow})`;
  ctx.fillRect(meterX - 3, perfectTop, meterWidth + 6, perfectBottom - perfectTop);
  text(ctx, '★ PERFECT', meterX - 12, (perfectTop + perfectBottom) / 2, 15, '#ffd23f', 'right', '900');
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
  const inPerfect = isPerfectWeight(state.currentSpeed)
    && state.phase === 'charging';
  ctx.fillStyle = inPerfect ? '#ffffff' : '#ffd23f';
  ctx.fill();
  ctx.fillRect(meterX, markerY - (inPerfect ? 3.5 : 2), meterWidth, inPerfect ? 7 : 4);
  text(ctx, inPerfect ? '★ PERFECT — RELEASE!' : weightZoneLabel(state.currentSpeed),
    meterX + meterWidth / 2, meterTop + meterHeight + 26,
    inPerfect ? 21 : 20, inPerfect ? '#ffd23f' : '#ffd23f', 'center', '900');

  // Curl direction
  const curlY = 500;
  text(ctx, 'CURL', 930, curlY, 16, MUTED, 'left', '900');
  const arrow = state.curl > 0 ? '— bends right →' : '← bends left —';
  text(ctx, arrow, 1010, curlY, 19, PAPER, 'left', '800');
  text(ctx, state.curl > 0 ? 'OUT-TURN' : 'IN-TURN', 930, curlY + 28, 15, MUTED, 'left', '700');
  text(ctx, 'A / D to change turn', 1042, curlY + 28, 15, MUTED, 'left', '600');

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
    ? ['Hold anywhere (or S) to sweep:', 'the stone runs farther and', 'its line straightens. Brush hard!']
    : ['Aim · hold to charge · release', 'in the ★ PERFECT band to throw.', 'A/D curl · H help · P pause · M mute'];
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

// "YOUR THROW" / "RIVALS THROW" banner that slides in over the sheet at
// the start of each turn and fades away. banner.t counts down from 1.5.
export function drawTurnBanner(ctx, banner) {
  if (!banner || banner.t <= 0) return;
  const age = 1.5 - banner.t;
  const slide = age < 0.22 ? (age / 0.22) : 1;
  const alpha = banner.t < 0.4 ? banner.t / 0.4 : 1;
  const y = 96 - (1 - slide) * 46;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 4;
  roundRect(ctx, 640 - 168, y - 27, 336, 54, 27);
  ctx.fillStyle = banner.colour;
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(16,35,59,0.65)';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  text(ctx, banner.text, 640, y + 1, 27, INK, 'center', '900');
  ctx.restore();
}

// Floating tutorial hint pill with a little pointer tail.
export function drawHint(ctx, hint) {
  if (!hint || hint.alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, hint.alpha);
  ctx.font = `800 19px ${FONT}`;
  const width = ctx.measureText(hint.text).width + 38;
  const x = Math.max(448, Math.min(832 - width, hint.x - width / 2));
  const bob = Math.sin(hint.time * 3.2) * 3;
  const y = hint.y + bob;
  ctx.shadowColor = 'rgba(0,0,0,0.4)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 4;
  roundRect(ctx, x, y - 21, width, 42, 21);
  ctx.fillStyle = '#fff7dd';
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = '#f2a81d';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(hint.x - 9, y + 20);
  ctx.lineTo(hint.x + 9, y + 20);
  ctx.lineTo(hint.x, y + 33);
  ctx.closePath();
  ctx.fillStyle = '#fff7dd';
  ctx.fill();
  text(ctx, hint.text, x + width / 2, y + 1, 19, INK, 'center', '800');
  ctx.restore();
}

export function drawReplayTag(ctx, time) {
  const blink = 0.65 + 0.35 * Math.sin(time * 5);
  ctx.save();
  ctx.globalAlpha = blink;
  roundRect(ctx, 640 - 92, 52, 184, 38, 19);
  ctx.fillStyle = 'rgba(214,69,65,0.92)';
  ctx.fill();
  text(ctx, '● REPLAY', 640, 72, 20, '#ffffff', 'center', '900');
  ctx.restore();
}

export function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(10, 24, 42, 0.55)';
  ctx.fillRect(0, 0, STAGE.width, STAGE.height);
  text(ctx, 'PAUSED', 640, 340, 54, PAPER, 'center', '900');
  text(ctx, 'Press P to resume', 640, 392, 22, MUTED, 'center', '700');
}
