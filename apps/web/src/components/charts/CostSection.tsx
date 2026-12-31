import { todayIso } from '@virage/shared';
import { useState } from 'react';
import { textWidth, ticksBetween, tickLabels } from '../../lib/axis';
import { COST_KINDS, type CostBar, costBars, costOf, type CostPeriod, totalSpending } from '../../lib/costs';
import { formatEuro, formatWholeEuro } from '../../lib/money';
import type { CostSummary, Spending } from '../../lib/types';
import { useElementWidth } from '../../lib/useElementWidth';
import { useCompactLayout } from '../../lib/useMediaQuery';
import { EmptyNote } from '../EmptyState';
import { Section } from '../Section';
import { SegmentedControl } from '../SegmentedControl';
import { Table } from '../Table';
import { axisWidth, Chart, ValueAxis } from './Chart';
import { ChartOrTable } from './ChartOrTable';

/** From top to bottom, as they lie on each other in a bar. */
const LEGEND = COST_KINDS.toReversed();

interface CostSectionProps {
  title: string;
  /** The page with more about it. */
  to?: string;
  costs: CostSummary;
}

/** What was spent on what, per month of the year or per year. */
export function CostSection({ title, to, costs }: CostSectionProps) {
  const [period, setPeriod] = useState<CostPeriod>('months');
  if (costs.byYear.length === 0) {
    return (
      <Section title={title} to={to}>
        <EmptyNote icon="costs">Noch keine Kosten erfasst. Tankfüllungen, Wartungen, Teile und Fixkosten erscheinen hier nach Monaten.</EmptyNote>
      </Section>
    );
  }
  const bars = costBars(costs, period);
  const months = `Monate ${costs.year}`;
  return (
    <Section
      title={title}
      to={to}
      lead={<CostLead costs={costs} />}
      actions={
        <SegmentedControl
          kind="radio"
          label="Zeitraum"
          options={[
            ['months', months],
            ['years', 'Jahre'],
          ]}
          value={period}
          onChange={setPeriod}
        />
      }
    >
      <div className="legend">
        {LEGEND.map(({ name, label }) => (
          <span key={name}>
            <i className={`legend__mark cost--${name}`} />
            {label}
          </span>
        ))}
      </div>
      <ChartOrTable
        chart={<CostChart bars={bars} label={`Kosten nach Art, ${period === 'months' ? months : 'Jahre'}`} />}
        table={<CostTable bars={bars} costs={costs} period={period} />}
      />
    </Section>
  );
}

function CostLead({ costs: { byYear, year } }: { costs: CostSummary }) {
  const spent = byYear.find((entry) => entry.year === year);
  const before = byYear.find((entry) => entry.year === year - 1);
  const thisYear = Number(todayIso().slice(0, 4));
  return (
    <>
      {year < thisYear && `Noch keine Ausgaben in ${thisYear}. `}
      <strong>{formatWholeEuro(spent?.totalCents ?? 0)}</strong> in {year}
      {!!spent?.fuelCents && `, davon ${formatWholeEuro(spent.fuelCents)} Kraftstoff`}.
      {before && ` ${before.year} waren es ${formatWholeEuro(before.totalCents)}.`}
    </>
  );
}

/** An axis also needs a length in a year without costs, and a few euros should not look like a lot. */
const LEAST_CENTS = 10_000;
const TOP = 8;
/** For the names below the bars. */
const BOTTOM = 24;
const MAX_BAR = 24;
const ROUNDING = 4;
const GAP = 2;
const NAME_GAP = 4;

/** Stands on what is below it; the end of the whole bar is round. */
function segmentPath(x: number, y: number, width: number, height: number, isEnd: boolean) {
  const r = isEnd && height > ROUNDING ? ROUNDING : 0;
  return `M${x} ${y + height}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + width - r}Q${x + width} ${y} ${x + width} ${y + r}V${y + height}Z`;
}

