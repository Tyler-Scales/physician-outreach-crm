import { useCallback, useEffect, useMemo, useState } from 'react';
import { createStore, type AppData, type Store } from './data/store';
import { todayIso } from './domain/dates';
import { outreachCsv } from './domain/exportCsv';
import { anchorMonth, buildPriorities } from './domain/scoring';
import type { Outreach, Physician, ReferralMonth } from './domain/types';
import { downloadCsv } from './ui/download';
import { ImportView } from './ui/ImportView';
import { PhysicianDetail } from './ui/PhysicianDetail';
import { PhysiciansView } from './ui/PhysiciansView';
import { PriorityView } from './ui/PriorityView';

type Tab = 'week' | 'physicians' | 'import';

const TABS: { id: Tab; label: string }[] = [
  { id: 'week', label: 'This week' },
  { id: 'physicians', label: 'Physicians' },
  { id: 'import', label: 'Import referrals' },
];

export function App() {
  const store: Store = useMemo(() => createStore(), []);
  const [data, setData] = useState<AppData | null>(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<Tab>('week');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [userName, setUserName] = useState('');
  const today = useMemo(() => todayIso(), []);

  const load = useCallback(async () => {
    setError('');
    try {
      setData(await store.load());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the lists.');
    }
  }, [store]);

  useEffect(() => {
    void load();
    void store.currentUserName().then(setUserName);
  }, [load, store]);

  const priorities = useMemo(
    () => (data ? buildPriorities(data.physicians, data.referrals, data.outreach, today) : []),
    [data, today],
  );
  const anchor = useMemo(() => (data ? anchorMonth(data.referrals, today) : ''), [data, today]);

  const selected = useMemo(() => {
    if (!data || !selectedKey) return null;
    const physician = data.physicians.find((p) => p.key === selectedKey);
    if (!physician) return null;
    return { physician, item: priorities.find((i) => i.physician.key === selectedKey) ?? null };
  }, [data, selectedKey, priorities]);

  async function savePhysician(physician: Physician, isNew: boolean) {
    await store.savePhysician(physician, isNew);
    setData((d) =>
      d
        ? {
            ...d,
            physicians: isNew ? [...d.physicians, physician] : d.physicians.map((p) => (p.key === physician.key ? physician : p)),
          }
        : d,
    );
    setSelectedKey(physician.key);
  }

  async function addOutreach(entry: Omit<Outreach, 'id'>) {
    const saved = await store.addOutreach(entry);
    setData((d) => (d ? { ...d, outreach: [...d.outreach, saved] } : d));
  }

  async function importReferrals(newPhysicians: Physician[], rows: ReferralMonth[]) {
    for (const p of newPhysicians) await store.savePhysician(p, true);
    const outcome = await store.upsertReferrals(rows);
    await load();
    return outcome;
  }

  /** Reads the lists again first, so entries logged in Teams since the app opened are included. */
  async function exportVisits(): Promise<number> {
    const fresh = await store.load();
    setData(fresh);
    if (fresh.outreach.length) downloadCsv(`physician-visits-${todayIso()}.csv`, outreachCsv(fresh.outreach, fresh.physicians));
    return fresh.outreach.length;
  }

  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-name">Physician Outreach</span>
          {store.mode === 'sample' && (
            <span className="mode-note" title="Changes are not saved. Connect the app to your SharePoint lists to keep them.">
              Sample data, not saved
            </span>
          )}
        </div>
        <nav className="tabs" aria-label="Sections">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              className={tab === t.id ? 'tab is-current' : 'tab'}
              aria-current={tab === t.id ? 'page' : undefined}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </header>

      {error && (
        <div className="banner banner-error" role="alert">
          <span>{error}</span>
          <button type="button" className="btn btn-quiet" onClick={() => void load()}>
            Try again
          </button>
        </div>
      )}

      {!data && !error && <p className="loading">Loading physicians and referrals…</p>}

      {data && (
        <main className={selected && tab !== 'import' ? 'workspace has-detail' : 'workspace'}>
          <section className="primary" aria-label={TABS.find((t) => t.id === tab)?.label}>
            {tab === 'week' && (
              <PriorityView items={priorities} anchor={anchor} selectedKey={selectedKey} onSelect={setSelectedKey} onImport={() => setTab('import')} />
            )}
            {tab === 'physicians' && (
              <PhysiciansView
                physicians={data.physicians}
                items={priorities}
                selectedKey={selectedKey}
                onSelect={setSelectedKey}
                onSave={savePhysician}
                onExport={exportVisits}
              />
            )}
            {tab === 'import' && <ImportView physicians={data.physicians} onImport={importReferrals} onDone={() => setTab('week')} />}
          </section>

          {selected && tab !== 'import' && (
            <PhysicianDetail
              key={selected.physician.key}
              physician={selected.physician}
              item={selected.item}
              anchor={anchor}
              outreach={data.outreach.filter((o) => o.physicianKey === selected.physician.key)}
              today={today}
              userName={userName}
              onClose={() => setSelectedKey(null)}
              onSave={(p) => savePhysician(p, false)}
              onLog={addOutreach}
            />
          )}
        </main>
      )}
    </div>
  );
}
