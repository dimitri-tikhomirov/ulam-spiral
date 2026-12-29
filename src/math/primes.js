import { MAX_SIZE } from '../config.js';

const MAX_NUMBER = MAX_SIZE * MAX_SIZE;

// Smallest prime factor for each n <= MAX_NUMBER; 0 means n is prime (for n > 1).
const spf = new Uint16Array(MAX_NUMBER + 1);
const primesBySize = new Uint32Array(MAX_SIZE + 1);

// Precomputed divisor count for each n <= MAX_NUMBER.
const divisorCounts = new Uint16Array(MAX_NUMBER + 1);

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

  divisorCounts[1] = 1;
  let primeCount = 0;
  let nextSize = 2;
  let nextSquare = 4;
  for (let n = 2; n <= MAX_NUMBER; n += 1) {
    const p = spf[n];
    if (p === 0) {
      divisorCounts[n] = 2;
      primeCount += 1;
    } else {
      let q = n / p;
      let exponent = 1;
      while (q % p === 0) {
        q /= p;
        exponent += 1;
      }
      divisorCounts[n] = divisorCounts[q] * (exponent + 1);
    }
    if (n === nextSquare) {
      primesBySize[nextSize] = primeCount;
      nextSize += 1;
      nextSquare = nextSize * nextSize;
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
  if (n <= 0 || n > MAX_NUMBER) return 0;
  return divisorCounts[n];
}

export function getStats(size) {
  const total = size * size;
  if (size >= 0 && size <= MAX_SIZE && Number.isInteger(size)) {
    return {
      total,
      primes: primesBySize[size],
    };
  }

  let primes = 0;
  for (let n = 2; n <= total; n += 1) {
    if (spf[n] === 0) {
      primes += 1;
    }
  }

  return {
    total,
    primes,
  };
}