function CostChart({ bars, label }: { bars: CostBar[]; label: string }) {
  const [host, width] = useElementWidth<HTMLDivElement>();
  const height = width < 480 ? 200 : 226;
  const ticks = ticksBetween(0, Math.max(LEAST_CENTS, ...bars.map((bar) => bar.totalCents)) / 100);
  const labels = tickLabels(ticks);
  const left = axisWidth(labels);
  const band = (width - left) / bars.length;
  const barWidth = Math.min(MAX_BAR, Math.round(band * 0.58));
  const y = (euro: number) => TOP + (1 - euro / ticks.at(-1)!) * (height - TOP - BOTTOM);
  const names = [bars.map((bar) => bar.label), bars.map((bar) => bar.short)].map((texts) => ({ texts, width: Math.max(...texts.map(textWidth)) + NAME_GAP }));
  const { texts, width: nameWidth } = names.find((variant) => variant.width <= band) ?? names[1]!;
  // With very many bars, only every second one has a name, or even fewer. The last one always has one.
  const every = Math.ceil(nameWidth / band);

  return (
    <Chart
      host={host}
      width={width}
      height={height}
      label={label}
      positions={bars.map((_, i) => left + band * (i + 0.5))}
      readout={(i) => {
        const bar = bars[i]!;
        const kinds = LEGEND.filter(({ name }) => costOf(bar, name) > 0);
        return {
          title: bar.title,
          rows: [
            ...kinds.map(({ name, label: kind }) => ({ label: kind, value: formatEuro(costOf(bar, name)), mark: `cost--${name}` })),
            { label: 'Summe', value: formatEuro(bar.totalCents) },
          ],
        };
      }}
    >
      {(active) => (
        <>
          {active !== null && <rect className="chart__band" x={left + band * active} y={0} width={band} height={height - BOTTOM + 4} rx={5} />}
          <ValueAxis ticks={ticks} labels={labels} y={y} left={left} right={width} />
          {bars.map((bar, i) => {
            const x = Math.round(left + band * i + (band - barWidth) / 2);
            const kinds = COST_KINDS.filter(({ name }) => costOf(bar, name) > 0);
            let below = 0;
            return (
              <g key={bar.title}>
                {kinds.map(({ name }, k) => {
                  const bottom = y(below / 100) - (k > 0 ? GAP : 0);
                  below += costOf(bar, name);
                  const top = Math.min(y(below / 100), bottom - 1);
                  return <path key={name} className={`chart__${name}`} d={segmentPath(x, top, barWidth, bottom - top, k === kinds.length - 1)} />;
                })}
                {(bars.length - 1 - i) % every === 0 && (
                  <text x={x + barWidth / 2} y={height - 5} textAnchor="middle">
                    {texts[i]}
                  </text>
                )}
              </g>
            );
          })}
        </>
      )}
    </Chart>
  );
}

const inEuro = (cents: number) => formatWholeEuro(cents).replace(/\s€$/, '');

const describeKinds = (spending: Spending) =>
  COST_KINDS.filter(({ name }) => costOf(spending, name) > 0)
    .map(({ name, label }) => `${label} ${formatWholeEuro(costOf(spending, name))}`)
    .join(', ');

/** The same numbers as a table; on phones, where their columns do not fit, the kinds stand below the month. */
function CostTable({ bars, costs, period }: { bars: CostBar[]; costs: CostSummary; period: CostPeriod }) {
  const compact = useCompactLayout();
  const kinds = compact ? [] : COST_KINDS;
  const all = totalSpending(costs);
  const total = period === 'years' ? all : (costs.byYear.find(({ year }) => year === costs.year) ?? all);
  const row = (name: string, spending: Spending) => (
    <tr key={name}>
      <th scope="row">
        {name}
        {compact && spending.totalCents > 0 && <span className="table__line">{describeKinds(spending)}</span>}
      </th>
      {kinds.map((kind) => (
        <td key={kind.name} className="num">
          {inEuro(costOf(spending, kind.name))}
        </td>
      ))}
      <td className="num">
        <strong>{formatWholeEuro(spending.totalCents)}</strong>
      </td>
    </tr>
  );
  return (
    <Table label="Kosten nach Art" dense>
      <thead>
        <tr>
          <th scope="col">{period === 'months' ? 'Monat' : 'Jahr'}</th>
          {kinds.map(({ name, label }) => (
            <th key={name} scope="col" className="num">
              {label}
            </th>
          ))}
          <th scope="col" className="num">
            Summe
          </th>
        </tr>
      </thead>
      <tbody>{bars.map((bar) => row(bar.label, bar))}</tbody>
      <tfoot>{row('Zusammen', total)}</tfoot>
    </Table>
  );
}
