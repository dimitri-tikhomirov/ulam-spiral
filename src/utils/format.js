const numberFormatter = new Intl.NumberFormat('en-US');

export function formatNumber(value) {
  return numberFormatter.format(value);
}

export function formatPercent(value) {
  return `${value.toFixed(2)}%`;
}

export function appendFactorization(container, factors) {
  container.textContent = '';

  for (let i = 0; i < factors.length; i += 1) {
    const [prime, exponent] = factors[i];

    if (i > 0) {
      container.appendChild(document.createTextNode(' × '));
    }

    container.appendChild(document.createTextNode(formatNumber(prime)));

    if (exponent > 1) {
      const sup = document.createElement('sup');
      sup.textContent = String(exponent);
      container.appendChild(sup);
    }
  }
}
