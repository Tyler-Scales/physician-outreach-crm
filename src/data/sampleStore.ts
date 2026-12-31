import { todayIso } from '../domain/dates';
import { buildSampleData } from './sampleData';
import type { Store } from './store';

/** Sample data held in memory. Changes last until the page is reloaded. */
export function createSampleStore(): Store {
  const data = buildSampleData(todayIso());
  let nextId = 1;

  return {
    mode: 'sample',

    async load() {
      return {
        physicians: data.physicians.map((p) => ({ ...p })),
        referrals: data.referrals.map((r) => ({ ...r })),
        outreach: data.outreach.map((o) => ({ ...o })),
      };
    },

    async savePhysician(physician, isNew) {
      const index = data.physicians.findIndex((p) => p.key === physician.key);
      if (isNew || index < 0) data.physicians.push({ ...physician });
      else data.physicians[index] = { ...physician };
      return physician;
    },

    async upsertReferrals(rows) {
      let added = 0;
      let updated = 0;
      for (const row of rows) {
        const existing = data.referrals.find((r) => r.physicianKey === row.physicianKey && r.month === row.month);
        if (existing) {
          if (existing.count !== row.count) {
            existing.count = row.count;
            updated++;
          }
        } else {
          data.referrals.push({ ...row });
          added++;
        }
      }
      return { added, updated };
    },

    async addOutreach(entry) {
      const saved = { ...entry, id: `local-${nextId++}` };
      data.outreach.push(saved);
      return saved;
    },

    async currentUserName() {
      return 'Jordan Ellis';
    },
  };
}
