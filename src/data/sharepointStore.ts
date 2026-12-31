import type { Outreach, OutreachType, Physician, PhysicianStatus, ReferralMonth } from '../domain/types';
import { OUTREACH_TYPES, PHYSICIAN_STATUSES } from '../domain/types';
import type { AppData, Store } from './store';

/*
 * SharePoint storage through the Copilot Managed Runtime SharePoint connector.
 *
 * The runtime CLI generates one service class per list (`ms app add data-source`).
 * Each has static getAll / create / update / delete methods that return
 * { success, data, error, skipToken }. The interfaces below describe only the
 * parts this app uses, so the generated classes can be passed in directly.
 *
 * Column names are the SharePoint internal names from lists.schema.json. Every
 * column is plain text or a number on purpose: no lookups, choices or date
 * columns, which the connector returns in shapes that vary.
 */

export interface OperationResult<T> {
  success: boolean;
  data: T;
  error?: unknown;
  skipToken?: string;
}

export interface GetAllOptions {
  top?: number;
  filter?: string;
  orderBy?: string[];
  select?: string[];
  skipToken?: string;
  maxPageSize?: number;
}

type Row = Record<string, unknown>;

export interface TableService {
  getAll(options?: GetAllOptions): Promise<OperationResult<Row[]>>;
  create(record: never): Promise<OperationResult<Row>>;
  update(id: string, changes: never): Promise<OperationResult<Row>>;
}

export interface Services {
  physicians: TableService;
  referrals: TableService;
  activities: TableService;
}

const PAGE_SIZE = 2000;
const MAX_PAGES = 25;

export function createSharePointStore(services: Services, getUserName: (() => Promise<string>) | null): Store {
  // SharePoint item IDs, needed for updates.
  const physicianIds = new Map<string, string>();
  const referralIds = new Map<string, { id: string; count: number }>();

  return {
    mode: 'sharepoint',

    async load(): Promise<AppData> {
      const [physicianRows, referralRows, activityRows] = await Promise.all([
        readAll(services.physicians, 'Outreach Physicians'),
        readAll(services.referrals, 'Outreach Referrals'),
        readAll(services.activities, 'Outreach Activities'),
      ]);

      physicianIds.clear();
      const physicians = physicianRows.map((row) => {
        const p = toPhysician(row);
        physicianIds.set(p.key, itemId(row));
        return p;
      });

      referralIds.clear();
      const referrals = referralRows
        .map((row) => {
          const r = toReferral(row);
          referralIds.set(referralKey(r), { id: itemId(row), count: r.count });
          return r;
        })
        .filter((r) => r.physicianKey && r.month);

      const outreach = activityRows.map(toOutreach).filter((o) => o.physicianKey && o.date);
      return { physicians, referrals, outreach };
    },

    async savePhysician(physician, isNew) {
      const record = fromPhysician(physician);
      if (isNew || !physicianIds.has(physician.key)) {
        const created = unwrap(await services.physicians.create(record as never), 'add the physician');
        physicianIds.set(physician.key, itemId(created));
      } else {
        unwrap(await services.physicians.update(physicianIds.get(physician.key)!, record as never), 'save the physician');
      }
      return physician;
    },

    async upsertReferrals(rows) {
      let added = 0;
      let updated = 0;
      // One at a time: the connector throttles bursts, and imports are small.
      for (const row of rows) {
        const key = referralKey(row);
        const existing = referralIds.get(key);
        if (existing) {
          if (existing.count !== row.count) {
            unwrap(await services.referrals.update(existing.id, { ReferralCount: row.count } as never), 'update a referral count');
            existing.count = row.count;
            updated++;
          }
        } else {
          const created = unwrap(
            await services.referrals.create({
              Title: key,
              PhysicianKey: row.physicianKey,
              Month: row.month,
              ReferralCount: row.count,
            } as never),
            'add a referral count',
          );
          referralIds.set(key, { id: itemId(created), count: row.count });
          added++;
        }
      }
      return { added, updated };
    },

    async addOutreach(entry) {
      const created = unwrap(
        await services.activities.create({
          Title: `${entry.type} ${entry.date}`,
          PhysicianKey: entry.physicianKey,
          ActivityDate: entry.date,
          ActivityType: entry.type,
          Notes: entry.notes,
          NextStep: entry.nextStep,
          NextStepDate: entry.nextStepDate,
          LoggedBy: entry.loggedBy,
        } as never),
        'log the outreach',
      );
      return { ...entry, id: itemId(created) };
    },

    async currentUserName() {
      try {
        return getUserName ? await getUserName() : '';
      } catch {
        return '';
      }
    },
  };
}

async function readAll(service: TableService, listName: string): Promise<Row[]> {
  const rows: Row[] = [];
  let skipToken: string | undefined;
  for (let page = 0; page < MAX_PAGES; page++) {
    const result = await service.getAll({ top: PAGE_SIZE, skipToken });
    rows.push(...unwrap(result, `read the "${listName}" list`));
    skipToken = result.skipToken;
    if (!skipToken) break;
  }
  return rows;
}

function unwrap<T>(result: OperationResult<T>, action: string): T {
  if (!result || result.success === false) {
    const detail = result?.error instanceof Error ? result.error.message : (result?.error as { message?: string })?.message;
    throw new Error(`Could not ${action}.${detail ? ` ${detail}` : ''}`);
  }
  return result.data;
}

function itemId(row: Row): string {
  return String(row.ID ?? row.Id ?? row.id ?? '');
}

function text(row: Row, field: string): string {
  const value = row[field];
  if (value === null || value === undefined) return '';
  // Tolerate a choice-style { Value } object in case a column was created as a choice.
  if (typeof value === 'object' && 'Value' in (value as object)) return String((value as { Value: unknown }).Value ?? '');
  return String(value);
}

function referralKey(r: ReferralMonth): string {
  return `${r.physicianKey}|${r.month}`;
}

function toPhysician(row: Row): Physician {
  const status = text(row, 'Status') as PhysicianStatus;
  return {
    key: text(row, 'PhysicianKey') || itemId(row),
    name: text(row, 'Title'),
    npi: text(row, 'NPI'),
    specialty: text(row, 'Specialty'),
    practice: text(row, 'Practice'),
    city: text(row, 'City'),
    phone: text(row, 'Phone'),
    email: text(row, 'Email'),
    status: PHYSICIAN_STATUSES.includes(status) ? status : 'Active',
    owner: text(row, 'Owner'),
  };
}

function fromPhysician(p: Physician): Row {
  return {
    Title: p.name,
    PhysicianKey: p.key,
    NPI: p.npi,
    Specialty: p.specialty,
    Practice: p.practice,
    City: p.city,
    Phone: p.phone,
    Email: p.email,
    Status: p.status,
    Owner: p.owner,
  };
}

function toReferral(row: Row): ReferralMonth {
  const count = Number(row.ReferralCount);
  return {
    physicianKey: text(row, 'PhysicianKey'),
    month: text(row, 'Month').slice(0, 7),
    count: Number.isFinite(count) ? count : 0,
  };
}

function toOutreach(row: Row): Outreach {
  const type = text(row, 'ActivityType') as OutreachType;
  return {
    id: itemId(row),
    physicianKey: text(row, 'PhysicianKey'),
    date: text(row, 'ActivityDate').slice(0, 10),
    type: OUTREACH_TYPES.includes(type) ? type : 'Visit',
    notes: text(row, 'Notes'),
    nextStep: text(row, 'NextStep'),
    nextStepDate: text(row, 'NextStepDate').slice(0, 10),
    loggedBy: text(row, 'LoggedBy'),
  };
}
