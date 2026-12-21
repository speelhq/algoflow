// Python's `x ** y` for floats: the float nearest the exact power, ties to even, as a correctly
// rounded C `pow()` gives it (`language.md`, Semantics, Operators). JavaScript's `**` may give a
// neighbor of that float, so the power is computed in up to three ways, each used only where it
// decides the float:
// - exactly in integers, when the power is a fraction with a short odd part, the only kind of
//   power that can lie on a midpoint between two floats;
// - in pairs of doubles, which decide almost every other power within a microsecond;
// - in fixed-point integers, with more bits until the error can no longer change the float.
// A finite power other than 1 comes from BigInt and from `+`, `-`, `*`, and `/`, which round as
// IEEE 754 does, and from no `**` or `Math` function that an engine may approximate, so every
// browser gives the same float.

/**
 * The most bits of the odd part of a midpoint between two floats, or of the bound past which a
 * power is infinite: a float's 53 bits and one more.
 */
const MIDPOINT_BITS = 54;

/**
 * The fractional bits of the first fixed-point approximation of a power. They hold a mantissa's
 * 53 bits exactly, and they keep `y * ln(x)` far closer than 1 to its exact value for every
 * `|y|` below 2 ** 63, past which no power of a float is both finite and nonzero.
 */
const FIRST_BITS = 192n;

/** `2 ** (2 ** i)` for i from 0 to 9, each the square of the one before, so exact. */
const TWO_POWERS = Array.from({ length: 10 }, (_, i) => {
  let power = 2;
  for (let j = 0; j < i; j++) power *= power;
  return power;
});

/**
 * `m * 2 ** k` for an integer `k`, from exact powers of 2. The value moves toward the result at
 * each step, so no step overflows, underflows, or rounds when the result is a float.
 */
function scale(m: number, k: number): number {
  let result = m;
  let rest = Math.abs(k);
  for (let i = TWO_POWERS.length - 1; i >= 0; i--) {
    for (; rest >= 1 << i; rest -= 1 << i) {
      result = k > 0 ? result * TWO_POWERS[i]! : result / TWO_POWERS[i]!;
    }
  }
  return result;
}

/** The smallest positive normal float, 2 ** -1022. */
const LEAST_NORMAL = scale(1, -1022);

/**
 * A positive finite float as `fraction * 2 ** exponent`, the fraction in [1, 2). Each step
 * scales by an exact power of 2, the largest that keeps the value on its side of [1, 2), so the
 * exponent's bits come out from the highest down. A subnormal is first scaled by 2 ** 64.
 */
function normalize(x: number): { fraction: number; exponent: number } {
  const subnormal = x < LEAST_NORMAL;
  let fraction = subnormal ? scale(x, 64) : x;
  let exponent = subnormal ? -64 : 0;
  for (let i = TWO_POWERS.length - 1; i >= 0; i--) {
    const power = TWO_POWERS[i]!;
    if (fraction >= power) {
      fraction /= power;
      exponent += 1 << i;
    } else if (fraction * power < 2) {
      fraction *= power;
      exponent -= 1 << i;
    }
  }
  return { fraction, exponent };
}

/** A positive finite float as `mantissa * 2 ** exponent`, the mantissa an odd integer. */
function decompose(x: number): { mantissa: number; exponent: number } {
  const { fraction, exponent } = normalize(x);
  const whole = scale(fraction, 52);
  // The trailing zero bits of a 53-bit integer, from its low and high 32 bits.
  const low = whole % 4294967296;
  const high = (whole - low) / 4294967296;
  const zeros = low !== 0 ? 31 - Math.clz32(low & -low) : 63 - Math.clz32(high & -high);
  return { mantissa: scale(whole, -zeros), exponent: exponent - 52 + zeros };
}

const bitLength = (n: bigint): number => n.toString(2).length;

/**
 * The float nearest `num / den * 2 ** shift`, for positive `num` and `den`: ties to even,
 * subnormal below the normal range, and infinite past the largest float.
 */
