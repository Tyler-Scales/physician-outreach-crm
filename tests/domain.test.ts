import { describe, expect, it } from 'vitest';
import { parseCsv, readReferralCsv, normaliseName } from '../src/domain/csv';
import { addDays, addMonths, daysBetween, monthsEndingAt, parseMonth } from '../src/domain/dates';
import { planImport } from '../src/domain/importer';
import { anchorMonth, buildPriorities } from '../src/domain/scoring';
import type { Outreach, Physician, ReferralMonth } from '../src/domain/types';
import { buildSampleData } from '../src/data/sampleData';

const doc = (key: string, name = key, extra: Partial<Physician> = {}): Physician => ({
  key, name, npi: '', specialty: '', practice: '', city: '', phone: '', email: '', status: 'Active', owner: '', ...extra,
});
const series = (key: string, anchor: string, counts: number[]): ReferralMonth[] =>
  monthsEndingAt(anchor, counts.length).map((month, i) => ({ physicianKey: key, month, count: counts[i] })).filter((r) => r.count > 0);
const touch = (key: string, date: string, extra: Partial<Outreach> = {}): Outreach => ({
  id: `${key}-${date}`, physicianKey: key, date, type: 'Visit', notes: 'n', nextStep: '', nextStepDate: '', loggedBy: '', ...extra,
});

describe('dates', () => {
  it('adds months across year boundaries', () => {
    expect(addMonths('2026-11', 2)).toBe('2027-01');
    expect(addMonths('2026-01', -1)).toBe('2025-12');
    expect(addMonths('2026-03', -15)).toBe('2024-12');
  });
  it('lists months ending at an anchor', () => {
    expect(monthsEndingAt('2026-02', 4)).toEqual(['2025-11', '2025-12', '2026-01', '2026-02']);
  });
  it('counts days and adds days', () => {
    expect(daysBetween('2026-12-01', '2026-12-13')).toBe(12);
    expect(daysBetween('2026-12-13', '2026-12-01')).toBe(-12);
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
  });
  it('reads the month formats exports use', () => {
    expect(parseMonth('2026-11')).toBe('2026-11');
    expect(parseMonth('2026-11-03')).toBe('2026-11');
    expect(parseMonth('11/3/2026')).toBe('2026-11');
    expect(parseMonth('3/2026')).toBe('2026-03');
    expect(parseMonth('Nov 2026')).toBe('2026-11');
    expect(parseMonth('September 2026')).toBe('2026-09');
    expect(parseMonth('13/2026')).toBeNull();
    expect(parseMonth('soon')).toBeNull();
  });
});

describe('csv', () => {
  it('parses quotes, commas inside quotes and CRLF', () => {
    expect(parseCsv('a,b\r\n"x, y","he said ""hi"""\r\n')).toEqual([['a', 'b'], ['x, y', 'he said "hi"']]);
  });
  it('reads counts and merges duplicate physician-months', () => {
    const r = readReferralCsv('Physician,Month,Referrals\nDr. Ana Reyes,2026-10,5\nAna Reyes MD,Oct 2026,2\nDr. Bo Li,2026-10,1');
    expect(r.errors).toEqual([]);
    expect(r.rows).toHaveLength(2);
    expect(r.rows.find((x) => x.name === 'Dr. Ana Reyes')?.count).toBe(7);
  });
  it('counts one per line when there is no count column', () => {
    const r = readReferralCsv('Referring Provider,Referral Date\nDr. Bo Li,10/02/2026\nDr. Bo Li,10/19/2026\nDr. Bo Li,11/01/2026');
    expect(r.rows.map((x) => [x.month, x.count])).toEqual([['2026-10', 2], ['2026-11', 1]]);
  });
  it('refuses files with patient columns', () => {
    const r = readReferralCsv('Physician,Month,Patient Name,MRN\nDr. Bo Li,2026-10,Jane,123');
    expect(r.rows).toEqual([]);
    expect(r.errors[0]).toMatch(/patient information/);
    expect(readReferralCsv('Physician,Month,DOB\nA,2026-10,1/1/1950').errors).toHaveLength(1);
  });
  it('explains missing columns and skips bad lines', () => {
    expect(readReferralCsv('Foo,Bar\n1,2').errors).toHaveLength(2);
    const r = readReferralCsv('NPI,Month,Count\n1234567890,2026-10,4\n1234567890,never,4\n1234567890,2026-11,x\n,2026-11,2');
    expect(r.rows).toHaveLength(1);
    expect(r.skipped).toHaveLength(3);
  });
  it('normalises names', () => {
    expect(normaliseName('Dr. Ana  Reyes, MD')).toBe('ana reyes');
    expect(normaliseName('Rosalind Petty, NP')).toBe('rosalind petty');
  });
});

describe('import planning', () => {
  it('matches by NPI first, then name, and creates the rest', () => {
    const directory = [doc('1111111111', 'Dr. Ana Reyes', { npi: '1111111111' }), doc('P-bo-li', 'Dr. Bo Li')];
    const { rows } = readReferralCsv(
      'Physician,NPI,Month,Referrals\nA. Reyes,1111111111,2026-10,5\nBo Li MD,,2026-10,2\nDr. Cy Day,,2026-10,3\nDr. Cy Day,,2026-11,1',
    );
    const plan = planImport(rows, directory);
    expect(plan.matchedPhysicians).toBe(2);
    expect(plan.newPhysicians.map((p) => p.name)).toEqual(['Dr. Cy Day']);
    expect(plan.referrals).toHaveLength(4);
    expect(plan.referrals.filter((r) => r.physicianKey === plan.newPhysicians[0].key)).toHaveLength(2);
    expect(plan.referrals.find((r) => r.physicianKey === '1111111111')?.count).toBe(5);
  });
});

