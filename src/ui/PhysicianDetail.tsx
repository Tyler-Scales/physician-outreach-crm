import { useState, type FormEvent } from 'react';
import { dateLabel } from '../domain/dates';
import type { PriorityItem } from '../domain/scoring';
import { OUTREACH_TYPES, type Outreach, type OutreachType, type Physician } from '../domain/types';
import { YearBars } from './Charts';
import { PhysicianForm } from './PhysicianForm';

interface Props {
  physician: Physician;
  item: PriorityItem | null;
  anchor: string;
  outreach: Outreach[];
  today: string;
  userName: string;
  onClose: () => void;
  onSave: (physician: Physician) => Promise<void>;
  onLog: (entry: Omit<Outreach, 'id'>) => Promise<void>;
}

export function PhysicianDetail({ physician, item, anchor, outreach, today, userName, onClose, onSave, onLog }: Props) {
  const [editing, setEditing] = useState(false);
  const history = outreach.slice().sort((a, b) => (a.date < b.date ? 1 : -1));
  const contact = [physician.phone, physician.email].filter(Boolean);

  return (
    <aside className="detail" aria-label={`Details for ${physician.name}`}>
      <div className="detail-head">
        <div>
          <h2>{physician.name}</h2>
          <p className="detail-sub">{[physician.specialty, physician.practice, physician.city].filter(Boolean).join(', ')}</p>
          {contact.length > 0 && <p className="detail-sub">{contact.join(' / ')}</p>}
          <p className="detail-sub">
            {physician.status}
            {physician.owner ? `, owned by ${physician.owner}` : ', no owner assigned'}
          </p>
        </div>
        <div className="detail-actions">
          {!editing && (
            <button type="button" className="btn btn-quiet" onClick={() => setEditing(true)}>
              Edit
            </button>
          )}
          <button type="button" className="btn btn-quiet" onClick={onClose}>
            Close
          </button>
        </div>
      </div>

      {editing ? (
        <PhysicianForm
          initial={physician}
          submitLabel="Save changes"
          onSubmit={async (p) => {
            await onSave(p);
            setEditing(false);
          }}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <>
          {item && item.reasons.length > 0 && (
            <ul className="detail-reasons">
              {item.reasons.map((r) => (
                <li key={r.kind} className={`reason reason-${r.kind}`}>
                  {r.text}
                </li>
              ))}
            </ul>
          )}

          <section className="detail-section">
            <h3>Referrals by month</h3>
            {item && item.total12 > 0 ? (
              <YearBars last12={item.last12} anchor={anchor} />
            ) : (
              <p className="quiet-note">No referrals in the last 12 months of data.</p>
            )}
          </section>

          <section className="detail-section">
            <h3>Log outreach</h3>
            <LogForm physicianKey={physician.key} today={today} userName={userName} onLog={onLog} />
          </section>

          <section className="detail-section">
            <h3>History</h3>
            {history.length === 0 ? (
              <p className="quiet-note">No outreach logged yet.</p>
            ) : (
              <ol className="timeline">
                {history.map((o, i) => (
                  <li key={o.id}>
                    <p className="timeline-head">
                      <strong>{o.type}</strong> on {dateLabel(o.date)}
                      {o.loggedBy ? ` by ${o.loggedBy}` : ''}
                    </p>
                    {o.notes && <p>{o.notes}</p>}
                    {o.nextStep && (
                      <p className={i === 0 ? 'next-step is-open' : 'next-step'}>
                        Next step: {o.nextStep}
                        {o.nextStepDate ? ` (${dateLabel(o.nextStepDate)})` : ''}
                      </p>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </section>
        </>
      )}
    </aside>
  );
}

function LogForm({
  physicianKey,
  today,
  userName,
  onLog,
}: {
  physicianKey: string;
  today: string;
  userName: string;
  onLog: (entry: Omit<Outreach, 'id'>) => Promise<void>;
}) {
  const [type, setType] = useState<OutreachType>('Visit');
  const [date, setDate] = useState(today);
  const [notes, setNotes] = useState('');
  const [nextStep, setNextStep] = useState('');
  const [nextStepDate, setNextStepDate] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!date) {
      setMessage({ kind: 'error', text: 'Choose the date of the outreach.' });
      return;
    }
    if (!notes.trim() && !nextStep.trim()) {
      setMessage({ kind: 'error', text: 'Add a note or a next step.' });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      await onLog({ physicianKey, date, type, notes: notes.trim(), nextStep: nextStep.trim(), nextStepDate: nextStep.trim() ? nextStepDate : '', loggedBy: userName });
      setNotes('');
      setNextStep('');
      setNextStepDate('');
      setMessage({ kind: 'ok', text: 'Outreach logged.' });
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof Error ? err.message : 'Could not log the outreach.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="form" onSubmit={submit}>
      <div className="form-grid">
        <label className="field">
          <span>Type</span>
          <select value={type} onChange={(e) => setType(e.target.value as OutreachType)}>
            {OUTREACH_TYPES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Date</span>
          <input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label className="field field-wide">
          <span>Notes</span>
          <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="What was discussed. Do not include patient details." />
        </label>
        <label className="field">
          <span>Next step</span>
          <input type="text" value={nextStep} onChange={(e) => setNextStep(e.target.value)} />
        </label>
        <label className="field">
          <span>Next step due</span>
          <input type="date" value={nextStepDate} onChange={(e) => setNextStepDate(e.target.value)} disabled={!nextStep.trim()} />
        </label>
      </div>
      {message && (
        <p className={message.kind === 'ok' ? 'form-ok' : 'form-error'} role={message.kind === 'ok' ? 'status' : 'alert'}>
          {message.text}
        </p>
      )}
      <div className="form-actions">
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Logging…' : 'Log outreach'}
        </button>
      </div>
    </form>
  );
}
