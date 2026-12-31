import { parseMonth } from './dates';

/** One aggregated row from a referral export: a physician, a month, a count. */
export interface ImportRow {
  npi: string;
  name: string;
  month: string;
  count: number;
  specialty: string;
  practice: string;
  city: string;
}

export interface ImportResult {
  rows: ImportRow[];
  /** Problems that stop the import. */
  errors: string[];
  /** Lines left out, with the reason. */
  skipped: string[];
  /** Data lines read from the file. */
  linesRead: number;
}

const PHI_HEADER = /patient|\bmrn\b|medical.?record|\bdob\b|birth|\bssn\b|social.?sec|member|subscriber|diagnos|\bicd\b|\baccount\b|\bencounter\b|\bvisit.?id\b/i;

const HEADER_ALIASES: Record<string, RegExp> = {
  npi: /^(referring[ _]?)?(provider[ _]?|physician[ _]?)?npi$/i,
  name: /^(referring[ _]?)?(physician|provider|doctor)([ _]?name)?$|^name$/i,
  month: /^(referral[ _]?)?(month|period|date)$/i,
  count: /^(referral[ _]?)?(count|referrals|volume|total)$/i,
  specialty: /^special(ty|ity)$/i,
  practice: /^(practice|clinic|group|organization)([ _]?name)?$/i,
  city: /^(city|town|location)$/i,
};

/** Split CSV text into rows of fields. Handles quoted fields, doubled quotes and CRLF. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let field = '';
  let row: string[] = [];
  let quoted = false;
  const src = text.replace(/^﻿/, '');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',' || ch === '\t') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(field);
      field = '';
      if (row.some((f) => f.trim() !== '')) rows.push(row);
      row = [];
    } else field += ch;
  }
  row.push(field);
  if (row.some((f) => f.trim() !== '')) rows.push(row);
  return rows;
}

/**
 * Read a referral export into monthly counts per physician.
 *
 * Needs a physician column (NPI or name) and a month or date column. A count
 * column is optional: without one, each line counts as one referral, so a
 * line-per-referral export works as long as it carries no patient details.
 * Lines for the same physician and month are added together.
 */
export function readReferralCsv(text: string): ImportResult {
  const result: ImportResult = { rows: [], errors: [], skipped: [], linesRead: 0 };
  const table = parseCsv(text);
  if (table.length < 2) {
    result.errors.push('The file needs a header line and at least one line of data.');
    return result;
  }

  const headers = table[0].map((h) => h.trim());
  const phi = headers.filter((h) => PHI_HEADER.test(h));
  if (phi.length) {
    result.errors.push(
      `This file has columns that look like patient information (${phi.join(', ')}). ` +
        'Remove them and export counts by physician and month only. Nothing was imported.',
    );
    return result;
  }

  const col: Record<string, number> = {};
  for (const [key, pattern] of Object.entries(HEADER_ALIASES)) {
    col[key] = headers.findIndex((h) => pattern.test(h));
  }
  if (col.npi < 0 && col.name < 0) result.errors.push('Add a column for the physician: "NPI" or "Physician".');
  if (col.month < 0) result.errors.push('Add a column for the month: "Month" or "Date".');
  if (result.errors.length) return result;

  const merged = new Map<string, ImportRow>();
  for (let i = 1; i < table.length; i++) {
    const line = table[i];
    result.linesRead++;
    const get = (key: string) => (col[key] >= 0 ? (line[col[key]] ?? '').trim() : '');
    const npi = get('npi').replace(/\D/g, '');
    const name = get('name');
    if (!npi && !name) {
      result.skipped.push(`Line ${i + 1}: no physician.`);
      continue;
    }
    const month = parseMonth(get('month'));
    if (!month) {
      result.skipped.push(`Line ${i + 1}: "${get('month')}" is not a month.`);
      continue;
    }
    let count = 1;
    if (col.count >= 0) {
      const raw = get('count').replace(/,/g, '');
      count = Number(raw);
      if (raw === '' || !Number.isFinite(count) || count < 0 || !Number.isInteger(count)) {
        result.skipped.push(`Line ${i + 1}: "${get('count')}" is not a whole number.`);
        continue;
      }
    }
    const id = `${npi || normaliseName(name)}|${month}`;
    const existing = merged.get(id);
    if (existing) existing.count += count;
    else merged.set(id, { npi, name, month, count, specialty: get('specialty'), practice: get('practice'), city: get('city') });
  }

  result.rows = [...merged.values()];
  if (!result.rows.length && !result.errors.length) result.errors.push('No usable lines were found in the file.');
  return result;
}

/** Lowercase, drop titles and punctuation, so "Dr. Ana Reyes, MD" matches "ana reyes". */
export function normaliseName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\b(dr|md|do|np|pa|pa-c|aprn|fnp|dnp)\b\.?/g, '')
    .replace(/[^a-z ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
