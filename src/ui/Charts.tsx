import { monthLabel, monthsEndingAt } from '../domain/dates';

/** Six bars: the three earlier months, then the latest three, coloured by direction. */
export function TrendBars({ last12, changePct }: { last12: number[]; changePct: number | null }) {
  const six = last12.slice(6);
  const max = Math.max(1, ...six);
  const direction = changePct === null ? 'flat' : changePct <= -20 ? 'down' : changePct >= 25 ? 'up' : 'flat';
  return (
    <svg className={`trend trend-${direction}`} viewBox="0 0 66 28" width="66" height="28" aria-hidden="true">
      {six.map((v, i) => {
        const h = Math.max(1.5, (v / max) * 26);
        return <rect key={i} className={i < 3 ? 'bar-prior' : 'bar-recent'} x={i * 11 + (i >= 3 ? 2 : 0)} y={28 - h} width="8" height={h} rx="1" />;
      })}
    </svg>
  );
}

/** Twelve months of referral counts with month labels and values. */
export function YearBars({ last12, anchor }: { last12: number[]; anchor: string }) {
  const months = monthsEndingAt(anchor, 12);
  const max = Math.max(1, ...last12);
  const w = 30;
  const chartH = 96;
  const total = last12.reduce((a, b) => a + b, 0);
  return (
    <svg
      className="year"
      viewBox={`0 0 ${w * 12} ${chartH + 34}`}
      role="img"
      aria-label={`Referrals by month for the 12 months ending ${monthLabel(anchor, true)}: ${total} in total.`}
    >
      {last12.map((v, i) => {
        const h = (v / max) * chartH;
        const group = i >= 9 ? 'bar-recent' : i >= 6 ? 'bar-prior' : 'bar-older';
        return (
          <g key={i}>
            <rect className={group} x={i * w + 4} y={chartH + 14 - h} width={w - 8} height={Math.max(h, 1)} rx="2" />
            <text className="year-value" x={i * w + w / 2} y={chartH + 9 - h} textAnchor="middle">
              {v}
            </text>
            <text className="year-month" x={i * w + w / 2} y={chartH + 29} textAnchor="middle">
              {monthLabel(months[i])}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
