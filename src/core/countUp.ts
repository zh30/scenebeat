/**
 * Count_Up_Formatter (scenebeat-scene-visuals Requirement 14): the Number_Part
 * string shown at a count-up progress. BigInt arithmetic, no locale API, so
 * the output keeps the source formatting and never depends on the browser.
 */
import type { ValueParts } from './sceneVariant';

/** Largest integer digit count that counts up (criterion 14.1). */
export const MAX_COUNT_UP_DIGITS = 15;

const PROGRESS_STEPS = 1_000_000n;

interface ParsedNumber {
  digits: string;
  decimals: number;
  separator: string | null;
  integerDigits: number;
}

function parse(numberPart: string): ParsedNumber {
  const separator = numberPart.includes('，') ? '，' : numberPart.includes(',') ? ',' : null;
  const plain = numberPart.replace(/[,，]/g, '');
  const dot = plain.indexOf('.');
  const intPart = dot < 0 ? plain : plain.slice(0, dot);
  const decPart = dot < 0 ? '' : plain.slice(dot + 1);
  return { digits: intPart + decPart, decimals: decPart.length, separator, integerDigits: intPart.length };
}

function group(intDigits: string, separator: string): string {
  let out = '';
  for (let i = 0; i < intDigits.length; i += 1) {
    if (i > 0 && (intDigits.length - i) % 3 === 0) out += separator;
    out += intDigits[i];
  }
  return out;
}

/** True when the Number_Part counts up: non-empty, at most 15 integer digits, no leading zero. */
export function countUpEligible(parts: ValueParts): boolean {
  if (!/^\d/.test(parts.number)) return false;
  const p = parse(parts.number);
  const intDigits = p.digits.slice(0, p.integerDigits);
  return p.integerDigits <= MAX_COUNT_UP_DIGITS && !/^0\d/.test(intDigits);
}

/**
 * Number_Part at progress `p` in [0, 1]: the value times `p`, rounded down to
 * the source decimals, with the source separator. Exact at 1, monotonic in `p`.
 */
export function formatCountUp(numberPart: string, progress: number): string {
  const p = Number.isFinite(progress) ? Math.min(1, Math.max(0, progress)) : 0;
  if (p >= 1 || !/^\d/.test(numberPart)) return numberPart;
  const parsed = parse(numberPart);
  const steps = BigInt(Math.floor(p * Number(PROGRESS_STEPS)));
  const shown = (BigInt(parsed.digits) * steps) / PROGRESS_STEPS;
  const s = shown.toString().padStart(parsed.decimals + 1, '0');
  const intDigits = s.slice(0, s.length - parsed.decimals);
  const decDigits = s.slice(s.length - parsed.decimals);
  const intText = parsed.separator ? group(intDigits, parsed.separator) : intDigits;
  return parsed.decimals > 0 ? `${intText}.${decDigits}` : intText;
}