describe('priorities', () => {
  const today = '2026-12-13';
  const anchor = '2026-11';

  it('anchors on the newest month of data', () => {
    expect(anchorMonth([{ physicianKey: 'a', month: '2026-09', count: 1 }, { physicianKey: 'a', month: '2026-11', count: 1 }], today)).toBe('2026-11');
    expect(anchorMonth([], today)).toBe('2026-11');
  });

  it('ranks a sharp decline above a steady referrer', () => {
    const physicians = [doc('steady'), doc('drop')];
    const referrals = [...series('steady', anchor, [5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5]), ...series('drop', anchor, [10, 10, 10, 10, 10, 10, 10, 10, 10, 3, 2, 1])];
    const outreach = [touch('steady', '2026-12-01'), touch('drop', '2026-12-01')];
    const [first, second] = buildPriorities(physicians, referrals, outreach, today);
    expect(first.physician.key).toBe('drop');
    expect(first.prior3).toBe(30);
    expect(first.recent3).toBe(6);
    expect(first.changePct).toBe(-80);
    expect(first.reasons[0]).toEqual({ kind: 'decline', text: 'Referrals down 80% (30 to 6)' });
    expect(first.score).toBe(60);
    expect(second.score).toBe(0);
  });

  it('ignores small dips and tiny volumes', () => {
    const referrals = [...series('a', anchor, [5, 5, 5, 5, 5, 4]), ...series('b', anchor, [1, 0, 1, 0, 0, 0])];
    const items = buildPriorities([doc('a'), doc('b')], referrals, [touch('a', '2026-12-10'), touch('b', '2026-12-10')], today);
    expect(items.every((i) => !i.reasons.some((r) => r.kind === 'decline'))).toBe(true);
  });

  it('flags follow-ups that are due and leaves later ones alone', () => {
    const referrals = [...series('due', anchor, [2, 2, 2, 2, 2, 2]), ...series('later', anchor, [2, 2, 2, 2, 2, 2])];
    const outreach = [
      touch('due', '2026-12-01', { nextStep: 'Send hours', nextStepDate: '2026-12-10' }),
      touch('later', '2026-12-01', { nextStep: 'Lunch', nextStepDate: '2027-01-20' }),
    ];
    const items = buildPriorities([doc('due'), doc('later')], referrals, outreach, today);
    const due = items.find((i) => i.physician.key === 'due')!;
    expect(due.reasons.find((r) => r.kind === 'followup')?.text).toBe('Follow-up: Send hours, 3 days overdue');
    expect(items.find((i) => i.physician.key === 'later')!.reasons.some((r) => r.kind === 'followup')).toBe(false);
  });

  it('closes a next step once a newer activity is logged', () => {
    const outreach = [touch('a', '2026-11-01', { nextStep: 'Call back', nextStepDate: '2026-11-05' }), touch('a', '2026-12-05')];
    const [item] = buildPriorities([doc('a')], series('a', anchor, [2, 2, 2, 2, 2, 2]), outreach, today);
    expect(item.openNextStep).toBeNull();
    expect(item.lastContact).toBe('2026-12-05');
    expect(item.daysSinceContact).toBe(8);
  });

  it('flags long gaps, new referrers and growth', () => {
    const referrals = [
      ...series('gap', anchor, [3, 3, 3, 3, 3, 3]),
      ...series('never', anchor, [3, 3, 3, 3, 3, 3]),
      ...series('new', anchor, [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 2]),
      ...series('grow', anchor, [4, 4, 4, 6, 7, 8]),
    ];
    const outreach = [touch('gap', '2026-08-01'), touch('new', '2026-12-10'), touch('grow', '2026-12-10')];
    const items = buildPriorities([doc('gap'), doc('never'), doc('new'), doc('grow')], referrals, outreach, today);
    const kinds = (k: string) => items.find((i) => i.physician.key === k)!.reasons.map((r) => r.kind);
    expect(kinds('gap')).toContain('nocontact');
    expect(items.find((i) => i.physician.key === 'gap')!.reasons.find((r) => r.kind === 'nocontact')!.text).toBe('No contact in 134 days');
    expect(kinds('never')).toContain('nocontact');
    expect(kinds('new')).toEqual(['new']);
    expect(kinds('grow')).toContain('growing');
  });

  it('leaves inactive physicians off the list and prospects without referrals unflagged', () => {
    const items = buildPriorities([doc('x', 'x', { status: 'Inactive' }), doc('p', 'p', { status: 'Prospect' })], series('x', anchor, [9, 9, 9, 1, 1, 1]), [], today);
    expect(items.map((i) => i.physician.key)).toEqual(['p']);
    expect(items[0].score).toBe(0);
  });

  it('ignores referral months outside the 12-month window', () => {
    const [item] = buildPriorities([doc('a')], [{ physicianKey: 'a', month: '2024-01', count: 50 }, { physicianKey: 'a', month: '2026-11', count: 2 }], [], today);
    expect(item.total12).toBe(2);
  });
});

describe('sample data', () => {
  it('is deterministic and produces a useful priority list', () => {
    const a = buildSampleData('2026-12-13');
    const b = buildSampleData('2026-12-13');
    expect(a).toEqual(b);
    const items = buildPriorities(a.physicians, a.referrals, a.outreach, '2026-12-13');
    const flagged = items.filter((i) => i.score > 0);
    expect(flagged.length).toBeGreaterThanOrEqual(8);
    expect(flagged.length).toBeLessThan(items.length);
    expect(flagged[0].reasons.some((r) => r.kind === 'decline')).toBe(true);
    expect(a.referrals.every((r) => /^\d{4}-\d{2}$/.test(r.month) && r.month <= '2026-11')).toBe(true);
  });
});
