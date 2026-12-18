import { MAX_SIZE } from '../config.js';

const MAX_NUMBER = MAX_SIZE * MAX_SIZE;

// Smallest prime factor for each n <= MAX_NUMBER; 0 means n is prime (for n > 1).
const spf = new Uint16Array(MAX_NUMBER + 1);

function buildSieve() {
  const limit = Math.floor(Math.sqrt(MAX_NUMBER));
  for (let i = 2; i <= limit; i += 1) {
    if (spf[i] !== 0) continue;
    for (let j = i * i; j <= MAX_NUMBER; j += i) {
      if (spf[j] === 0) {
        spf[j] = i;
      }
    }
  }
}

buildSieve();

export function isPrime(n) {
  return n > 1 && spf[n] === 0;
}

export function factorize(n) {
  if (n <= 1) return [];

  const factors = [];
  let value = n;

  while (value > 1) {
    const prime = spf[value] === 0 ? value : spf[value];
    let exponent = 0;

    while (value % prime === 0) {
      value /= prime;
      exponent += 1;
    }

    factors.push([prime, exponent]);
  }

  return factors;
}

export function countDivisors(n) {
  if (n <= 0) return 0;
  if (n === 1) return 1;

  let value = n;
  let divisors = 1;

  while (value > 1) {
    const prime = spf[value] === 0 ? value : spf[value];
    let exponent = 0;

    while (value % prime === 0) {
      value /= prime;
      exponent += 1;
    }

    divisors *= exponent + 1;
  }

  return divisors;
}

export function getStats(size) {
  const total = size * size;
  let primes = 0;

  for (let n = 2; n <= total; n += 1) {
    if (spf[n] === 0) {
      primes += 1;
    }
  }

  let largestPrime = 2;
  for (let n = total; n >= 2; n -= 1) {
    if (spf[n] === 0) {
      largestPrime = n;
      break;
    }
  }

  return {
    total,
    primes,
    density: (primes / total) * 100,
    largestPrime,
  };
}
