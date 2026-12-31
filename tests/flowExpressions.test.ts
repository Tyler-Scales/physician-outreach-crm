import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/*
 * Runs the Log outreach formulas in a small stand-in for Power Automate's expression
 * language. It covers only the functions used here, so it checks syntax and logic, not
 * the real service.
 */
const spec = JSON.parse(readFileSync('teams-agent/log-outreach.expressions.json', 'utf8'));
type Ctx = { body: Record<string, unknown>; found: number; now: string };

function evaluate(source: string, ctx: Ctx): unknown {
  const tokens = source.match(/'(?:[^']|'')*'|\?\[|[A-Za-z_]\w*|\d+|[(),\]]|\S/g) ?? [];
  let i = 0;
  const take = (want?: string) => {
    const t = tokens[i++];
    if (t === undefined || (want && t !== want)) throw new Error(`Syntax: expected ${want ?? 'a value'}, got ${t}`);
    return t;
  };
  const day = (v: unknown) => {
    const d = new Date(String(v));
    if (!v || Number.isNaN(d.getTime())) throw new Error(`Invalid date: ${v}`);
    return d;
  };
  const fns: Record<string, (...a: any[]) => unknown> = {
    and: (...a) => a.every((x) => x === true),
    or: (...a) => a.some((x) => x === true),
    not: (a) => !a,
    if: (c, a, b) => (c ? a : b),
    equals: (a, b) => a === b,
    lessOrEquals: (a, b) => a <= b,
    length: (a) => a.length,
    contains: (a, b) => a.includes(b),
    createArray: (...a) => a,
    empty: (a) => a == null || a.length === 0,
    coalesce: (...a) => a.find((x) => x != null) ?? null,
    trim: (a: string) => a.trim(),
    concat: (...a) => a.map((x) => x ?? '').join(''),
    replace: (a: string, b: string, c: string) => a.split(b).join(c),
    ticks: (a) => day(a).getTime(),
    // Local parts, because loose dates such as 1/14/2026 parse as local time.
    formatDateTime: (a) => {
      if (/^\d{4}-\d\d-\d\d$/.test(a)) {
        if (day(a).toISOString().slice(0, 10) !== a) throw new Error(`Invalid date: ${a}`);
        return a;
      }
      const d = day(a);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    },
    utcNow: () => ctx.now,
    convertFromUtc: (a, zone) => {
      if (zone !== 'Eastern Standard Time') throw new Error('Unknown zone');
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(a));
    },
    triggerBody: () => ctx.body,
    body: (step) => {
      if (step !== 'Get_items') throw new Error(`Unknown step ${step}`);
      return { value: Array(ctx.found).fill({}) };
    },
  };
  function parse(): any {
    const t = take();
    let value: any;
    if (t.startsWith("'")) value = t.slice(1, -1).replace(/''/g, "'");
    else if (/^\d+$/.test(t)) value = Number(t);
    else {
      if (!fns[t]) throw new Error(`Unknown function ${t}`);
      take('(');
      const args: unknown[] = [];
      while (tokens[i] !== ')') {
        args.push(parse());
        if (tokens[i] !== ')') take(',');
      }
      take(')');
      value = fns[t](...args);
    }
    while (tokens[i] === '?[') {
      take('?[');
      const key = parse();
      take(']');
      value = value?.[key];
    }
    return value;
  }
  const result = parse();
  if (i !== tokens.length) throw new Error(`Syntax: unexpected ${tokens[i]}`);
  return result;
}

const good = {
  PhysicianKey: '1234567890',
  ActivityType: 'Visit',
  ActivityDate: '2026-01-14',
  Notes: 'Discussed imaging.',
  NextStep: 'Send schedule',
  NextStepDate: '2026-01-21',
  LoggedBy: 'Sample Liaison',
};
function run(expression: string, changes: Record<string, unknown> = {}, found = 1, now = '2026-01-14T18:00:00Z') {
  const entry: Record<string, unknown> = { ...good, ...changes };
  const body = Object.fromEntries(spec.inputsInOrder.map((n: string, i: number) => [i ? `text_${i}` : 'text', entry[n]]));
  return evaluate(expression, { body, found, now });
}
/** True only if the flow would reach Create item. A formula error stops the flow before it. */
function saves(...args: [Record<string, unknown>?, number?, string?]) {
  try {
    return run(spec.isValid, ...args) === true;
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('Invalid date')) return false;
    throw e;
  }
}

describe('Log outreach formulas', () => {
  it.each([
    ['a complete entry', {}],
    ['notes only', { NextStep: undefined, NextStepDate: undefined }],
    ['a next step only', { Notes: '' }],
    ['a next step with no date', { NextStepDate: '' }],
    ['a past date', { ActivityDate: '2025-12-31' }],
  ])('saves %s', (_n, changes) => expect(saves(changes)).toBe(true));

  it.each([
    ['a type the app does not know', { ActivityType: 'Coffee' }],
    ['a lowercase type', { ActivityType: 'visit' }],
    ['a US-style date', { ActivityDate: '1/14/2026' }],
    ['a date that does not exist', { ActivityDate: '2026-02-30' }],
    ['no date', { ActivityDate: '' }],
    ['words for a date', { ActivityDate: 'yesterday' }],
    ['a future date', { ActivityDate: '2026-01-15' }],
    ['no note or next step', { Notes: '  ', NextStep: '' }],
    ['a bad follow-up date', { NextStepDate: 'Friday' }],
  ])('refuses %s', (_n, changes) => expect(saves(changes)).toBe(false));

  it('refuses an unknown physician', () => expect(saves({}, 0)).toBe(false));

  it('uses the local day, not the UTC day', () => {
    const lateEvening = '2026-01-15T02:00:00Z'; // 9 pm on the 14th in New York
    expect(saves({ ActivityDate: '2026-01-14' }, 1, lateEvening)).toBe(true);
    expect(saves({ ActivityDate: '2026-01-15' }, 1, lateEvening)).toBe(false);
  });

  it('escapes quotes in the physician lookup', () => {
    expect(run(spec.physicianFilterQuery)).toBe("PhysicianKey eq '1234567890'");
    expect(run(spec.physicianFilterQuery, { PhysicianKey: "x' or 1 eq 1" })).toBe("PhysicianKey eq 'x'' or 1 eq 1'");
  });

  it('builds the row the app expects', () => {
    const row = (changes = {}) => Object.fromEntries(Object.entries<string>(spec.createItem).map(([c, e]) => [c, run(e, changes)]));
    expect(row()).toEqual({ Title: 'Visit 2026-01-14', ...good });
    expect(row({ NextStep: ' ' })).toMatchObject({ NextStep: '', NextStepDate: '' });
  });
});
