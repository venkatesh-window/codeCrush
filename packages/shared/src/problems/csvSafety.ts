const FORMULA_PREFIX_REGEX = /^[=+\-@\t\r]/;

/**
 * Neutralizes spreadsheet formula injection (CSV/Excel/Calc CWE-1236)
 * and safely wraps the value according to RFC 4180 CSV rules.
 */
export function sanitizeCsvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) {
    return '""';
  }
  const raw = String(value);
  const safe =
    FORMULA_PREFIX_REGEX.test(raw) || FORMULA_PREFIX_REGEX.test(raw.trimStart()) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function formatCsvRow(cells: Array<string | number | boolean | null | undefined>): string {
  return cells.map((cell) => sanitizeCsvCell(cell)).join(',');
}
