import { addMonths, daysBetween, monthsEndingAt } from './dates';
import type { Outreach, Physician, ReferralMonth } from './types';

export type ReasonKind = 'decline' | 'followup' | 'nocontact' | 'new' | 'growing' | 'top';

export interface Reason {
  kind: ReasonKind;
  text: string;
}

export interface PriorityItem {
  physician: Physician;
  score: number;
  reasons: Reason[];
  /** Referrals in the latest three months of data. */
  recent3: number;
  /** Referrals in the three months before that. */
  prior3: number;
  /** Percent change from prior3 to recent3, or null when prior3 is zero. */
  changePct: number | null;
  /** Monthly counts for the last 12 months of data, oldest first. */
  last12: number[];
  total12: number;
  lastContact: string | null;
  daysSinceContact: number | null;
  openNextStep: { text: string; date: string } | null;
}

/** Items at or above this score are worth acting on this week; the rest are worth watching. */
export const ACT_NOW_SCORE = 30;

/** Latest month that has referral data. Falls back to the month before `today`. */
export function anchorMonth(referrals: ReferralMonth[], today: string): string {
  let latest = '';
  for (const r of referrals) if (r.month > latest) latest = r.month;
  return latest || addMonths(today.slice(0, 7), -1);
}

/**
 * Rank physicians by how much they need attention this week.
 *
 * The rules are deliberately simple so a liaison can see why someone is on the
 * list. Trends compare the latest three months of data with the three before,
 * anchored on the newest month imported rather than on today's date, because
 * referral exports usually lag.
 */
export function buildPriorities(
  physicians: Physician[],
  referrals: ReferralMonth[],
  outreach: Outreach[],
  today: string,
): PriorityItem[] {
  const anchor = anchorMonth(referrals, today);
  const months = monthsEndingAt(anchor, 12);
  const monthIndex = new Map(months.map((m, i) => [m, i]));

  const counts = new Map<string, number[]>();
  for (const r of referrals) {
    const i = monthIndex.get(r.month);
    if (i === undefined) continue;
    let arr = counts.get(r.physicianKey);
    if (!arr) counts.set(r.physicianKey, (arr = new Array(12).fill(0)));
    arr[i] += r.count;
  }

  const byPhysician = new Map<string, Outreach[]>();
  for (const o of outreach) {
    const list = byPhysician.get(o.physicianKey);
    if (list) list.push(o);
    else byPhysician.set(o.physicianKey, [o]);
  }

  const active = physicians.filter((p) => p.status !== 'Inactive');
  const totals = active
    .map((p) => sum(counts.get(p.key) ?? []))
    .filter((t) => t > 0)
    .sort((a, b) => b - a);
  const topCount = Math.max(1, Math.ceil(totals.length * 0.1));
  const topThreshold = totals.length ? totals[Math.min(topCount, totals.length) - 1] : Infinity;

  const items: PriorityItem[] = active.map((physician) => {
    const last12 = counts.get(physician.key) ?? new Array(12).fill(0);
    const recent3 = sum(last12.slice(9));
    const prior3 = sum(last12.slice(6, 9));
    const total12 = sum(last12);
    const changePct = prior3 > 0 ? Math.round(((recent3 - prior3) / prior3) * 100) : null;

    const history = (byPhysician.get(physician.key) ?? []).slice().sort((a, b) => (a.date < b.date ? 1 : -1));
    const latest = history[0];
    const lastContact = latest ? latest.date : null;
    const daysSinceContact = lastContact ? daysBetween(lastContact, today) : null;
    // A next step stays open until a newer activity is logged for the physician.
    const openNextStep = latest && latest.nextStep ? { text: latest.nextStep, date: latest.nextStepDate } : null;

    const reasons: Reason[] = [];
    let score = 0;

    if (prior3 >= 3 && recent3 < prior3 * 0.8) {
      score += Math.min(60, (prior3 - recent3) * 4);
      reasons.push({ kind: 'decline', text: `Referrals down ${Math.abs(changePct!)}% (${prior3} to ${recent3})` });
    }

    if (openNextStep) {
      const due = openNextStep.date ? daysBetween(today, openNextStep.date) : null;
      if (due === null || due <= 7) {
        score += 30;
        const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;
        const when = due === null ? '' : due < 0 ? `, ${days(-due)} overdue` : due === 0 ? ', due today' : `, due in ${days(due)}`;
        reasons.push({ kind: 'followup', text: `Follow-up: ${openNextStep.text}${when}` });
      }
    }

    if (total12 > 0) {
      if (daysSinceContact === null) {
        score += 20;
        reasons.push({ kind: 'nocontact', text: 'No outreach logged yet' });
      } else if (daysSinceContact > 90) {
        score += 20;
        reasons.push({ kind: 'nocontact', text: `No contact in ${daysSinceContact} days` });
      } else if (daysSinceContact > 60) {
        score += 10;
        reasons.push({ kind: 'nocontact', text: `No contact in ${daysSinceContact} days` });
      }
    }

    if (prior3 === 0 && recent3 >= 2 && sum(last12.slice(0, 6)) === 0) {
      score += 15;
      reasons.push({ kind: 'new', text: `New referrer (${recent3} in the last 3 months)` });
    }

    if (prior3 >= 3 && recent3 >= prior3 * 1.25) {
      score += 5;
      reasons.push({ kind: 'growing', text: `Referrals up ${changePct}% (${prior3} to ${recent3})` });
    }

    if (total12 >= topThreshold && total12 > 0 && (daysSinceContact === null || daysSinceContact > 60)) {
      score += 10;
      reasons.push({ kind: 'top', text: `Top referrer (${total12} in 12 months)` });
    }

    return { physician, score, reasons, recent3, prior3, changePct, last12, total12, lastContact, daysSinceContact, openNextStep };
  });

  return items.sort((a, b) => b.score - a.score || b.total12 - a.total12 || a.physician.name.localeCompare(b.physician.name));
}

function sum(values: number[]): number {
  let t = 0;
  for (const v of values) t += v;
  return t;
}
