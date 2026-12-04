export function createInputController(canvas, handlers) {
  const keys = new Set();

  function getMovementState() {
    return {
      thrust: keys.has('KeyW') || keys.has('ArrowUp'),
      brake: keys.has('KeyS') || keys.has('ArrowDown'),
      left: keys.has('KeyA') || keys.has('ArrowLeft'),
      right: keys.has('KeyD') || keys.has('ArrowRight'),
      align: keys.has('KeyF'),
    };
  }

  const keyMap = { Escape: 'onEscape', Space: 'onScan', KeyE: 'onPrimaryAction', Enter: 'onPrimaryAction', KeyM: 'onToggleMap', Tab: 'onToggleMap', KeyP: 'onTogglePause', KeyV: 'onToggleAudio', KeyZ: 'onToggleZoom', KeyQ: 'onCycleTarget', KeyH: 'onHomeBeacon', KeyR: 'onRestart' };
  function onKeyDown(e) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(e.code)) e.preventDefault();
    keys.add(e.code);
    if (e.repeat) return;
    if (keyMap[e.code]) handlers[keyMap[e.code]]?.();
    else if (e.code >= 'Digit1' && e.code <= 'Digit6') handlers.onQuickTarget?.(Number(e.code.slice(5)) - 1);
  }
  const onKeyUp = (e) => keys.delete(e.code), clear = () => keys.clear();
  const ptr = (fn) => (e) => { const r = canvas.getBoundingClientRect(); fn?.(e.clientX - r.left, e.clientY - r.top); };
  const onWheel = (e) => { if (handlers.onWheel?.(e.deltaY)) e.preventDefault(); };
  const listeners = [
    [window, 'keydown', onKeyDown], [window, 'keyup', onKeyUp], [window, 'blur', clear],
    [document, 'visibilitychange', clear], [canvas, 'pointerdown', ptr(handlers.onCanvasClick)],
    [canvas, 'pointermove', ptr(handlers.onCanvasHover)], [canvas, 'wheel', onWheel, { passive: false }],
  ];
  listeners.forEach(([t, ev, fn, opt]) => t.addEventListener(ev, fn, opt));
  return { getMovementState, destroy() { listeners.forEach(([t, ev, fn]) => t.removeEventListener(ev, fn)); } };
}
