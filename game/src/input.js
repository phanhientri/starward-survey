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

    if (e.code === 'Space') handlers.onScan?.();
    else if (e.code === 'KeyE' || e.code === 'Enter') handlers.onPrimaryAction?.();
    else if (e.code === 'KeyM' || e.code === 'Tab') handlers.onToggleMap?.();
    else if (e.code === 'KeyV') handlers.onToggleAudio?.();
    else if (e.code === 'KeyR') handlers.onRestart?.();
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

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);

  return {
    getMovementState,
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
    },
  };
}