function toNearestFloat(num: bigint, den: bigint, shift: number): number {
  // A quotient of 55 or 56 bits: 53 for the float, a rounding bit, and one to spare.
  const s = 55 - (bitLength(num) - bitLength(den));
  const scaledNum = s >= 0 ? num << BigInt(s) : num;
  const scaledDen = s >= 0 ? den : den << BigInt(-s);
  const quotient = scaledNum / scaledDen;
  const exact = quotient * scaledDen === scaledNum;
  const length = bitLength(quotient);
  const leading = length - 1 + shift - s;
  if (leading > 1023) return Infinity;
  // A subnormal keeps fewer bits: those at or above 2 ** -1074.
  const drop = length - 53 + Math.max(0, -1022 - leading);
  if (drop > length) return 0;
  const kept = quotient >> BigInt(drop);
  const rest = quotient - (kept << BigInt(drop));
  const half = drop === 0 ? 0n : 1n << BigInt(drop - 1);
  const above = rest > half || (rest === half && !exact);
  const tie = rest === half && exact;
  const up = drop > 0 && (above || (tie && (kept & 1n) === 1n));
  return scale(Number(up ? kept + 1n : kept), drop + shift - s);
}

/** The integer square root of `n` below 2 ** 53 when `n` is a square, or undefined. */
function findSquareRoot(n: number): number | undefined {
  // `Math.sqrt` may err by a unit in some engine, so the neighbors are tried as well.
  const guess = Math.round(Math.sqrt(n));
  for (let root = guess - 1; root <= guess + 1; root++) if (root * root === n) return root;
  return undefined;
}

/**
 * The `2 ** halvings`th root of `mantissa * 2 ** exponent`, for an odd mantissa and a value
 * other than 1, when it is an odd integer times a power of 2, or undefined. A mantissa of 53
 * bits and an exponent below 2 ** 11 run out of halvings within 11 steps.
 */
function findExactRoot(
  mantissa: number,
  exponent: number,
  halvings: number,
): { mantissa: number; exponent: number } | undefined {
  let root = { mantissa, exponent };
  for (let i = 0; i < halvings; i++) {
    const next = findSquareRoot(root.mantissa);
    if (next === undefined || root.exponent % 2 !== 0) return undefined;
    root = { mantissa: next, exponent: root.exponent / 2 };
  }
  return root;
}

/**
 * `x ** y` as `(mantissa * 2 ** exponent) ** power`, with integers, when its odd part has at
 * most `MIDPOINT_BITS` bits, or undefined. `y` is `power / 2 ** halvings`, so the power is a
 * fraction only when `x` has an exact `2 ** halvings`th root. Otherwise it is irrational, or a
 * fraction whose odd part is longer or lies in its denominator, so it is never a midpoint.
 */
function findExactPower(
  x: number,
  y: number,
): { mantissa: bigint; exponent: number; power: number } | undefined {
  // y = power / 2 ** halvings, with an odd power when y is fractional.
  const halvings = Number.isInteger(y) ? 0 : -decompose(Math.abs(y)).exponent;
  const power = scale(y, halvings);
  const base = decompose(x);
  const root = findExactRoot(base.mantissa, base.exponent, halvings);
  if (root === undefined) return undefined;
  const oddBits = normalize(root.mantissa).exponent * Math.abs(power) + 1;
  if (root.mantissa !== 1 && (power < 0 || oddBits > MIDPOINT_BITS)) return undefined;
  return { mantissa: BigInt(root.mantissa), exponent: root.exponent, power };
}

/** A number as the unevaluated sum `hi + lo`, `|lo|` at most half a unit of `hi`'s last bit. */
type Pair = { hi: number; lo: number };

/** `a + b` and its rounding error, for any two doubles (Knuth's TwoSum). */
function twoSum(a: number, b: number): Pair {
  const hi = a + b;
  const b1 = hi - a;
  return { hi, lo: a - (hi - b1) + (b - b1) };
}

/** `a + b` and its rounding error, for `|a| >= |b|` (Dekker's Fast2Sum). */
function fastTwoSum(a: number, b: number): Pair {
  const hi = a + b;
  return { hi, lo: b - (hi - a) };
}

/** `a * b` and its rounding error, for doubles below 2 ** 996 (Dekker's TwoProduct). */
function twoProduct(a: number, b: number): Pair {
  const hi = a * b;
  const ca = 134217729 * a;
  const ah = ca - (ca - a);
  const al = a - ah;
  const cb = 134217729 * b;
  const bh = cb - (cb - b);
  const bl = b - bh;
  return { hi, lo: ah * bh - hi + ah * bl + al * bh + al * bl };
}

