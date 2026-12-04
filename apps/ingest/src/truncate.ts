/**
 * The string cut to at most `max` UTF-16 code units, never splitting a
 * surrogate pair: an oversized value is trimmed, not rejected (ADR 0003).
 */
export const truncate = (value: string, max: number): string => {
  if (value.length <= max) return value;
  const end = /[\uD800-\uDBFF]/.test(value.charAt(max - 1)) ? max - 1 : max;
  return value.slice(0, end);
};
