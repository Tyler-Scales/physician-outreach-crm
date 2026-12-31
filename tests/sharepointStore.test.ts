import { describe, expect, it } from 'vitest';
import { createSharePointStore, type GetAllOptions, type TableService } from '../src/data/sharepointStore';

type Row = Record<string, unknown>;

/** Stands in for a CLI-generated list service, including paging and failures. */
function fakeList(pageSize = 1000) {
  const rows: Row[] = [];
  let nextId = 1;
  let fail = false;
  const calls: GetAllOptions[] = [];
  const service = {
    async getAll(options: GetAllOptions = {}) {
      calls.push(options);
      if (fail) return { success: false, data: [] as Row[], error: new Error('Access denied') };
      const start = options.skipToken ? Number(options.skipToken) : 0;
      const page = rows.slice(start, start + pageSize);
      const more = start + pageSize < rows.length;
      return { success: true, data: page, skipToken: more ? String(start + pageSize) : undefined };
    },
    async create(record: Row) {
      const row = { ...record, ID: nextId++ };
      rows.push(row);
      return { success: true, data: row };
    },
    async update(id: string, changes: Row) {
      const row = rows.find((r) => String(r.ID) === id);
      if (!row) return { success: false, data: {} as Row, error: { message: 'Item not found' } };
      Object.assign(row, changes);
      return { success: true, data: row };
    },
  };
  return { rows, calls, service: service as unknown as TableService, setFail: (v: boolean) => (fail = v) };
}

function setup(pageSize?: number) {
  const physicians = fakeList(pageSize);
  const referrals = fakeList(pageSize);
  const activities = fakeList(pageSize);
  const store = createSharePointStore(
    { physicians: physicians.service, referrals: referrals.service, activities: activities.service },
    async () => 'Jordan Ellis',
  );
  return { store, physicians, referrals, activities };
}

const ana = { key: '1111111111', name: 'Dr. Ana Reyes', npi: '1111111111', specialty: 'Family Medicine', practice: 'Reyes Family Practice', city: 'Cedar Fork', phone: '', email: '', status: 'Active' as const, owner: 'Jordan Ellis' };

describe('SharePoint store', () => {
  it('writes the column names from lists.schema.json and reads them back', async () => {
    const { store, physicians, referrals, activities } = setup();
    await store.load();
    await store.savePhysician(ana, true);
    await store.upsertReferrals([{ physicianKey: ana.key, month: '2026-11', count: 7 }]);
    await store.addOutreach({ physicianKey: ana.key, date: '2026-12-01', type: 'Lunch', notes: 'Met the team', nextStep: 'Send hours', nextStepDate: '2026-12-10', loggedBy: 'Jordan Ellis' });

    expect(physicians.rows[0]).toMatchObject({ Title: 'Dr. Ana Reyes', PhysicianKey: '1111111111', NPI: '1111111111', Status: 'Active', Owner: 'Jordan Ellis' });
    expect(referrals.rows[0]).toMatchObject({ Title: '1111111111|2026-11', PhysicianKey: '1111111111', Month: '2026-11', ReferralCount: 7 });
    expect(activities.rows[0]).toMatchObject({ PhysicianKey: '1111111111', ActivityDate: '2026-12-01', ActivityType: 'Lunch', NextStep: 'Send hours', NextStepDate: '2026-12-10' });

    const data = await store.load();
    expect(data.physicians).toEqual([ana]);
    expect(data.referrals).toEqual([{ physicianKey: ana.key, month: '2026-11', count: 7 }]);
    expect(data.outreach[0]).toMatchObject({ id: '1', type: 'Lunch', date: '2026-12-01', nextStep: 'Send hours' });
  });

  it('replaces a month that already exists and skips unchanged counts', async () => {
    const { store, referrals } = setup();
    await store.upsertReferrals([{ physicianKey: 'a', month: '2026-10', count: 4 }]);
    await store.load();
    const outcome = await store.upsertReferrals([
      { physicianKey: 'a', month: '2026-10', count: 9 },
      { physicianKey: 'a', month: '2026-11', count: 2 },
    ]);
    expect(outcome).toEqual({ added: 1, updated: 1 });
    expect(await store.upsertReferrals([{ physicianKey: 'a', month: '2026-10', count: 9 }])).toEqual({ added: 0, updated: 0 });
    expect(referrals.rows.map((r) => r.ReferralCount)).toEqual([9, 2]);
  });

  it('updates an existing physician instead of adding a duplicate', async () => {
    const { store, physicians } = setup();
    await store.savePhysician(ana, true);
    await store.load();
    await store.savePhysician({ ...ana, owner: 'Renee Dawkins', status: 'Inactive' }, false);
    expect(physicians.rows).toHaveLength(1);
    expect(physicians.rows[0]).toMatchObject({ Owner: 'Renee Dawkins', Status: 'Inactive' });
  });

  it('follows skip tokens until every page is read', async () => {
    const { store, referrals } = setup(2);
    for (let i = 1; i <= 5; i++) await store.upsertReferrals([{ physicianKey: 'a', month: `2026-0${i}`, count: i }]);
    const data = await store.load();
    expect(data.referrals).toHaveLength(5);
    expect(referrals.calls.filter((c) => c.skipToken).length).toBe(2);
  });

  it('tolerates messy rows: dates with times, choice objects, unknown values', async () => {
    const { store, physicians, referrals, activities } = setup();
    physicians.rows.push({ ID: 9, Title: 'Dr. X', PhysicianKey: '', Status: { Value: 'Prospect' } });
    referrals.rows.push({ ID: 1, PhysicianKey: '9', Month: '2026-11-01T00:00:00Z', ReferralCount: '3' }, { ID: 2, PhysicianKey: '', Month: '', ReferralCount: null });
    activities.rows.push({ ID: 1, PhysicianKey: '9', ActivityDate: '2026-12-01T05:00:00Z', ActivityType: 'Fax' });
    const data = await store.load();
    expect(data.physicians[0]).toMatchObject({ key: '9', status: 'Prospect', npi: '' });
    expect(data.referrals).toEqual([{ physicianKey: '9', month: '2026-11', count: 3 }]);
    expect(data.outreach[0]).toMatchObject({ date: '2026-12-01', type: 'Visit' });
  });

  it('reports which list failed and why', async () => {
    const { store, referrals } = setup();
    referrals.setFail(true);
    await expect(store.load()).rejects.toThrow('Could not read the "Outreach Referrals" list. Access denied');
  });

  it('returns the signed-in name', async () => {
    expect(await setup().store.currentUserName()).toBe('Jordan Ellis');
  });
});
