/**
 * A finished number as a child writes it: 42, 1,020, 3/4 or 2.5. Returns it
 * without commas and spaces, or null for anything still to be worked out.
 */
export function plainNumber(typed: string): string | null {
  const text = typed.trim().replace(/\s*\/\s*/, '/');
  const whole = String.raw`(\d{1,3}(,\d{3})+|\d+)`;
  if (!new RegExp(`^\\$?${whole}(\\.\\d+)?(/\\d+)?$`).test(text)) return null;
  return text.replace(/[$,]/g, '');
}
