import type { Outreach, Physician } from './types';

const HEADERS = [
  'Date', 'Type', 'Physician', 'NPI', 'Specialty', 'Practice', 'City', 'Notes', 'Next step', 'Next step date', 'Logged by',
];

/** Quote when needed. Text a spreadsheet would run as a formula gets a leading apostrophe. */
function cell(value: string): string {
  const safe = /^\s*[=+\-@]/.test(value) ? `'${value}` : value;
  return /[",\r\n\t]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** Every logged visit, call, email, lunch and event as CSV, newest first. */
export function outreachCsv(outreach: Outreach[], physicians: Physician[]): string {
  const byKey = new Map(physicians.map((p) => [p.key, p]));
  const lines = [...outreach]
    .sort((a, b) => b.date.localeCompare(a.date) || Number(b.id) - Number(a.id) || 0)
    .map((o) => {
      const p = byKey.get(o.physicianKey);
      return [
        o.date,
        o.type,
        // Keep entries whose physician is no longer in the directory.
        p?.name ?? `Not in directory (${o.physicianKey})`,
        p?.npi ?? '',
        p?.specialty ?? '',
        p?.practice ?? '',
        p?.city ?? '',
        o.notes,
        o.nextStep,
        o.nextStepDate,
        o.loggedBy,
      ];
    });
  return [HEADERS, ...lines].map((fields) => fields.map(cell).join(',')).join('\r\n') + '\r\n';
}
