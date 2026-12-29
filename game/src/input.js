// Keyboard and mouse: aim with the pointer, hold to set weight, release to
// throw, then brush ahead of the sliding stone to sweep.

import { SHEET, STAGE } from './config.js';

export function stagePointFromEvent(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (STAGE.width / rect.width),
    y: (event.clientY - rect.top) * (STAGE.height / rect.height),
  };
}

// Aim angle from the hack toward the pointer, clamped to sane deliveries.
export function aimAngleFromPoint(point) {
  const dx = point.x - SHEET.centerX;
  const dy = SHEET.hackY - Math.min(point.y, SHEET.hackY - 60);
  const angle = Math.atan2(dx, Math.max(60, dy));
  return Math.max(-0.16, Math.min(0.16, angle));
}

export function attachInput(canvas, handlers) {
  const keys = new Set();
  let pointer = { x: SHEET.centerX, y: SHEET.teeY };
  let pointerDown = false;
  let lastPointer = { ...pointer };
  let pointerSpeed = 0;

  canvas.addEventListener('pointermove', (event) => {
    const next = stagePointFromEvent(canvas, event);
    pointerSpeed = Math.hypot(next.x - lastPointer.x, next.y - lastPointer.y);
    lastPointer = next;
    pointer = next;
    handlers.onAim(aimAngleFromPoint(pointer), pointer);
  });

  canvas.addEventListener('pointerdown', (event) => {
    canvas.setPointerCapture(event.pointerId);
    pointer = stagePointFromEvent(canvas, event);
    pointerDown = true;
    handlers.onPress(pointer);
  });

  const release = (event) => {
    if (!pointerDown) return;
    pointerDown = false;
    handlers.onRelease(stagePointFromEvent(canvas, event));
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    keys.add(event.key.toLowerCase());
    handlers.onKeyDown(event.key.toLowerCase(), event);
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(event.key.toLowerCase());
    handlers.onKeyUp(event.key.toLowerCase(), event);
  });

  return {
    get pointer() { return pointer; },
    get pointerDown() { return pointerDown; },
    get pointerSpeed() { return pointerSpeed; },
    keyHeld(name) { return keys.has(name); },
    decayPointerSpeed() { pointerSpeed *= 0.6; },
  };
}
