import { useMemo, useState } from 'react';
import { dateLabel } from '../domain/dates';
import type { PriorityItem } from '../domain/scoring';
import type { Physician } from '../domain/types';
import { PhysicianForm } from './PhysicianForm';

interface Props {
  physicians: Physician[];
  items: PriorityItem[];
  selectedKey: string | null;
  onSelect: (key: string) => void;
  onSave: (physician: Physician, isNew: boolean) => Promise<void>;
}

const BLANK: Physician = { key: '', name: '', npi: '', specialty: '', practice: '', city: '', phone: '', email: '', status: 'Active', owner: '' };

export function PhysiciansView({ physicians, items, selectedKey, onSelect, onSave }: Props) {
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);
  const byKey = useMemo(() => new Map(items.map((i) => [i.physician.key, i])), [items]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return physicians
      .filter((p) => !q || [p.name, p.specialty, p.practice, p.city, p.owner, p.npi].some((v) => v.toLowerCase().includes(q)))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [physicians, query]);

  async function add(physician: Physician) {
    const taken = new Set(physicians.map((p) => p.key));
    let key = physician.npi || `P-${physician.name.toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '')}`;
    for (let n = 2; taken.has(key); n++) key = `${key.replace(/-\d+$/, '')}-${n}`;
    await onSave({ ...physician, key }, true);
    setAdding(false);
  }

  return (
    <>
      <div className="view-head view-head-row">
        <h1>Physicians</h1>
        {!adding && (
          <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
            Add physician
          </button>
        )}
      </div>

      {adding && (
        <div className="panel">
          <h2>Add physician</h2>
          <PhysicianForm initial={BLANK} submitLabel="Add physician" onSubmit={add} onCancel={() => setAdding(false)} />
        </div>
      )}

      <label className="search">
        <span className="visually-hidden">Search physicians</span>
        <input type="search" placeholder="Search by name, specialty, practice or town" value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>

      {rows.length === 0 ? (
        <p className="quiet-note">{physicians.length ? 'No physicians match that search.' : 'No physicians yet. Add one, or import referrals to create them.'}</p>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Physician</th>
                <th scope="col">Practice</th>
                <th scope="col" className="num">
                  12-month referrals
                </th>
                <th scope="col">Last contact</th>
                <th scope="col">Owner</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => {
                const item = byKey.get(p.key);
                return (
                  <tr key={p.key} className={selectedKey === p.key ? 'is-selected' : undefined}>
                    <th scope="row">
                      <button type="button" className="link" onClick={() => onSelect(p.key)}>
                        {p.name}
                      </button>
                      <span className="cell-sub">
                        {p.specialty}
                        {p.status !== 'Active' && <span className={`status status-${p.status.toLowerCase()}`}>{p.status}</span>}
                      </span>
                    </th>
                    <td>
                      {p.practice}
                      <span className="cell-sub">{p.city}</span>
                    </td>
                    <td className="num">{item ? item.total12 : '0'}</td>
                    <td>{item?.lastContact ? dateLabel(item.lastContact) : 'None logged'}</td>
                    <td>{p.owner}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
