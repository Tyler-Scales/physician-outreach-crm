import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createSharePointStore, type TableService } from '../src/data/sharepointStore';
import { buildPriorities } from '../src/domain/scoring';
import { OUTREACH_TYPES } from '../src/domain/types';

const read = (file: string) => readFileSync(`teams-agent/${file}`, 'utf8');
const row = JSON.parse(read('example-row.json')) as Record<string, string>;

const list = (rows: object[]) =>
  ({ getAll: async () => ({ success: true, data: rows }) }) as unknown as TableService;

describe('Teams agent', () => {
  it('writes rows the app loads and ranks', async () => {
    const store = createSharePointStore(
      {
        physicians: list([{ ID: 1, Title: 'Sample Physician', PhysicianKey: row.PhysicianKey, Status: 'Active' }]),
        referrals: list([]),
        activities: list([{ ...row, ID: 1 }]),
      },
      null,
    );
    const data = await store.load();
    expect(data.outreach).toEqual([
      {
        id: '1',
        physicianKey: row.PhysicianKey,
        date: row.ActivityDate,
        type: row.ActivityType,
        notes: row.Notes,
        nextStep: row.NextStep,
        nextStepDate: row.NextStepDate,
        loggedBy: row.LoggedBy,
      },
    ]);
    const [item] = buildPriorities(data.physicians, data.referrals, data.outreach, '2026-01-20');
    expect(item.lastContact).toBe(row.ActivityDate);
    expect(item.openNextStep).toEqual({ text: row.NextStep, date: row.NextStepDate });
  });

  it('uses the same columns and activity types as the app', () => {
    const schema = JSON.parse(readFileSync('lists.schema.json', 'utf8'));
    const columns = schema.lists.find((l: { role: string }) => l.role === 'activities').columns.map((c: { name: string }) => c.name);
    expect(Object.keys(row).sort()).toEqual(['Title', ...columns].sort());
    expect(read('instructions.txt')).toContain(`exactly one of: ${OUTREACH_TYPES.join(', ')}.`);
    expect(read('SETUP.md')).toContain(`createArray(${OUTREACH_TYPES.map((t) => `'${t}'`).join(',')})`);
  });
});
