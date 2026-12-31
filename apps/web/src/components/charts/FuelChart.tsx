import { dateTicks, dayNumber, textWidth, tickLabels, ticksBetween } from '../../lib/axis';
import { formatDate, formatKm, formatNumber } from '../../lib/format';
import { formatLitres, formatPricePerLitre } from '../../lib/fuel';
import { beforeAndAfter, formatMeasure, FUEL_MEASURES, type FuelMeasure, type FuelPoint, meanOf, trendOf } from '../../lib/fuelTrend';
import { formatEuro } from '../../lib/money';
import type { VersionSummary } from '../../lib/types';
import { useElementWidth } from '../../lib/useElementWidth';
import { useCompactLayout } from '../../lib/useMediaQuery';
import { Table } from '../Table';
import { axisWidth, Chart, linePath, ValueAxis } from './Chart';

/** Room above the drawing for the unit and the names of the builds. */
const TOP = 26;
const BOTTOM = 24;
/** Between the first or last value and the edge. */
const PADDING = 8;

/** Every fill as a dot, their trend as a line, and what they were on average before and after the last build. */
export function FuelChart({ points, versions, measure }: { points: FuelPoint[]; versions: VersionSummary[]; measure: FuelMeasure }) {
  const [host, width] = useElementWidth<HTMLDivElement>();
  const height = width < 480 ? 200 : 240;
  const { label, unit } = FUEL_MEASURES[measure];
  const values = points.map((point) => meanOf([point], measure));
  const ticks = ticksBetween(Math.min(...values), Math.max(...values));
  const labels = tickLabels(ticks);
  const left = axisWidth(labels);
  const from = points[0]!.date;
  const to = points.at(-1)!.date;
  const start = left + PADDING;
  const end = width - PADDING;
  const x = (date: string) => start + ((dayNumber(date) - dayNumber(from)) / (dayNumber(to) - dayNumber(from) || 1)) * (end - start);
  const y = (value: number) => TOP + (1 - (value - ticks[0]!) / (ticks.at(-1)! - ticks[0]!)) * (height - TOP - BOTTOM);
  const positions = points.map(({ date }) => x(date));

  // A build does not change what a litre costs.
  const split = measure === 'price' ? null : beforeAndAfter(points, versions);
  const splitX = split ? x(split.since) : 0;
  const means = split
    ? [
        { ...split.before, from: x(split.before.points[0]!.date), to: splitX, name: splitX - PADDING, room: splitX - left, anchor: 'end' as const },
        { ...split.after, from: splitX, to: end, name: splitX + PADDING, room: width - splitX, anchor: 'start' as const },
      ]
    : [];

  return (
    <Chart
      host={host}
      width={width}
      height={height}
      label={`${label} je Tankfüllung`}
      positions={positions}
      readout={(i) => {
        const p = points[i]!;
        const price = formatPricePerLitre(p.totalCents / (p.volumeMl / 1000));
        return {
          title: `${formatMeasure(values[i]!, measure)} ${unit}`,
          notes: [`${formatDate(p.date)}, ${formatKm(p.mileageKm)}`, [`${formatLitres(p.volumeMl)} zu ${price}`, p.station].filter(Boolean).join(', ')],
        };
      }}
    >
      {(active) => (
        <>
          <ValueAxis ticks={ticks} labels={labels} y={y} left={left} right={width} />
          <text x={left} y={11}>
            {unit}
          </text>
          {dateTicks(from, to, Math.floor((end - start) / 48)).map((tick) => (
            <text key={tick.date} x={x(tick.date)} y={height - 5} textAnchor="middle">
              {tick.label}
            </text>
          ))}
          {split && <path className="chart__split" d={`M${splitX} ${TOP - 10}V${height - BOTTOM}`} />}
          {points.map((point, i) => (
            <circle key={point.entryId} className="chart__fuel chart__dot" cx={positions[i]} cy={y(values[i]!)} r={2.6} />
          ))}
          <path className="chart__trend" d={linePath(trendOf(points, measure).map((value, i) => [positions[i]!, y(value)]))} />
          {means.map((phase) => {
            const mean = meanOf(phase.points, measure);
            const names = [phase.label, phase.number > 0 && `V${phase.number}`].filter(Boolean).map((name) => `${name}: ${formatMeasure(mean, measure)}`);
            const name = names.find((text) => textWidth(text) < phase.room - PADDING);
            return (
              <g key={phase.anchor}>
                <path className="chart__mean" d={`M${phase.from} ${y(mean)}H${phase.to}`} />
                {/* The text above the chart names both numbers, so nothing is lost without room for them. */}
                {name && (
                  <text className="chart__name" x={phase.name} y={TOP} textAnchor={phase.anchor}>
                    {name}
                  </text>
                )}
              </g>
            );
          })}
          {active !== null && (
            <>
              <path className="chart__cursor" d={`M${positions[active]} ${TOP}V${height - BOTTOM}`} />
              <circle className="chart__fuel chart__point" cx={positions[active]} cy={y(values[active]!)} r={5.5} />
            </>
          )}
        </>
      )}
    </Chart>
  );
}

/** The same fills as a table, newest first; on phones, where the columns do not fit, the rest stands below the date. */
export function FuelTable({ points, measure }: { points: FuelPoint[]; measure: FuelMeasure }) {
  const compact = useCompactLayout();
  return (
    <Table label="Tankfüllungen" dense>
      <thead>
        <tr>
          <th scope="col">Datum</th>
          {[...(compact ? [] : ['Kilometerstand', 'Liter', 'Betrag']), FUEL_MEASURES[measure].unit].map((name) => (
            <th key={name} scope="col" className="num">
              {name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {points.toReversed().map((point) => {
          const cells = {
            mileage: formatNumber(point.mileageKm),
            litres: formatLitres(point.volumeMl),
            amount: formatEuro(point.totalCents),
          };
          return (
            <tr key={point.entryId}>
              <td>
                <span className="table__date">{formatDate(point.date)}</span>
                {compact && <span className="table__line">{`${cells.litres} für ${cells.amount} bei ${formatKm(point.mileageKm)}`}</span>}
              </td>
              {!compact && (
                <>
                  <td className="num">{cells.mileage}</td>
                  <td className="num">{cells.litres.replace(/\sl$/, '')}</td>
                  <td className="num">{cells.amount}</td>
                </>
              )}
              <td className="num">
                <strong>{formatMeasure(meanOf([point], measure), measure)}</strong>
              </td>
            </tr>
          );
        })}
      </tbody>
    </Table>
  );
}
