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

  function onKeyDown(e) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(e.code)) {
      e.preventDefault();
    }
    keys.add(e.code);

    if (e.repeat) return;

    if (e.code === 'Escape') { handlers.onEscape?.(); return; }
    if (e.code === 'Space') handlers.onScan?.();
    else if (e.code === 'KeyE' || e.code === 'Enter') handlers.onPrimaryAction?.();
    else if (e.code === 'KeyM' || e.code === 'Tab') handlers.onToggleMap?.();
    else if (e.code === 'KeyP') handlers.onTogglePause?.();
    else if (e.code === 'KeyV') handlers.onToggleAudio?.();
    else if (e.code === 'KeyR') handlers.onRestart?.();
    else if (e.code >= 'Digit1' && e.code <= 'Digit6') handlers.onQuickTarget?.(Number(e.code.slice(5)) - 1);
  }

  function onKeyUp(e) {
    keys.delete(e.code);
  }

  function onPointerDown(e) {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    handlers.onCanvasClick?.(x, y);
  }

  function onPointerMove(e) {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    handlers.onCanvasHover?.(x, y);
  }

  function onClearKeys() {
    keys.clear();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onClearKeys);
  document.addEventListener('visibilitychange', onClearKeys);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);

  return {
    getMovementState,
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onClearKeys);
      document.removeEventListener('visibilitychange', onClearKeys);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
    },
  };
}
