import { todayIso } from '@virage/shared';
import { dateTicks, dayNumber, textWidth, tickLabels, ticksBetween } from '../../lib/axis';
import { formatDate } from '../../lib/format';
import { formatEstimateDelta, formatWholeEuro } from '../../lib/money';
import type { VehicleValue } from '../../lib/types';
import { useElementWidth } from '../../lib/useElementWidth';
import { investedSteps, type ValuePoint, valuePoints } from '../../lib/valueLine';
import { Table } from '../Table';
import { axisWidth, Chart, linePath, stepPath, ValueAxis } from './Chart';

const TOP = 14;
const BOTTOM = 24;
/** Between the last value and the edge. */
const PADDING = 10;
const PURCHASE = 'Kaufpreis';

const inWords = ({ date, source }: ValuePoint) => [formatDate(date), source].filter(Boolean).join(', ');

/** What was put into the car over time against what it is worth. */
export function ValueChart({ value }: { value: VehicleValue }) {
  const [host, width] = useElementWidth<HTMLDivElement>();
  const height = width < 480 ? 200 : 240;
  const today = todayIso();
  const points = valuePoints(value);
  const steps = investedSteps(value, today);
  const invested = value.invested.totalCents;
  const ticks = ticksBetween(0, Math.max(...points.map((p) => p.valueCents), ...steps.map((s) => s.totalCents)) / 100);
  const thousands = ticks.at(-1)! >= 10_000;
  const labels = thousands ? tickLabels(ticks.map((tick) => tick / 1000)).map((label) => (label === '0' ? label : `${label}\u2009T€`)) : tickLabels(ticks);
  const left = axisWidth(labels);
  const days = [today, ...points.map(({ date }) => date), ...steps.map(({ date }) => date)].toSorted();
  const [from, to] = [days[0]!, days.at(-1)!];
  const start = left + PADDING / 2;
  const end = width - PADDING;
  const x = (date: string) => start + ((dayNumber(date) - dayNumber(from)) / (dayNumber(to) - dayNumber(from) || 1)) * (end - start);
  const y = (cents: number) => TOP + (1 - cents / 100 / ticks.at(-1)!) * (height - TOP - BOTTOM);
  const positions = points.map(({ date }) => x(date));
  const last = points.at(-1);
  const lastName = last && `Wert ${formatWholeEuro(last.valueCents)}`;

  return (
    <Chart
      host={host}
      width={width}
      height={height}
      label="Schätzwerte und investierte Summe"
      positions={positions}
      readout={(i) => {
        const point = points[i]!;
        return {
          title: formatWholeEuro(point.valueCents),
          notes: [inWords(point), ...(point.source === PURCHASE ? [] : [`Investiert bis dahin ${formatWholeEuro(point.investedCents)}`])],
        };
      }}
    >
      {(active) => (
        <>
          <ValueAxis ticks={ticks} labels={labels} y={(euro) => y(euro * 100)} left={left} right={width} />
          {dateTicks(from, to, Math.floor((end - start) / 48)).map((tick) => (
            <text key={tick.date} x={x(tick.date)} y={height - 5} textAnchor="middle">
              {tick.label}
            </text>
          ))}
          {steps.length > 0 && (
            <>
              <path className="chart__invested" d={stepPath(steps.map((step) => [x(step.date), y(step.totalCents)]))} />
              <text className="chart__name" x={end} y={y(invested) - 9} textAnchor="end">
                Investiert {formatWholeEuro(invested)}
              </text>
            </>
          )}
          <path className="chart__worth" d={linePath(points.map((point) => [x(point.date), y(point.valueCents)]))} />
          {points.map((point, i) => (
            <circle key={point.date + i} className="chart__point chart__point--value" cx={positions[i]} cy={y(point.valueCents)} r={active === i ? 6.5 : 4.5} />
          ))}
          {last && lastName && (
            // On the other side of its line than the invested sum.
            <text
              className="chart__name"
              x={positions.at(-1)}
              y={y(last.valueCents) + (last.valueCents > invested ? -11 : 22)}
              textAnchor={positions.at(-1)! - left > textWidth(lastName) ? 'end' : 'start'}
            >
              {lastName}
            </text>
          )}
        </>
      )}
    </Chart>
  );
}

/** The same values as a table, newest first. */
export function ValueTable({ value }: { value: VehicleValue }) {
  return (
    <Table label="Schätzwerte" dense>
      <thead>
        <tr>
          <th scope="col">Datum</th>
          {['Wert', 'Investiert', 'Differenz'].map((name) => (
            <th key={name} scope="col" className="num">
              {name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {valuePoints(value)
          .toReversed()
          .map((point, i) => (
            <tr key={point.date + i}>
              <td>
                <span className="table__date">{formatDate(point.date)}</span>
                {point.source && <span className="table__line">{point.source}</span>}
              </td>
              <td className="num">
                <strong>{formatWholeEuro(point.valueCents)}</strong>
              </td>
              <td className="num">{formatWholeEuro(point.investedCents)}</td>
              <td className="num">{formatEstimateDelta(point.valueCents - point.investedCents)}</td>
            </tr>
          ))}
      </tbody>
    </Table>
  );
}
