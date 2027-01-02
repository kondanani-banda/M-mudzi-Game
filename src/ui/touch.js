// Small pure input helpers shared by the canvas controller and tests.
// Keeping them separate from main.js lets gesture rules be checked in Node
// without a WebGL context or a DOM.

export const isRoadType = (type) => type === 'road' || type === 'bridge';

// While the player is placing or erasing, one-finger/drag belongs to the map
// editor rather than to MapControls' camera gesture.
export const needsPaintLock = (ui) => Boolean(ui.placing || ui.removing || ui.moving);

// On touch screens, big or expensive buildings need a preview tap before they
// are placed; roads and desktop clicks commit immediately.
export function placementTap(ui, tile, { touch = false, road = false } = {}) {
  if (!tile) return null;
  if (!touch || road) return 'confirm';
  const armed = ui.placeConfirm && ui.previewTile
    && ui.previewTile.x === tile.x && ui.previewTile.z === tile.z;
  return armed ? 'confirm' : 'preview';
}

export function isTwoFingerCancel(press) {
  return Boolean(press && press.multi && !press.moved && press.durationMs < 400);
}

// One finger pans, two fingers pinch-zoom / twist-rotate on touch screens.
export const cameraTouches = (THREE) => ({
  ONE: THREE.TOUCH.PAN,
  TWO: THREE.TOUCH.DOLLY_ROTATE,
});

// Distinguishes real finger touch from mouse/pen on hybrid Windows devices.
export function isTouchPointerEvent(e, fallbackTouch = false) {
  return e?.pointerType ? e.pointerType === 'touch' : Boolean(fallbackTouch);
}

// Interprets desktop mouse wheel, tilt/thumb wheels, and Windows precision touchpad gestures.
export function classifyWheel(e = {}) {
  const scale = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1;
  const dx = (Number(e.deltaX) || 0) * scale;
  const dy = (Number(e.deltaY) || 0) * scale;
  if (e.ctrlKey) return { mode: 'zoom', dx, dy };
  if (e.shiftKey) return { mode: 'rotate', delta: dx || dy };
  if (e.altKey || Math.abs(dx) > 0) return { mode: 'pan', dx, dy };
  return { mode: 'zoom', dx, dy };
}
