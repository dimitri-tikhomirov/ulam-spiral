import { countDivisors, factorize, isPrime } from '../math/primes.js';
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
  let pointerX = 0;
  let pointerY = 0;
  let activeNumber = null;
  let posRafId = 0;

  function hide() {
    if (!('hidden' in root.dataset)) {
      root.dataset.hidden = '';
      root.setAttribute('aria-hidden', 'true');
    }
    activeNumber = null;
    onHoverCell(null);
  }

  function positionNow() {
    posRafId = 0;
    if ('hidden' in root.dataset) return;

    const width = root.offsetWidth;
    const height = root.offsetHeight;
    const maxX = window.innerWidth - EDGE_MARGIN;
    const maxY = window.innerHeight - EDGE_MARGIN;

    let x = pointerX + OFFSET;
    if (x + width > maxX) {
      x = pointerX - OFFSET - width;
    }
    x = Math.max(EDGE_MARGIN, x);

    let y = pointerY + OFFSET;
    if (y + height > maxY) {
      y = pointerY - OFFSET - height;
    }
    y = Math.max(EDGE_MARGIN, y);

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
    statusContainer.dataset.kind = 'composite';
    statusEl.textContent = 'Composite';
    divisorsEl.textContent = formatNumber(countDivisors(n));
    factorizationRow.hidden = false;
    appendFactorization(factorizationEl, factors);
  }

  function refresh() {
    if (isDragging || !isOverCanvas) {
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

    delete canvas.dataset.panCursor;
    onHoverCell(cell);

    const { rotation, startDirection } = store.get();
    const n = numberAt(cell.col, -cell.row, rotation, startDirection);
    updateContent(n);

    if ('hidden' in root.dataset) {
      delete root.dataset.hidden;
      root.setAttribute('aria-hidden', 'false');
    }

    requestPosition();
  }

  window.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch') {
      hide();
      return;
    }

    pointerX = event.clientX;
    pointerY = event.clientY;
    isOverCanvas = event.target === canvas;
    refresh();
  });

  document.addEventListener('pointerleave', () => {
    isOverCanvas = false;
    delete canvas.dataset.panCursor;
    hide();
  });

  window.addEventListener('blur', () => {
    isOverCanvas = false;
    delete canvas.dataset.panCursor;
    hide();
  });

  function setDragging(dragging) {
    isDragging = dragging;
    if (dragging) {
      hide();
    } else {
      refresh();
    }
  }

  return {
    refresh,
    setDragging,
  };
}
