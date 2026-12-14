import Fraction from 'fraction.js'

/** Exact integers, decimal strings and signed numerator/positive denominator. */
export type Scalar = string | number | bigint
export type Rounding = 'nearest' | 'floor' | 'ceil'
// Canonical decimal labels. Explicit ratios always mean exactly what they say.
const aliases = new Map([
  ['2997/125', '24000/1001'],
  ['2997/100', '30000/1001'],
  ['2997/50', '60000/1001'],
])

// Convert the written decimal to integers before entering Fraction.js. Its
// floating-point constructor is an approximation, unsuitable for timestamps.
export function rational(value: Scalar): Fraction {
  if (typeof value === 'bigint') return new Fraction(value)
  if (typeof value !== 'number' && typeof value !== 'string') throw new TypeError('Expected a scalar')
  if (
    typeof value === 'number' &&
    (!Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER)
  )
    throw new RangeError('Use strings or bigint for large numbers')
  const raw = String(value).trim()
  if (raw.length > 2048) throw new RangeError('Literal is too long')
  const ratio = /^([+-]?\d+)\/(\d+)$/.exec(raw)
  if (ratio) {
    const d = BigInt(ratio[2]!)
    if (!d) throw new RangeError('Zero denominator')
    return new Fraction(BigInt(ratio[1]!), d)
  }
  const parts = /^([+-]?)(\d*)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(raw)
  if (!parts || (!parts[2] && !parts[3])) throw new TypeError('Invalid decimal or fraction')
  const exponent = Number(parts[4] ?? 0)
  if (Math.abs(exponent) > 1000) throw new RangeError('Exponent out of range')
  const digits = parts[3] ?? ''
  const n = BigInt(parts[1]! + parts[2]! + digits)
  const power = exponent - digits.length
  return new Fraction(n * 10n ** BigInt(Math.max(0, power)), 10n ** BigInt(Math.max(0, -power)))
}

export function integer(value: Scalar): bigint {
  const x = rational(value)
  if (x.d !== 1n) throw new RangeError('Expected an integer frame')
  return x.s * x.n
}

export function rate(value: Scalar): Fraction {
  const r = rational(value)
  if (r.s * r.n <= 0n) throw new RangeError('FPS must be positive')
  if (typeof value === 'string' && value.includes('/')) return r
  const broadcast = aliases.get(r.toFraction())
  return broadcast === undefined ? r : rational(broadcast)
}

/** Nearest ties round away from zero. Never convert a frame index to Number. */
export function round(x: Fraction, mode: Rounding = 'nearest'): bigint {
  const q = x.n / x.d,
    remainder = x.n % x.d
  switch (mode) {
    case 'floor':
      return x.s * q - (x.s < 0n && remainder ? 1n : 0n)
    case 'ceil':
      return x.s * q + (x.s > 0n && remainder ? 1n : 0n)
    case 'nearest':
      return x.s * (q + (2n * remainder >= x.d ? 1n : 0n))
    default:
      throw new RangeError('Unknown rounding mode')
  }
}

export function normalizeFps(fps: Scalar): string {
  return rate(fps).toFraction()
}

export function secondsToFrames(seconds: Scalar, fps: Scalar, mode?: Rounding): bigint {
  return round(rational(seconds).mul(rate(fps)), mode)
}

export function framesToSeconds(frame: Scalar, fps: Scalar): string {
  return new Fraction(integer(frame)).div(rate(fps)).toFraction()
}

export function convertFrame(frame: Scalar, from: Scalar, to: Scalar, mode?: Rounding): bigint {
  return round(new Fraction(integer(frame)).mul(rate(to)).div(rate(from)), mode)
}
