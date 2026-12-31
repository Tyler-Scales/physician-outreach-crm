import { addDays, addMonths, monthsEndingAt } from '../domain/dates';
import type { Outreach, OutreachType, Physician, ReferralMonth } from '../domain/types';
import type { AppData } from './store';

/*
 * Invented physicians, practices and towns, so the app can be explored before
 * it is connected to a hospital's lists. None of this is real data.
 */

type Pattern = 'steady' | 'decline' | 'sharpDecline' | 'growing' | 'new' | 'low' | 'none';

interface Seed {
  name: string;
  specialty: string;
  practice: string;
  city: string;
  base: number;
  pattern: Pattern;
  owner: string;
  /** Days before today of the latest outreach, or null for none. */
  lastContactDaysAgo: number | null;
  nextStep?: { text: string; inDays: number };
  status?: Physician['status'];
}

const SEEDS: Seed[] = [
  { name: 'Dr. Marisol Okafor', specialty: 'Family Medicine', practice: 'Pine Hollow Family Medicine', city: 'Cedar Fork', base: 14, pattern: 'sharpDecline', owner: 'Jordan Ellis', lastContactDaysAgo: 112 },
  { name: 'Dr. Daniel Whitcombe', specialty: 'Internal Medicine', practice: 'Marlow Creek Internal Medicine', city: 'Marlow Creek', base: 11, pattern: 'steady', owner: 'Jordan Ellis', lastContactDaysAgo: 21 },
  { name: 'Dr. Priya Raman', specialty: 'Orthopedics', practice: 'Tri-County Orthopedics', city: 'Dunmore', base: 9, pattern: 'decline', owner: 'Renee Dawkins', lastContactDaysAgo: 48, nextStep: { text: 'Send the new imaging hours', inDays: -3 } },
  { name: 'Dr. Hank Castellanos', specialty: 'Family Medicine', practice: 'Castellanos Family Practice', city: 'Tannery Hill', base: 8, pattern: 'growing', owner: 'Jordan Ellis', lastContactDaysAgo: 35 },
  { name: 'Dr. Lenora Biggs', specialty: 'Pediatrics', practice: 'Little Creek Pediatrics', city: 'Cedar Fork', base: 6, pattern: 'steady', owner: 'Renee Dawkins', lastContactDaysAgo: 75 },
  { name: 'Dr. Samuel Achterberg', specialty: 'Cardiology', practice: 'Ridgeline Heart Associates', city: 'Dunmore', base: 7, pattern: 'decline', owner: 'Renee Dawkins', lastContactDaysAgo: null },
  { name: "Dr. Tasha Greenlee", specialty: 'OB/GYN', practice: "Greenlee Women's Health", city: 'Marlow Creek', base: 5, pattern: 'steady', owner: 'Jordan Ellis', lastContactDaysAgo: 12, nextStep: { text: 'Bring the mammography order pads', inDays: 4 } },
  { name: 'Dr. Omar Haddad', specialty: 'General Surgery', practice: 'Dunmore Surgical Group', city: 'Dunmore', base: 10, pattern: 'steady', owner: 'Renee Dawkins', lastContactDaysAgo: 96 },
  { name: 'Dr. Colette Fairbanks', specialty: 'Family Medicine', practice: 'Sandy Flat Clinic', city: 'Sandy Flat', base: 4, pattern: 'new', owner: 'Jordan Ellis', lastContactDaysAgo: null },
  { name: 'Dr. Wendell Pruitt', specialty: 'Internal Medicine', practice: 'Pruitt & Associates', city: 'Tannery Hill', base: 12, pattern: 'steady', owner: 'Jordan Ellis', lastContactDaysAgo: 8 },
  { name: 'Dr. Ines Villareal', specialty: 'Gastroenterology', practice: 'Three Rivers GI', city: 'Dunmore', base: 5, pattern: 'growing', owner: 'Renee Dawkins', lastContactDaysAgo: 64 },
  { name: 'Dr. Rufus Tolliver', specialty: 'Family Medicine', practice: 'Tolliver Rural Health Clinic', city: 'Sandy Flat', base: 9, pattern: 'sharpDecline', owner: 'Jordan Ellis', lastContactDaysAgo: 30, nextStep: { text: 'Ask about the scheduling complaint', inDays: 1 } },
  { name: 'Dr. Amara Nwosu', specialty: 'Nephrology', practice: 'Dunmore Kidney Care', city: 'Dunmore', base: 3, pattern: 'low', owner: 'Renee Dawkins', lastContactDaysAgo: 150 },
  { name: 'Dr. Gretchen Lindqvist', specialty: 'Urology', practice: 'Lakeside Urology', city: 'Marlow Creek', base: 4, pattern: 'steady', owner: 'Renee Dawkins', lastContactDaysAgo: 40 },
  { name: 'Dr. Beau Thibodeaux', specialty: 'Family Medicine', practice: 'Cedar Fork Community Clinic', city: 'Cedar Fork', base: 7, pattern: 'steady', owner: 'Jordan Ellis', lastContactDaysAgo: 18 },
  { name: 'Dr. Joon-ho Baek', specialty: 'Pulmonology', practice: 'Ridgeline Lung & Sleep', city: 'Dunmore', base: 3, pattern: 'new', owner: 'Renee Dawkins', lastContactDaysAgo: 5 },
  { name: 'Dr. Felicia Marchetti', specialty: 'Neurology', practice: 'Marchetti Neurology', city: 'Dunmore', base: 2, pattern: 'low', owner: 'Renee Dawkins', lastContactDaysAgo: null },
  { name: 'Dr. Curtis Yoakum', specialty: 'Family Medicine', practice: 'Yoakum Family Care', city: 'Tannery Hill', base: 6, pattern: 'decline', owner: 'Jordan Ellis', lastContactDaysAgo: 68 },
  { name: 'Rosalind Petty, NP', specialty: 'Family Medicine', practice: 'Sandy Flat Clinic', city: 'Sandy Flat', base: 5, pattern: 'growing', owner: 'Jordan Ellis', lastContactDaysAgo: 26 },
  { name: 'Dr. Nadine Ferreira', specialty: 'Endocrinology', practice: 'Marlow Creek Endocrine', city: 'Marlow Creek', base: 0, pattern: 'none', owner: 'Renee Dawkins', lastContactDaysAgo: 14, status: 'Prospect', nextStep: { text: 'Schedule an introduction lunch', inDays: 6 } },
  { name: 'Dr. Elias Brandt', specialty: 'Orthopedics', practice: 'Tannery Hill Sports Medicine', city: 'Tannery Hill', base: 0, pattern: 'none', owner: 'Renee Dawkins', lastContactDaysAgo: null, status: 'Prospect' },
];

