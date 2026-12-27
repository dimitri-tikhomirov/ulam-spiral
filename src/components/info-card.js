import { getStats } from '../math/primes.js';
import { formatNumber } from '../utils/format.js';

export function initInfoCard(root, store) {
  const totalEl = root.querySelector('[data-stat="total"]');
  const primesEl = root.querySelector('[data-stat="primes"]');

  function update(size) {
    const stats = getStats(size);
    totalEl.textContent = formatNumber(stats.total);
    primesEl.textContent = formatNumber(stats.primes);
  }

  update(store.get().size);

  store.subscribe((state, prevState) => {
    if (state.size !== prevState.size) {
      update(state.size);
    }
  });
}
