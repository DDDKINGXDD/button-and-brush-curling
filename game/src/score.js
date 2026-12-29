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

export function describeEndResult(endResult, teamNames) {
  if (endResult.blank) return 'Blank end — no score, hammer stays put.';
  const noun = endResult.points === 1 ? 'point' : 'points';
  return `${teamNames[endResult.scoringTeam]} score ${endResult.points} ${noun}.`;
}
