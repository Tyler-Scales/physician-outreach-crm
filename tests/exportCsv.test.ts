import { describe, expect, it } from 'vitest';
import { parseCsv } from '../src/domain/csv';
import { outreachCsv } from '../src/domain/exportCsv';
import type { Outreach, Physician } from '../src/domain/types';

const ana: Physician = {
  key: 'P-ana', name: 'Dr. Ana Reyes', npi: '', specialty: 'Family Medicine', practice: 'Reyes, Ortiz & Co', city: '', phone: '', email: '', status: 'Active', owner: '',
};
const entry = (id: string, date: string, extra: Partial<Outreach> = {}): Outreach => ({
  id, physicianKey: 'P-ana', date, type: 'Visit', notes: '', nextStep: '', nextStepDate: '', loggedBy: '', ...extra,
});

describe('outreachCsv', () => {
  it('lists every entry newest first, with the physician details', () => {
    const rows = parseCsv(outreachCsv([entry('1', '2026-12-01'), entry('2', '2027-01-01', { type: 'Lunch' }), entry('10', '2026-12-01', { type: 'Call' })], [ana]));
    expect(rows.slice(1).map((r) => [r[0], r[1]])).toEqual([['2027-01-01', 'Lunch'], ['2026-12-01', 'Call'], ['2026-12-01', 'Visit']]);
    expect(rows[1].slice(2, 6)).toEqual(['Dr. Ana Reyes', '', 'Family Medicine', 'Reyes, Ortiz & Co']);
  });
  it('keeps commas, quotes and line breaks in notes', () => {
    const notes = 'Said "call back", then\nasked about hours';
    expect(parseCsv(outreachCsv([entry('1', '2026-12-01', { notes })], [ana]))[1][7]).toBe(notes);
  });
  it('keeps entries whose physician is gone', () => {
    expect(parseCsv(outreachCsv([entry('1', '2026-12-01', { physicianKey: 'P-old' })], [ana]))[1][2]).toBe('Not in directory (P-old)');
  });
  it('stops a note running as a spreadsheet formula', () => {
    expect(parseCsv(outreachCsv([entry('1', '2026-12-01', { notes: '=1+1', nextStep: '- call' })], [ana]))[1].slice(7, 9)).toEqual(["'=1+1", "'- call"]);
  });
});
