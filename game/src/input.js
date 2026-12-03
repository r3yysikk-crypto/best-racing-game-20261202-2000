// Keyboard + pointer input: a set of held keys, cleared on blur so nothing
// ever gets stuck. event.code is used (layout independent).
export function createInput() {
  const keys = new Set();
  let pointer = { x: 0, y: 0, down: false };
  let confirmPressed = false;
  let pausePressed = false;
  let mutePressed = false;
  let restartPressed = false;

  function onKeyDown(e) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys.add(e.code);
    if (e.code === 'Enter' || e.code === 'Space') confirmPressed = true;
    if (e.code === 'KeyP' || e.code === 'Escape') pausePressed = true;
    if (e.code === 'KeyM') mutePressed = true;
    if (e.code === 'KeyR') restartPressed = true;
  }
  function onKeyUp(e) {
    keys.delete(e.code);
  }
  function onBlur() {
    keys.clear();
    pointer.down = false;
  }

  return {
    keys,
    get pointer() {
      return pointer;
    },
    setPointer(p) {
      pointer = p;
    },
    /** Up / W. */
    get up() {
      return keys.has('ArrowUp') || keys.has('KeyW');
    },
    /** Down / S (brake, then reverse). */
    get down() {
      return keys.has('ArrowDown') || keys.has('KeyS');
    },
    /** Left / A. */
    get left() {
      return keys.has('ArrowLeft') || keys.has('KeyA');
    },
    /** Right / D. */
    get right() {
      return keys.has('ArrowRight') || keys.has('KeyD');
    },
    /** Edge-triggered actions, consumed by the game each frame. */
    takeConfirm() {
      const v = confirmPressed;
      confirmPressed = false;
      return v;
    },
    takePause() {
      const v = pausePressed;
      pausePressed = false;
      return v;
    },
    takeMute() {
      const v = mutePressed;
      mutePressed = false;
      return v;
    },
    takeRestart() {
      const v = restartPressed;
      restartPressed = false;
      return v;
    },
    attach(target) {
      target.addEventListener('keydown', onKeyDown);
      target.addEventListener('keyup', onKeyUp);
      target.addEventListener('blur', onBlur);
    },
  };
}
