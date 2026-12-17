import {
  KEY_PAN_STEP,
  PINCH_WHEEL_ZOOM_SPEED,
  WHEEL_ZOOM_SPEED,
  ZOOM_STEP,
} from '../config.js';

function isTextEntryFocused() {
  const active = document.activeElement;
  if (!active) return false;
  if (active.isContentEditable) return true;
  if (active.tagName === 'TEXTAREA') return true;
  if (active.tagName !== 'INPUT') return false;

  const textTypes = new Set([
    'text',
    'number',
    'search',
    'email',
    'url',
    'tel',
    'password',
  ]);
  return textTypes.has(active.type);
}

function isFormControlFocused() {
  const active = document.activeElement;
  if (!active) return false;
  if (active.isContentEditable) return true;
  return (
    active.tagName === 'INPUT' ||
    active.tagName === 'SELECT' ||
    active.tagName === 'TEXTAREA' ||
    active.tagName === 'BUTTON'
  );
}

function getPinchMetrics(pointers) {
  const values = Array.from(pointers.values());
  const a = values[0];
  const b = values[1];
  const midX = (a.x + b.x) / 2;
  const midY = (a.y + b.y) / 2;
  const dist = Math.hypot(b.x - a.x, b.y - a.y);
  return { midX, midY, dist };
}

export function initPanZoom(canvas, view, onViewChange, onDragChange) {
  const pointers = new Map();
  let lastPinch = null;

  function setDragging(dragging) {
    if (dragging) {
      canvas.dataset.dragging = '';
    } else {
      delete canvas.dataset.dragging;
    }
    if (onDragChange) {
      onDragChange(dragging);
    }
  }

  canvas.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;

    canvas.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (pointers.size === 1) {
      setDragging(true);
      lastPinch = null;
    } else if (pointers.size === 2) {
      lastPinch = getPinchMetrics(pointers);
    }
  });

  canvas.addEventListener('pointermove', (event) => {
    if (!pointers.has(event.pointerId)) return;

    const prev = pointers.get(event.pointerId);
    const next = { x: event.clientX, y: event.clientY };
    pointers.set(event.pointerId, next);

    if (pointers.size === 1) {
      const dx = next.x - prev.x;
      const dy = next.y - prev.y;
      if (dx !== 0 || dy !== 0) {
        if (view.panBy(dx, dy)) {
          onViewChange();
        }
      }
      return;
    }

    if (pointers.size === 2) {
      const currentPinch = getPinchMetrics(pointers);
      if (lastPinch && lastPinch.dist > 0 && currentPinch.dist > 0) {
        const dx = currentPinch.midX - lastPinch.midX;
        const dy = currentPinch.midY - lastPinch.midY;
        const factor = currentPinch.dist / lastPinch.dist;

        let changed = false;
        if (dx !== 0 || dy !== 0) {
          changed = view.panBy(dx, dy) || changed;
        }
        if (factor !== 1) {
          changed =
            view.zoomAt(currentPinch.midX, currentPinch.midY, factor) || changed;
        }
        if (changed) {
          onViewChange();
        }
      }
      lastPinch = currentPinch;
    }
  });

  function endPointer(event) {
    if (!pointers.has(event.pointerId)) return;

    pointers.delete(event.pointerId);
    if (canvas.hasPointerCapture(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId);
    }

    if (pointers.size < 2) {
      lastPinch = null;
    }
    if (pointers.size === 0) {
      setDragging(false);
    }
  }

  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);

  canvas.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();

      let deltaY = event.deltaY;
      if (event.deltaMode === 1) {
        deltaY *= 16;
      } else if (event.deltaMode === 2) {
        deltaY *= window.innerHeight;
      }

      if (deltaY === 0) return;

      const speed = event.ctrlKey ? PINCH_WHEEL_ZOOM_SPEED : WHEEL_ZOOM_SPEED;
      const factor = Math.exp(-deltaY * speed);
      const rect = canvas.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;

      if (view.zoomAt(x, y, factor)) {
        onViewChange();
      }
    },
    { passive: false }
  );

  window.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    const { width, height } = view.getState();

    if (!isTextEntryFocused()) {
      if (
        event.key === '+' ||
        event.key === '=' ||
        event.code === 'NumpadAdd'
      ) {
        event.preventDefault();
        if (view.zoomAt(width / 2, height / 2, ZOOM_STEP)) {
          onViewChange();
        }
        return;
      }

      if (
        event.key === '-' ||
        event.key === '_' ||
        event.code === 'NumpadSubtract'
      ) {
        event.preventDefault();
        if (view.zoomAt(width / 2, height / 2, 1 / ZOOM_STEP)) {
          onViewChange();
        }
        return;
      }

      if (event.key === '0' || event.code === 'Numpad0') {
        event.preventDefault();
        view.reset();
        onViewChange();
        return;
      }
    }

    if (isFormControlFocused()) return;

    let dx = 0;
    let dy = 0;

    if (event.key === 'ArrowLeft') dx = KEY_PAN_STEP;
    else if (event.key === 'ArrowRight') dx = -KEY_PAN_STEP;
    else if (event.key === 'ArrowUp') dy = KEY_PAN_STEP;
    else if (event.key === 'ArrowDown') dy = -KEY_PAN_STEP;
    else return;

    event.preventDefault();
    if (view.panBy(dx, dy)) {
      onViewChange();
    }
  });
}
