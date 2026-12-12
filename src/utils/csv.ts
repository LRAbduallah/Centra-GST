/**
 * Escapes a CSV cell value and neutralizes formula injection (OWASP CSV Injection).
 * Any string starting with =, +, -, @, tab, or CR is prefixed with a single quote.
 */
export function sanitizeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${neutralized.replace(/"/g, '""')}"`;
}
