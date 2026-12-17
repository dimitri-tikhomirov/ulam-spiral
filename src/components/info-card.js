import { getStats } from '../math/primes.js';
import { formatNumber, formatPercent } from '../utils/format.js';

export function initInfoCard(root, store) {
  const totalEl = root.querySelector('[data-stat="total"]');
  const primesEl = root.querySelector('[data-stat="primes"]');
  const densityEl = root.querySelector('[data-stat="density"]');
  const largestEl = root.querySelector('[data-stat="largest"]');

  function update(size) {
    const stats = getStats(size);
    totalEl.textContent = formatNumber(stats.total);
    primesEl.textContent = formatNumber(stats.primes);
    densityEl.textContent = formatPercent(stats.density);
    largestEl.textContent = formatNumber(stats.largestPrime);
  }

  update(store.get().size);

  store.subscribe((state, prevState) => {
    if (state.size !== prevState.size) {
      update(state.size);
    }
  });
}
