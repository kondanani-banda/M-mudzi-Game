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