// The operations on pairs below follow Joldes, Muller, and Popescu, "Tight and rigorous error
// bounds for basic building blocks of double-word arithmetic" (2017). Each errs by a few units
// of 2 ** -106 of its result, and `add` does so even when its operands cancel.

function add(a: Pair, b: Pair): Pair {
  const s = twoSum(a.hi, b.hi);
  const t = twoSum(a.lo, b.lo);
  const c = fastTwoSum(s.hi, s.lo + t.hi);
  return fastTwoSum(c.hi, c.lo + t.lo);
}

function multiply(a: Pair, b: Pair): Pair {
  const p = twoProduct(a.hi, b.hi);
  return fastTwoSum(p.hi, p.lo + (a.hi * b.lo + a.lo * b.hi));
}

function multiplyByDouble(a: Pair, d: number): Pair {
  const p = twoProduct(a.hi, d);
  return fastTwoSum(p.hi, p.lo + a.lo * d);
}

function divideDouble(d: number, b: Pair): Pair {
  const q = d / b.hi;
  const product = multiplyByDouble(b, q);
  const r = add({ hi: d, lo: 0 }, { hi: -product.hi, lo: -product.lo });
  return fastTwoSum(q, r.hi / b.hi);
}

/** `ln(2)` to 107 bits. */
const LN2: Pair = { hi: Math.LN2, lo: 2.3190468138462996e-17 };

/** `1 / (2k + 1)` for k from 0 to 19, the coefficients of atanh's series. */
const ODD_RECIPROCALS = Array.from({ length: 20 }, (_, k) =>
  divideDouble(1, { hi: 2 * k + 1, lo: 0 }),
);

/**
 * `2 * atanh(z)` from the first `terms` terms of its series, `z * (1 + z ** 2 / 3 + …)`. The
 * terms left out stay below 2 ** -100 of the sum when `|z| ** (2 * terms)` does.
 */
function pairTwiceAtanh(z: Pair, terms: number): Pair {
  const square = multiply(z, z);
  let sum = ODD_RECIPROCALS[terms - 1]!;
  for (let k = terms - 2; k >= 0; k--) sum = add(multiply(sum, square), ODD_RECIPROCALS[k]!);
  return multiplyByDouble(multiply(sum, z), 2);
}

/** The `j` of `LN_TABLE`'s first entry, `ln(j / LN_TABLE_STEPS)`. */
const LN_TABLE_FIRST = 90;

/** The entries of `LN_TABLE` between one power of 2 and the next. */
const LN_TABLE_STEPS = 128;

/**
 * `ln(j / 128)` for j from 90 to 182, which spans [1/√2, √2]. Each is `2 * atanh(z)` with `z`
 * at most 0.172, whose series reaches 2 ** -100 in 20 terms.
 */
const LN_TABLE = Array.from({ length: 93 }, (_, i) => {
  const c = (LN_TABLE_FIRST + i) / LN_TABLE_STEPS;
  return pairTwiceAtanh(divideDouble(c - 1, twoSum(c, 1)), 20);
});

/**
 * `1 / n!` for n from 0 to 9, the coefficients of exp's series, whose later terms stay below
 * 2 ** -106 for `|r|` below 2 ** -9.
 */
const FACTORIAL_RECIPROCALS = Array.from({ length: 10 }, (_, n) => {
  let factorial = 1;
  for (let i = 2; i <= n; i++) factorial *= i;
  return divideDouble(1, { hi: factorial, lo: 0 });
});

/** The relative error that a power from pairs may have and still decide its float, 2 ** -70. */
const PAIR_ERROR = scale(1, -70);

/**
 * The float that every value within `PAIR_ERROR` of `pair` rounds to, times `2 ** twos`, or
 * undefined when two floats are possible. The result is a normal float, so scaling it is exact.
 */
function findDecidedFloat(pair: Pair, twos: number): number | undefined {
  const error = Math.abs(pair.hi) * PAIR_ERROR;
  const low = pair.hi + (pair.lo - error);
  return low === pair.hi + (pair.lo + error) ? scale(low, twos) : undefined;
}

/** The most `|y|` that `findSquaredPower` raises to. */
const SQUARING_LIMIT = 64;

