export type PhysicianStatus = 'Active' | 'Prospect' | 'Inactive';
export const PHYSICIAN_STATUSES: PhysicianStatus[] = ['Active', 'Prospect', 'Inactive'];

export interface Physician {
  /** Stable key that ties referrals and outreach to a physician. NPI when known. */
  key: string;
  name: string;
  npi: string;
  specialty: string;
  practice: string;
  city: string;
  phone: string;
  email: string;
  status: PhysicianStatus;
  /** Staff member responsible for the relationship. */
  owner: string;
}

/** Referral count for one physician in one month. Counts only: no patient information. */
export interface ReferralMonth {
  physicianKey: string;
  /** YYYY-MM */
  month: string;
  count: number;
}

export type OutreachType = 'Visit' | 'Call' | 'Email' | 'Lunch' | 'Event';
export const OUTREACH_TYPES: OutreachType[] = ['Visit', 'Call', 'Email', 'Lunch', 'Event'];

export interface Outreach {
  id: string;
  physicianKey: string;
  /** YYYY-MM-DD */
  date: string;
  type: OutreachType;
  notes: string;
  nextStep: string;
  /** YYYY-MM-DD or '' */
  nextStepDate: string;
  loggedBy: string;
}
