// Keyboard and mouse stick. Arrow keys / WASD fly, Shift and Ctrl work the
// throttle, and holding the mouse turns it into a stick around screen centre.

export function createInput(canvas) {
  const keys = new Set();
  const input = {
    pitch: 0, roll: 0, throttle: 0,
    pressed: new Set(), mouseStick: null,
  };
  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!e.repeat) input.pressed.add(e.code);
    keys.add(e.code);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  canvas.addEventListener('pointerdown', (e) => {
    input.mouseStick = { x: e.clientX, y: e.clientY };
  });
  window.addEventListener('pointermove', (e) => {
    if (input.mouseStick) input.mouseStick = { x: e.clientX, y: e.clientY, held: true };
  });
  window.addEventListener('pointerup', () => { input.mouseStick = null; });

  input.poll = function poll() {
    let pitch = 0, roll = 0, throttle = 0;
    if (keys.has('ArrowUp') || keys.has('KeyW')) pitch -= 1;   // push: nose down
    if (keys.has('ArrowDown') || keys.has('KeyS')) pitch += 1; // pull: nose up
    if (keys.has('ArrowLeft') || keys.has('KeyA')) roll -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD')) roll += 1;
    if (keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('PageUp')) throttle += 1;
    if (keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('PageDown')) throttle -= 1;
    if (input.mouseStick && input.mouseStick.held) {
      roll += Math.max(-1, Math.min(1, (input.mouseStick.x / window.innerWidth - 0.5) * 2.6));
      pitch += Math.max(-1, Math.min(1, (input.mouseStick.y / window.innerHeight - 0.5) * 2.6));
    }
    input.pitch = Math.max(-1, Math.min(1, pitch));
    input.roll = Math.max(-1, Math.min(1, roll));
    input.throttle = throttle;
    const pressed = new Set(input.pressed);
    input.pressed.clear();
    return pressed;
  };
  return input;
}
