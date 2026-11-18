/**
 * Decimal input helpers that accept both "." and "," as the decimal separator.
 *
 * Phones set to a German (or other European) locale show a "," key on the
 * decimal keypad. A native `type="number"` input then rejects "12,50" and
 * reports an empty value, so amount fields use `type="text"` with
 * `inputMode="decimal"` and go through these helpers instead.
 */

/**
 * Cleans raw keystrokes into a partial decimal string: digits plus at most one
 * separator. The separator the user typed is kept so the field shows what they
 * entered ("12,5" stays "12,5").
 */
export function sanitizeDecimalInput(raw: string, maxDecimals = 2): string {
  let result = '';
  let separatorSeen = false;
  let decimals = 0;

  for (const char of raw) {
    if (char >= '0' && char <= '9') {
      if (separatorSeen) {
        if (decimals >= maxDecimals) continue;
        decimals++;
      }
      result += char;
    } else if ((char === '.' || char === ',') && !separatorSeen) {
      separatorSeen = true;
      result += result === '' ? `0${char}` : char;
    }
  }

  return result;
}

/** Parses a decimal string that may use "," or "." as separator. NaN if empty or invalid. */
export function parseDecimal(value: string | number | null | undefined): number {
  if (typeof value === 'number') return value;
  if (value == null) return NaN;
  const normalized = value.trim().replace(',', '.');
  if (normalized === '' || !/^\d*\.?\d*$/.test(normalized) || normalized === '.') return NaN;
  return parseFloat(normalized);
}
