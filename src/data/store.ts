import type { Outreach, Physician, ReferralMonth } from '../domain/types';
import { getUserName, services } from './bindings';
import { createSampleStore } from './sampleStore';
import { createSharePointStore } from './sharepointStore';

export interface AppData {
  physicians: Physician[];
  referrals: ReferralMonth[];
  outreach: Outreach[];
}

/**
 * Everything the screens need from storage. The app ships with two
 * implementations: sample data held in memory, and SharePoint lists reached
 * through the Copilot Managed Runtime connector.
 */
export interface Store {
  readonly mode: 'sample' | 'sharepoint';
  load(): Promise<AppData>;
  savePhysician(physician: Physician, isNew: boolean): Promise<Physician>;
  /** Insert monthly counts, replacing the count where the physician and month already exist. */
  upsertReferrals(rows: ReferralMonth[]): Promise<{ added: number; updated: number }>;
  addOutreach(entry: Omit<Outreach, 'id'>): Promise<Outreach>;
  currentUserName(): Promise<string>;
}

/** SharePoint when this copy has been wired to a tenant, sample data otherwise. */
export function createStore(): Store {
  return services ? createSharePointStore(services, getUserName) : createSampleStore();
}
