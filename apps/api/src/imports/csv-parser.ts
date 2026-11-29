import { BadRequestException } from '@nestjs/common';

function splitCsvLines(raw: string): string[][] {
  const input = raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i]!;
    const next = input[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      if (field.length > 0) {
        throw new BadRequestException('Malformed CSV: unexpected quote inside unquoted field.');
      }
      inQuotes = true;
      continue;
    }

    if (ch === ',') {
      row.push(field);
      field = '';
      continue;
    }

    if (ch === '\r' && next === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i += 1;
      continue;
    }

    if (ch === '\n' || ch === '\r') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      continue;
    }

    field += ch;
  }

  if (inQuotes) {
    throw new BadRequestException('Malformed CSV: unclosed quoted string.');
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((cells) => cells.some((cell) => cell.trim().length > 0));
}

export function parseCsvRecords(content: string): Array<Record<string, string>> {
  const rows = splitCsvLines(content);
  if (rows.length < 2) {
    throw new BadRequestException('CSV must contain a header row and at least one problem row.');
  }

  const headers = rows[0]!.map((header) => header.trim());
  if (headers.some((header) => header.length === 0)) {
    throw new BadRequestException('CSV header columns cannot be blank.');
  }

  return rows.slice(1).map((cells) => {
    const record: Record<string, string> = {};
    for (let idx = 0; idx < headers.length; idx += 1) {
      record[headers[idx]!] = (cells[idx] ?? '').trim();
    }
    return record;
  });
}
