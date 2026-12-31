import { useState, type FormEvent } from 'react';
import { PHYSICIAN_STATUSES, type Physician, type PhysicianStatus } from '../domain/types';

interface Props {
  initial: Physician;
  submitLabel: string;
  onSubmit: (physician: Physician) => Promise<void>;
  onCancel: () => void;
}

const FIELDS: { key: keyof Physician; label: string; type?: string }[] = [
  { key: 'name', label: 'Name' },
  { key: 'specialty', label: 'Specialty' },
  { key: 'practice', label: 'Practice' },
  { key: 'city', label: 'Town' },
  { key: 'npi', label: 'NPI' },
  { key: 'phone', label: 'Office phone', type: 'tel' },
  { key: 'email', label: 'Email', type: 'email' },
  { key: 'owner', label: 'Relationship owner' },
];

export function PhysicianForm({ initial, submitLabel, onSubmit, onCancel }: Props) {
  const [draft, setDraft] = useState<Physician>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!draft.name.trim()) {
      setError('Enter the physician’s name.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await onSubmit({ ...draft, name: draft.name.trim(), npi: draft.npi.replace(/\D/g, '') });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save.');
      setBusy(false);
    }
  }

  return (
    <form className="form" onSubmit={submit}>
      <div className="form-grid">
        {FIELDS.map((f) => (
          <label key={f.key} className="field">
            <span>{f.label}</span>
            <input
              type={f.type ?? 'text'}
              value={draft[f.key]}
              onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })}
              autoFocus={f.key === 'name'}
            />
          </label>
        ))}
        <label className="field">
          <span>Status</span>
          <select value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value as PhysicianStatus })}>
            {PHYSICIAN_STATUSES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="form-actions">
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Saving…' : submitLabel}
        </button>
        <button type="button" className="btn btn-quiet" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
      </div>
    </form>
  );
}