/** 2 ** 900 and 2 ** -900, the bounds within which a pair keeps every bit of its error term. */
const PAIR_RANGE = { above: scale(1, 900), below: scale(1, -900) };

/**
 * `x ** y` for an integral `y` up to `SQUARING_LIMIT`, by squaring pairs, or undefined when that
 * can't decide it. At most 12 products each err by a few units of 2 ** -106, and `y` multiplies
 * them, so the power errs by less than about 2 ** -90 of itself. Each partial power lies between 1
 * and the whole one, so all of them stay in `PAIR_RANGE` when it does.
 */
function findSquaredPower(x: number, y: number): number | undefined {
  if (!Number.isInteger(y) || Math.abs(y) > SQUARING_LIMIT) return undefined;
  let base: Pair = { hi: x, lo: 0 };
  let power: Pair = { hi: 1, lo: 0 };
  for (let n = Math.abs(y); n > 0; n >>= 1) {
    if (n & 1) power = multiply(power, base);
    if (n > 1) base = multiply(base, base);
  }
  if (!(power.hi < PAIR_RANGE.above && power.hi > PAIR_RANGE.below)) return undefined;
  return findDecidedFloat(y > 0 ? power : divideDouble(1, power), 0);
}

/**
 * `ln(x)` for a positive finite `x`, as `e * ln(2) + ln(c) + 2 * atanh((f - c) / (f + c))`, where
 * `x = f * 2 ** e` and `c` is the multiple of 1/128 nearest `f`. Then `z` is below 0.003, so 6
 * terms of its series reach 2 ** -100, and `f - c` is exact.
 */
function pairLn(x: number): Pair {
  let { fraction, exponent } = normalize(x);
  // f in [1/√2, √2], so that c is 1 for an x near 1, and ln(x) keeps its digits there.
  if (fraction > Math.SQRT2) {
    fraction /= 2;
    exponent += 1;
  }
  const j = Math.round(fraction * LN_TABLE_STEPS);
  const c = j / LN_TABLE_STEPS;
  const z = divideDouble(fraction - c, twoSum(fraction, c));
  const lnC = LN_TABLE[j - LN_TABLE_FIRST]!;
  return add(add(multiplyByDouble(LN2, exponent), lnC), pairTwiceAtanh(z, 6));
}

/**
 * `x ** y` as `exp(y * ln(x))` in pairs of doubles, or undefined when that can't decide it.
 * `ln(x)` errs by less than about 2 ** -97 of itself, and `t = y * ln(x)` stays below 2 ** 10, so
 * `exp(t)` errs by less than about 2 ** -87 of itself.
 */
function findPairPower(x: number, y: number): number | undefined {
  const t = multiplyByDouble(pairLn(x), y);
  // Below -700 a power may be subnormal, and above 700 near the largest float.
  if (!(Math.abs(t.hi) <= 700)) return undefined;
  const twos = Math.round(t.hi / LN2.hi);
  const r = add(t, multiplyByDouble(LN2, -twos));
  // exp(r) is exp(r / 256) ** 256, and r / 256 is below 2 ** -9, where the series is short.
  const small = { hi: r.hi / 256, lo: r.lo / 256 };
  let factor = FACTORIAL_RECIPROCALS.at(-1)!;
  for (let n = FACTORIAL_RECIPROCALS.length - 2; n >= 0; n--) {
    factor = add(multiply(factor, small), FACTORIAL_RECIPROCALS[n]!);
  }
  for (let i = 0; i < 8; i++) factor = multiply(factor, factor);
  return findDecidedFloat(factor, twos);
}

/**
 * `2 * atanh(z)` in fixed point with `one` as 1, for a fixed-point `z` in [-1/3, 1/3]. Each
 * product divides by `one` rather than shifting, because a shift floors a negative term to -1,
 * never to 0.
 */
function fixedTwiceAtanh(z: bigint, one: bigint): bigint {
  const square = (z * z) / one;
  let sum = 0n;
  let power = z;
  for (let n = 1n; power !== 0n; n += 2n) {
    sum += power / n;
    power = (power * square) / one;
  }
  return 2n * sum;
}

