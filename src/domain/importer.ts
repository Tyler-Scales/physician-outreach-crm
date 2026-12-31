import { normaliseName, type ImportRow } from './csv';
import type { Physician, ReferralMonth } from './types';

export interface ImportPlan {
  /** Physicians in the file that are not in the directory yet. */
  newPhysicians: Physician[];
  referrals: ReferralMonth[];
  matchedPhysicians: number;
}

/**
 * Match imported rows to the directory. NPI wins when both sides have one;
 * otherwise names are compared with titles and punctuation removed.
 */
export function planImport(rows: ImportRow[], physicians: Physician[]): ImportPlan {
  const byNpi = new Map<string, Physician>();
  const byName = new Map<string, Physician>();
  const keys = new Set<string>();
  for (const p of physicians) {
    keys.add(p.key);
    if (p.npi) byNpi.set(p.npi, p);
    const n = normaliseName(p.name);
    if (n && !byName.has(n)) byName.set(n, p);
  }

  const newPhysicians: Physician[] = [];
  const matched = new Set<string>();
  const totals = new Map<string, ReferralMonth>();

  for (const row of rows) {
    const nameKey = normaliseName(row.name);
    let physician = (row.npi && byNpi.get(row.npi)) || (nameKey && byName.get(nameKey)) || undefined;

    if (!physician) {
      let key = row.npi || `P-${nameKey.replace(/ /g, '-') || 'unknown'}`;
      for (let n = 2; keys.has(key); n++) key = `${row.npi || `P-${nameKey.replace(/ /g, '-')}`}-${n}`;
      physician = {
        key,
        name: row.name || `NPI ${row.npi}`,
        npi: row.npi,
        specialty: row.specialty,
        practice: row.practice,
        city: row.city,
        phone: '',
        email: '',
        status: 'Active',
        owner: '',
      };
      keys.add(key);
      if (row.npi) byNpi.set(row.npi, physician);
      if (nameKey) byName.set(nameKey, physician);
      newPhysicians.push(physician);
    } else if (!newPhysicians.includes(physician)) {
      matched.add(physician.key);
    }

    const id = `${physician.key}|${row.month}`;
    const existing = totals.get(id);
    if (existing) existing.count += row.count;
    else totals.set(id, { physicianKey: physician.key, month: row.month, count: row.count });
  }

  return { newPhysicians, referrals: [...totals.values()], matchedPhysicians: matched.size };
}
