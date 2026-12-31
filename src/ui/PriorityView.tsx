import { monthLabel } from '../domain/dates';
import { ACT_NOW_SCORE, type PriorityItem } from '../domain/scoring';
import { TrendBars } from './Charts';

interface Props {
  items: PriorityItem[];
  anchor: string;
  selectedKey: string | null;
  onSelect: (key: string) => void;
  onImport: () => void;
}

export function PriorityView({ items, anchor, selectedKey, onSelect, onImport }: Props) {
  const flagged = items.filter((i) => i.score > 0);
  const actNow = flagged.filter((i) => i.score >= ACT_NOW_SCORE);
  const watch = flagged.filter((i) => i.score < ACT_NOW_SCORE);
  const hasReferrals = items.some((i) => i.total12 > 0);

  if (!hasReferrals) {
    return (
      <div className="empty">
        <h1>No referral counts yet</h1>
        <p>Import monthly referral counts by physician and this list will rank who to see first.</p>
        <button type="button" className="btn btn-primary" onClick={onImport}>
          Import referrals
        </button>
      </div>
    );
  }

  return (
    <>
      <div className="view-head">
        <h1>Who to see this week</h1>
        <p className="view-sub">
          {actNow.length} of {items.length} physicians need attention this week. Trends compare the three months ending {monthLabel(anchor, true)} with
          the three before.
        </p>
      </div>

      {flagged.length === 0 ? (
        <p className="quiet-note">Nobody is flagged. Referrals are holding and follow-ups are up to date.</p>
      ) : (
        <>
          {actNow.length > 0 && <Rows items={actNow} startAt={0} selectedKey={selectedKey} onSelect={onSelect} />}
          {watch.length > 0 && (
            <>
              <h2 className="list-heading">Worth a check-in when you are nearby</h2>
              <Rows items={watch} startAt={actNow.length} selectedKey={selectedKey} onSelect={onSelect} />
            </>
          )}
        </>
      )}
    </>
  );
}

interface RowsProps {
  items: PriorityItem[];
  startAt: number;
  selectedKey: string | null;
  onSelect: (key: string) => void;
}

function Rows({ items, startAt, selectedKey, onSelect }: RowsProps) {
  return (
    <ol className="call-sheet" start={startAt + 1}>
      {items.map((item, i) => (
        <li key={item.physician.key}>
          <button
            type="button"
            className={selectedKey === item.physician.key ? 'call-row is-selected' : 'call-row'}
            onClick={() => onSelect(item.physician.key)}
          >
            <span className="rank">{startAt + i + 1}</span>
            <span className="who">
              <span className="who-name">{item.physician.name}</span>
              <span className="who-where">{[item.physician.specialty, item.physician.practice].filter(Boolean).join(', ')}</span>
              <span className="reasons">
                {item.reasons.map((r) => (
                  <span key={r.kind} className={`reason reason-${r.kind}`}>
                    {r.text}
                  </span>
                ))}
              </span>
            </span>
            <span className="trend-cell">
              <TrendBars last12={item.last12} changePct={item.changePct} />
              <span className="trend-figures">
                {item.prior3} then {item.recent3}
              </span>
            </span>
          </button>
        </li>
      ))}
    </ol>
  );
}
