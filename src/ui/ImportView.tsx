import { useMemo, useState, type ChangeEvent } from 'react';
import { readReferralCsv, type ImportResult } from '../domain/csv';
import { monthLabel } from '../domain/dates';
import { planImport } from '../domain/importer';
import type { Physician, ReferralMonth } from '../domain/types';

interface Props {
  physicians: Physician[];
  onImport: (newPhysicians: Physician[], rows: ReferralMonth[]) => Promise<{ added: number; updated: number }>;
  onDone: () => void;
}

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const EXAMPLE = `Physician,NPI,Month,Referrals,Specialty,Practice
Dr. Ana Reyes,,2026-10,12,Family Medicine,Reyes Family Practice
Dr. Ana Reyes,,2026-11,7,Family Medicine,Reyes Family Practice`;

export function ImportView({ physicians, onImport, onDone }: Props) {
  const [text, setText] = useState('');
  const [result, setResult] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState('');
  const [error, setError] = useState('');

  const plan = useMemo(() => (result && !result.errors.length ? planImport(result.rows, physicians) : null), [result, physicians]);
  const months = useMemo(() => (plan ? [...new Set(plan.referrals.map((r) => r.month))].sort() : []), [plan]);

  function check(value: string) {
    setOutcome('');
    setError('');
    setResult(value.trim() ? readReferralCsv(value) : null);
  }

  async function pickFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const content = await file.text();
    setText(content);
    check(content);
    e.target.value = '';
  }

  async function run() {
    if (!plan) return;
    setBusy(true);
    setError('');
    try {
      const { added, updated } = await onImport(plan.newPhysicians, plan.referrals);
      setOutcome(
        `Imported. ${count(added, 'monthly count')} added, ${updated} replaced` +
          (plan.newPhysicians.length ? `, ${count(plan.newPhysicians.length, 'physician')} added to the directory.` : '.'),
      );
      setText('');
      setResult(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The import did not finish.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="import">
      <div className="view-head">
        <h1>Import referrals</h1>
        <p className="view-sub">
          Bring in referral counts by physician and month from your EHR or scheduling report. Counts only: the app refuses files with patient columns.
        </p>
      </div>

      <div className="panel">
        <h2>What the file needs</h2>
        <ul className="plain-list">
          <li>A physician column: “Physician” or “NPI”. NPI is matched first when the directory has it.</li>
          <li>A month column: “Month” or “Date”, such as 2026-11, 11/2026 or Nov 2026.</li>
          <li>A count column: “Referrals” or “Count”. Without one, each line counts as one referral.</li>
          <li>Importing a month again replaces that month’s count for the physician.</li>
        </ul>
        <pre className="example" aria-label="Example file">
          {EXAMPLE}
        </pre>
      </div>

      <div className="panel">
        <label className="field">
          <span>Choose a CSV file</span>
          <input type="file" accept=".csv,.tsv,.txt,text/csv" onChange={pickFile} />
        </label>
        <label className="field">
          <span>Or paste the rows here</span>
          <textarea
            rows={8}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              check(e.target.value);
            }}
            spellCheck={false}
          />
        </label>

        {result && result.errors.length > 0 && (
          <div className="banner banner-error" role="alert">
            <ul className="plain-list">
              {result.errors.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          </div>
        )}

        {plan && result && (
          <div className="import-summary" role="status">
            <p>
              <strong>{count(plan.referrals.length, 'monthly count')}</strong> for{' '}
              <strong>{count(plan.matchedPhysicians + plan.newPhysicians.length, 'physician')}</strong>
              {months.length > 0 && (
                <>
                  , covering {monthLabel(months[0], true)}
                  {months.length > 1 ? ` to ${monthLabel(months[months.length - 1], true)}` : ''}
                </>
              )}
              .
            </p>
            {plan.newPhysicians.length > 0 && (
              <p>
                {count(plan.newPhysicians.length, 'physician')} not in the directory will be added:{' '}
                {plan.newPhysicians
                  .slice(0, 6)
                  .map((p) => p.name)
                  .join(', ')}
                {plan.newPhysicians.length > 6 ? `, and ${plan.newPhysicians.length - 6} more` : ''}.
              </p>
            )}
            {result.skipped.length > 0 && (
              <details>
                <summary>{count(result.skipped.length, 'line')} will be left out</summary>
                <ul className="plain-list">
                  {result.skipped.slice(0, 20).map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
              </details>
            )}
            <button type="button" className="btn btn-primary" onClick={run} disabled={busy}>
              {busy ? 'Importing…' : 'Import referrals'}
            </button>
          </div>
        )}

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        {outcome && (
          <div className="banner banner-ok" role="status">
            <span>{outcome}</span>
            <button type="button" className="btn btn-quiet" onClick={onDone}>
              See this week’s list
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
