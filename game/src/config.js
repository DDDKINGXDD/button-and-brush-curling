// Button & Brush: sheet geometry, teams and tuning in one place.
// The sheet is drawn from above on a 1280x720 stage. Length is compressed
// compared with a real rink so the whole end fits one screen, but the
// proportions of the house, lines and stones stay readable.

export const STAGE = { width: 1280, height: 720 };

export const SHEET = {
  centerX: 640,
  halfWidth: 185,
  top: 46,
  bottom: 688,
  teeY: 196,
  houseRadius: 122,
  hogLineY: 438,
  backLineY: 66,
  hackY: 648,
  nearHogLineY: 596,
};

export const STONE_RADIUS = 16;

export const TEAMS = [
  {
    id: 'you',
    name: 'YOU',
    longName: 'Your rink',
    handle: '#f2a81d',
    handleDark: '#b97a0e',
    band: '#ffd97a',
    shape: 'round',
  },
  {
    id: 'rival',
    name: 'RIVALS',
    longName: 'Rival rink',
    handle: '#7c4dff',
    handleDark: '#4e2bb5',
    band: '#c4a8ff',
    shape: 'diamond',
  },
];

export const MATCH = {
  ends: 4,
  stonesPerTeam: 6,
};

// Weight is the release speed in pixels per second. The zones are what the
// meter shows: a guard stops in front of the house, a draw reaches the
// rings, a take-out arrives with enough pace to clear a stone.
export const WEIGHT = {
  min: 150,
  max: 365,
  guard: 188,
  draw: 232,
  takeout: 318,
  zones: [
    { label: 'GUARD', upTo: 202, colour: '#57b6a9' },
    { label: 'DRAW', upTo: 262, colour: '#7fc24f' },
    { label: 'TAKE-OUT', upTo: 365, colour: '#e4572e' },
  ],
};

export const ICE = {
  // Sliding friction as a steady deceleration, and how strongly a turning
  // stone bends sideways. Curl grows as the stone slows, the way a real
  // stone hooks late on its way to the house.
  friction: 58,
  curlStrength: 19,
  sweptFrictionScale: 0.6,
  sweptCurlScale: 0.14,
  restitution: 0.94,
  stopSpeed: 4,
};

// The sweet spot inside DRAW weight: release here and the stone is
// travelling at classic draw pace. The meter glows over this band and a
// release inside it earns a PERFECT WEIGHT call-out, so the first throw
// of a match already has a target worth chasing.
export const PERFECT_WEIGHT = { low: 224, high: 244 };

// Difficulty curve across the four ends. End one is a gentle welcome —
// the rival skip is loose and the player should bank an early lead —
// then the rival tightens up end by end until the decider is a real
// fight. Values scale the AI's aim/speed error; 1 is the old club level.
export const END_DIFFICULTY = [
  { label: 'WARM-UP', aiErrorScale: 2.3 },
  { label: 'SETTLING IN', aiErrorScale: 1.45 },
  { label: 'THE SQUEEZE', aiErrorScale: 1.0 },
  { label: 'THE DECIDER', aiErrorScale: 0.72 },
];

export function endDifficulty(endNumber) {
  const index = Math.max(0, Math.min(END_DIFFICULTY.length - 1, endNumber - 1));
  return END_DIFFICULTY[index];
}

export function isPerfectWeight(speed) {
  return speed >= PERFECT_WEIGHT.low && speed <= PERFECT_WEIGHT.high;
}

export function weightZoneLabel(speed) {
  for (const zone of WEIGHT.zones) {
    if (speed <= zone.upTo) return zone.label;
  }
  return 'TAKE-OUT';
}

export function speedForWeightFraction(fraction) {
  const clamped = Math.max(0, Math.min(1, fraction));
  return WEIGHT.min + clamped * (WEIGHT.max - WEIGHT.min);
}

export function weightFractionForSpeed(speed) {
  return Math.max(0, Math.min(1, (speed - WEIGHT.min) / (WEIGHT.max - WEIGHT.min)));
}
