import { factorize, isPrime } from '../math/primes.js';
import { numberAt } from '../math/spiral.js';
import { appendFactorization, formatNumber } from '../utils/format.js';

const OFFSET = 12;
const EDGE_MARGIN = 8;

export function initTooltip(root, canvas, view, store, onHoverCell) {
  const numberEl = root.querySelector('[data-tooltip="number"]');
  const statusContainer = root.querySelector('.tooltip-status');
  const statusEl = root.querySelector('[data-tooltip="status"]');
  const divisorsEl = root.querySelector('[data-tooltip="divisors"]');
  const factorizationRow = root.querySelector(
    '[data-tooltip="factorization-row"]'
  );
  const factorizationEl = root.querySelector('[data-tooltip="factorization"]');

  let isDragging = false;
  let isOverCanvas = false;
  let mode = 'none';
  let tappedCell = null;
  let pointerX = 0;
  let pointerY = 0;
  let activeNumber = null;
  let posRafId = 0;

  function hide() {
    if (posRafId !== 0) {
      cancelAnimationFrame(posRafId);
      posRafId = 0;
    }
    if (!('hidden' in root.dataset)) {
      root.dataset.hidden = '';
      root.setAttribute('aria-hidden', 'true');
    }
    activeNumber = null;
    onHoverCell(null);
  }

  function clearTap() {
    if (mode !== 'tap') return;
    mode = 'none';
    tappedCell = null;
    hide();
  }

  function positionNow(force = false) {
    if (posRafId !== 0) {
      cancelAnimationFrame(posRafId);
      posRafId = 0;
    }
    if (!force && 'hidden' in root.dataset) return;

    const width = root.offsetWidth;
    const height = root.offsetHeight;
    const maxX = window.innerWidth - EDGE_MARGIN;
    const maxY = window.innerHeight - EDGE_MARGIN;

    let x;
    let y;

    if (mode === 'tap' && tappedCell) {
      const { offsetX, offsetY, scale } = view.getState();
      const rect = canvas.getBoundingClientRect();
      const cellCenterX = rect.left + offsetX + tappedCell.col * scale;
      const cellTop = rect.top + offsetY + (tappedCell.row - 0.5) * scale;
      const cellBottom = cellTop + scale;

      x = cellCenterX - width / 2;
      x = Math.max(EDGE_MARGIN, Math.min(maxX - width, x));

      y = cellTop - OFFSET - height;
      if (y < EDGE_MARGIN) {
        y = cellBottom + OFFSET;
      }
      y = Math.max(EDGE_MARGIN, Math.min(maxY - height, y));
    } else {
      x = pointerX + OFFSET;
      if (x + width > maxX) {
        x = pointerX - OFFSET - width;
      }
      x = Math.max(EDGE_MARGIN, x);

      y = pointerY + OFFSET;
      if (y + height > maxY) {
        y = pointerY - OFFSET - height;
      }
      y = Math.max(EDGE_MARGIN, y);
    }

    root.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
  }

  function requestPosition() {
    if (posRafId !== 0) return;
    posRafId = requestAnimationFrame(positionNow);
  }

  function updateContent(n) {
    if (n === activeNumber) return;
    activeNumber = n;

    numberEl.textContent = formatNumber(n);

    if (n === 1) {
      statusContainer.dataset.kind = 'unit';
      statusEl.textContent = 'Neither prime nor composite';
      divisorsEl.textContent = '1';
      factorizationRow.hidden = true;
      factorizationEl.textContent = '';
      return;
    }

    if (isPrime(n)) {
      statusContainer.dataset.kind = 'prime';
      statusEl.textContent = 'Prime';
      divisorsEl.textContent = '2';
      factorizationRow.hidden = true;
      factorizationEl.textContent = '';
      return;
    }

    const factors = factorize(n);
    let divisorCount = 1;
    for (let i = 0; i < factors.length; i += 1) {
      divisorCount *= factors[i][1] + 1;
    }
    statusContainer.dataset.kind = 'composite';
    statusEl.textContent = 'Composite';
    divisorsEl.textContent = formatNumber(divisorCount);
    factorizationRow.hidden = false;
    appendFactorization(factorizationEl, factors);
  }

  function showCell(cell) {
    delete canvas.dataset.panCursor;
    onHoverCell(cell);

    const { rotation, startDirection } = store.get();
    const n = numberAt(cell.col, -cell.row, rotation, startDirection);
    updateContent(n);

    if ('hidden' in root.dataset) {
      positionNow(true);
      delete root.dataset.hidden;
      root.setAttribute('aria-hidden', 'false');
      return;
    }

    requestPosition();
  }

  function refresh() {
    if (isDragging) {
      delete canvas.dataset.panCursor;
      hide();
      return;
    }

    if (mode === 'tap') {
      if (!tappedCell) {
        mode = 'none';
        hide();
        return;
      }

      const half = (store.get().size - 1) / 2;
      if (
        tappedCell.col < -half ||
        tappedCell.col > half ||
        tappedCell.row < -half ||
        tappedCell.row > half
      ) {
        clearTap();
        return;
      }

      showCell(tappedCell);
      return;
    }

    if (mode !== 'hover' || !isOverCanvas) {
      delete canvas.dataset.panCursor;
      hide();
      return;
    }

    const rect = canvas.getBoundingClientRect();
    const cell = view.screenToCell(pointerX - rect.left, pointerY - rect.top);
    if (!cell) {
      canvas.dataset.panCursor = '';
      hide();
      return;
    }

    showCell(cell);
  }

  function handleTap(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const cell = view.screenToCell(clientX - rect.left, clientY - rect.top);
    if (!cell) {
      clearTap();
      return;
    }

    if (
      mode === 'tap' &&
      tappedCell &&
      tappedCell.col === cell.col &&
      tappedCell.row === cell.row
    ) {
      clearTap();
      return;
    }

    mode = 'tap';
    tappedCell = cell;
    isOverCanvas = false;
    refresh();
  }

  window.addEventListener('pointerdown', (event) => {
    if (mode === 'tap' && event.target !== canvas) {
      clearTap();
    }
  });

  window.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse') return;

    pointerX = event.clientX;
    pointerY = event.clientY;
    isOverCanvas = event.target === canvas;
    mode = isOverCanvas ? 'hover' : 'none';
    tappedCell = null;
    refresh();
  });

  document.addEventListener('pointerleave', () => {
    if (mode !== 'hover') return;
    isOverCanvas = false;
    mode = 'none';
    delete canvas.dataset.panCursor;
    hide();
  });

  window.addEventListener('blur', () => {
    isOverCanvas = false;
    mode = 'none';
    tappedCell = null;
    delete canvas.dataset.panCursor;
    hide();
  });

  function setDragging(dragging) {
    isDragging = dragging;
    if (dragging) {
      if (mode === 'tap') {
        mode = 'none';
        tappedCell = null;
      }
      hide();
      return;
    }

    if (mode === 'hover') {
      isOverCanvas =
        document.elementFromPoint(pointerX, pointerY) === canvas;
      if (!isOverCanvas) {
        mode = 'none';
      }
    }
    refresh();
  }

  return {
    handleTap,
    refresh,
    setDragging,
  };
}
