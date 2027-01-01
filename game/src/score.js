// End scoring, hammer rotation and shot counting, kept pure so the rules
// can be checked without a browser.

import { MATCH, SHEET, STONE_RADIUS } from './config.js';

export function distanceToButton(stone) {
  return Math.hypot(stone.x - SHEET.centerX, stone.y - SHEET.teeY);
}

export function stoneInHouse(stone) {
  return stone.inPlay && distanceToButton(stone) <= SHEET.houseRadius + STONE_RADIUS;
}

// Stones in the house, closest to the button first.
export function houseStonesByCloseness(stones) {
  return stones
    .filter(stoneInHouse)
    .map((stone) => ({ stone, distance: distanceToButton(stone) }))
    .sort((a, b) => a.distance - b.distance);
}

// Only one team scores in an end: a point for each of its stones that sits
// closer than the other team's best. No stones in the house is a blank end.
export function scoreEnd(stones) {
  const ranked = houseStonesByCloseness(stones);
  if (ranked.length === 0) {
    return { scoringTeam: -1, points: 0, counted: [], blank: true };
  }
  const scoringTeam = ranked[0].stone.team;
  const counted = [];
  for (const entry of ranked) {
    if (entry.stone.team !== scoringTeam) break;
    counted.push(entry.stone);
  }
  return { scoringTeam, points: counted.length, counted, blank: false };
}

// The hammer (last stone) passes to the team that did not score. A blank
// end keeps the hammer where it is, which is why teams blank on purpose.
export function hammerAfterEnd(currentHammer, endResult) {
  if (endResult.blank) return currentHammer;
  return 1 - endResult.scoringTeam;
}

// Throw order for an end: the team without the hammer throws first, so the
// hammer team always delivers the last stone.
export function throwOrder(hammerTeam) {
  const order = [];
  const first = 1 - hammerTeam;
  for (let i = 0; i < MATCH.stonesPerTeam; i++) {
    order.push(first, hammerTeam);
  }
  return order;
}

export function stonesRemaining(order, thrownCount, teamIndex) {
  let left = 0;
  for (let i = thrownCount; i < order.length; i++) {
    if (order[i] === teamIndex) left++;
  }
  return left;
}

export function matchWinner(scores, endsPlayed) {
  if (endsPlayed < MATCH.ends) return -1;
  if (scores[0] === scores[1]) return -1;
  return scores[0] > scores[1] ? 0 : 1;
}

// The score as it stands right now, mid-end: who is counting and by how
// much. This is what the live pill over the house shows after every
// stone, so nobody has to wait for the end summary to know who is winning.
export function projectedScore(stones) {
  const result = scoreEnd(stones);
  const ranked = houseStonesByCloseness(stones);
  return {
    ...result,
    leader: result.scoringTeam,
    shotRock: ranked.length ? ranked[0].stone : null,
    shotDistance: ranked.length ? ranked[0].distance : Infinity,
  };
}

// Grade a finished shot for the call-out popup. Pure and deliberately
// generous early: a counting stone always feels like a win, a take-out
// that flips the count is the biggest pop on the sheet.
// context: { before, after } projectedScore snapshots, removedRivals:
// rival stones knocked out of play, thrownStone, removed: thrown stone
// was taken off (hog line / out of play).
export function gradeShot(context) {
  const { before, after, thrownStone, removedRivals = 0, removed = false } = context;
  const team = thrownStone.team;
  if (removed) {
    return { grade: 'removed', label: 'STONE REMOVED', points: 0 };
  }
  const flipped = before.leader !== -1 && before.leader !== team && after.leader === team;
  const dist = distanceToButton(thrownStone);
  const counting = after.counted.includes(thrownStone);
  if (removedRivals > 0 && (flipped || after.leader === team)) {
    return { grade: 'takeout', label: removedRivals > 1 ? 'DOUBLE TAKE-OUT!' : 'TAKE-OUT!', points: after.points };
  }
  if (dist <= 19 && thrownStone.inPlay) {
    return { grade: 'button', label: 'ON THE BUTTON!', points: after.points };
  }
  if (counting && after.points >= 3) {
    return { grade: 'big', label: `COUNTING ${after.points}!`, points: after.points };
  }
  if (counting) {
    return { grade: 'counting', label: after.points > 1 ? `COUNTING ${after.points}` : 'SHOT ROCK!', points: after.points };
  }
  if (removedRivals > 0) {
    return { grade: 'takeout', label: 'TAKE-OUT!', points: after.points };
  }
  if (thrownStone.inPlay && thrownStone.y > SHEET.teeY + SHEET.houseRadius
    && thrownStone.y < SHEET.hogLineY && Math.abs(thrownStone.x - SHEET.centerX) < 110) {
    return { grade: 'guard', label: 'GUARD SET', points: 0 };
  }
  if (stoneInHouse(thrownStone)) {
    return { grade: 'house', label: 'IN THE HOUSE', points: 0 };
  }
  return { grade: 'miss', label: 'THROUGH THE HOUSE', points: 0 };
}

export function describeEndResult(endResult, teamNames) {
  if (endResult.blank) return 'Blank end — no score, hammer stays put.';
  const noun = endResult.points === 1 ? 'point' : 'points';
  return `${teamNames[endResult.scoringTeam]} score ${endResult.points} ${noun}.`;
}