const NOTES: Record<OutreachType, string[]> = {
  Visit: ['Dropped by the office and met the practice manager.', 'Walked through the referral form with front-desk staff.'],
  Call: ['Spoke with the referral coordinator about turnaround times.', 'Checked in after a delayed report.'],
  Email: ['Sent the updated specialist schedule.', 'Shared the new direct line for scheduling.'],
  Lunch: ['Lunch with the providers; discussed swing bed and therapy services.'],
  Event: ['Saw them at the county health fair.'],
};

/** Small deterministic generator so the sample looks the same on every load. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Multiplier applied to a physician's base volume in month i of 12 (0 = oldest). */
function shape(pattern: Pattern, i: number): number {
  switch (pattern) {
    case 'steady':
      return 1;
    case 'decline':
      return i >= 9 ? 0.55 : 1;
    case 'sharpDecline':
      return i >= 9 ? 0.25 : i >= 7 ? 0.9 : 1;
    case 'growing':
      return i >= 9 ? 1.6 : i >= 6 ? 1.05 : 0.9;
    case 'new':
      return i >= 9 ? 1 : 0;
    case 'low':
      return 1;
    case 'none':
      return 0;
  }
}

export function buildSampleData(today: string): AppData {
  const random = mulberry32(20261213);
  const anchor = addMonths(today.slice(0, 7), -1);
  const months = monthsEndingAt(anchor, 12);
  const types: OutreachType[] = ['Visit', 'Call', 'Email', 'Lunch', 'Event'];

  const physicians: Physician[] = [];
  const referrals: ReferralMonth[] = [];
  const outreach: Outreach[] = [];
  let nextId = 1;

  SEEDS.forEach((seed, index) => {
    const key = `S${String(index + 1).padStart(3, '0')}`;
    physicians.push({
      key,
      name: seed.name,
      npi: '',
      specialty: seed.specialty,
      practice: seed.practice,
      city: seed.city,
      phone: `555-01${String(index + 10).padStart(2, '0')}`,
      email: '',
      status: seed.status ?? 'Active',
      owner: seed.owner,
    });

    months.forEach((month, i) => {
      const expected = seed.base * shape(seed.pattern, i);
      if (expected <= 0) return;
      const noise = 0.8 + random() * 0.4;
      const count = Math.max(0, Math.round(expected * noise));
      if (count > 0) referrals.push({ physicianKey: key, month, count });
    });

    if (seed.lastContactDaysAgo !== null) {
      // An older touch, then the latest one (which carries any open next step).
      const olderType = types[Math.floor(random() * 3)];
      outreach.push({
        id: `sample-${nextId++}`,
        physicianKey: key,
        date: addDays(today, -(seed.lastContactDaysAgo + 45 + Math.floor(random() * 40))),
        type: olderType,
        notes: NOTES[olderType][0],
        nextStep: '',
        nextStepDate: '',
        loggedBy: seed.owner,
      });
      const latestType = types[Math.floor(random() * types.length)];
      const notes = NOTES[latestType];
      outreach.push({
        id: `sample-${nextId++}`,
        physicianKey: key,
        date: addDays(today, -seed.lastContactDaysAgo),
        type: latestType,
        notes: notes[Math.floor(random() * notes.length)],
        nextStep: seed.nextStep?.text ?? '',
        nextStepDate: seed.nextStep ? addDays(today, seed.nextStep.inDays) : '',
        loggedBy: seed.owner,
      });
    }
  });

  return { physicians, referrals, outreach };
}