/** `ln(x)` in fixed point with `bits` fractional bits, for a positive finite float `x`. */
function fixedLn(x: number, ln2: bigint, bits: bigint): bigint {
  const one = 1n << bits;
  const decomposed = decompose(x);
  const mantissa = BigInt(decomposed.mantissa);
  // x = f * 2 ** e with f in [1/√2, √2), so that atanh's series converges quickly.
  const length = bitLength(mantissa);
  let f = (mantissa << bits) >> BigInt(length - 1);
  let e = decomposed.exponent + length - 1;
  if (f * f > 2n * one * one) {
    f >>= 1n;
    e += 1;
  }
  return BigInt(e) * ln2 + fixedTwiceAtanh(((f - one) << bits) / (f + one), one);
}

/** `exp(t)` for a fixed-point `t`: a fixed-point factor in [1/√2, √2) and a power of 2. */
function fixedExp(t: bigint, ln2: bigint, bits: bigint): { factor: bigint; twos: number } {
  const one = 1n << bits;
  const twos = (t + ln2 / 2n) / ln2 - (t < -ln2 / 2n ? 1n : 0n);
  const r = t - twos * ln2;
  let sum = one;
  let term = one;
  for (let n = 1n; term !== 0n; n += 1n) {
    term = (term * r) / (n << bits);
    sum += term;
  }
  return { factor: sum, twos: Number(twos) };
}

/**
 * `x ** y` as `exp(y * ln(x))` with `bits` fractional bits, or undefined when the error bound
 * leaves two floats possible. Each fixed-point operation truncates by less than `2 ** -bits`, so
 * the factor's error stays below `(|y| + 2) * 2 ** 11 * (2 * bits + 8)` of them: `ln(x)` adds up
 * to 1,075 errors of `ln(2)`, a series of about `bits / 3` terms each, and `y` multiplies them.
 */
function findRoundedPower(x: number, y: number, bits: bigint): number | undefined {
  const one = 1n << bits;
  const ln2 = fixedTwiceAtanh(one / 3n, one);
  const decomposed = decompose(Math.abs(y));
  const mantissa = BigInt(decomposed.mantissa);
  const exponent = decomposed.exponent;
  const product = (y < 0 ? -mantissa : mantissa) * fixedLn(x, ln2, bits);
  const t = exponent >= 0 ? product << BigInt(exponent) : product / (1n << BigInt(-exponent));
  // Past these bounds the power is infinite or rounds to zero, and `twos` would not fit a number.
  const bound = 1200n * one;
  if (t > bound) return Infinity;
  if (t < -bound) return 0;
  const { factor, twos } = fixedExp(t, ln2, bits);
  const error = (BigInt(Math.ceil(Math.abs(y))) + 2n) * 2048n * (2n * bits + 8n);
  const low = toNearestFloat(factor - error, one, twos);
  return low === toNearestFloat(factor + error, one, twos) ? low : undefined;
}

/** `x ** y` for a positive finite `x` and a finite nonzero `y`. */
function positivePower(x: number, y: number): number {
  const exact = findExactPower(x, y);
  if (exact) {
    const { mantissa, exponent, power } = exact;
    const raised = mantissa ** BigInt(Math.abs(power));
    return power > 0
      ? toNearestFloat(raised, 1n, exponent * power)
      : toNearestFloat(1n, raised, exponent * power);
  }
  const quick = findSquaredPower(x, y) ?? findPairPower(x, y);
  if (quick !== undefined) return quick;
  // An inexact power is no midpoint, so enough bits always tell which float is nearest.
  for (let bits = FIRST_BITS; ; bits *= 2n) {
    const rounded = findRoundedPower(x, y, bits);
    if (rounded !== undefined) return rounded;
  }
}

/**
 * Python's `x ** y` for two floats, or a float and an int: the float nearest the exact power.
 * An operand that isn't finite, a zero or a one, and a negative base with a fractional exponent
 * keep JavaScript's `**`, whose infinite or not-a-number results differ from CPython's (#28).
 */
export function floatPower(x: number, y: number): number {
  if (!Number.isFinite(x) || !Number.isFinite(y) || x === 0 || y === 0 || x === 1) return x ** y;
  if (x > 0) return positivePower(x, y);
  if (!Number.isInteger(y)) return x ** y;
  const magnitude = positivePower(-x, y);
  return y % 2 === 0 ? magnitude : -magnitude;
}
