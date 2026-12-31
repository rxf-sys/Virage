import { todayIso } from '@virage/shared';
import { useMemo } from 'react';
import { Toolbar } from 'react-aria-components';
import { Link } from 'react-router';
import { carSize } from '../../lib/bodies';
import { formatKm } from '../../lib/format';
import { FULL_SCALE } from '../../lib/lineup';
import { BASEMENT, GROUND, layOutAhead, layOutPast, NOSE, roadPath } from '../../lib/odometerLine';
import { describeAll } from '../../lib/upcoming';
import { useElementWidth } from '../../lib/useElementWidth';
import { useMediaQuery } from '../../lib/useMediaQuery';
import { CarPicture } from '../car/CarPicture';
import { DueMark } from './DueMark';
import { EntryMark } from './EntryMark';
import { EventChips } from './EventChips';
import { LineFacts } from './LineFacts';
import type { LineProps } from './OdometerLine';
import { Odometer } from './Odometer';

/** Where the car stands, as a share of the column. */
const CAR_AT = 0.62;
/** From the edge of the column to the first entry. */
const START = 6;
/** Half of the line, which the car stands on. */
const HALF_LINE = 2;
/** Where the numbers begin, right of the odometer. */
const FACTS = { least: 368, share: 0.345 };
/** Down to the last line of a name on the road. */
const NAME_HEIGHT = 34;

/** The line across the whole page. Costs go down from it, the road ahead goes up. */
export function WideLine({ vehicle, timeline, upcoming, filter, onFilter, onEnterMileage, onComplete }: LineProps) {
  const [stage, width] = useElementWidth<HTMLDivElement>();
  const [column, columnWidth] = useElementWidth<HTMLDivElement>();
  const target = useMediaQuery('(pointer: coarse)') ? 44 : 24;
  const { mileageKm } = vehicle;
  const today = todayIso();
  const side = Math.round((width - columnWidth) / 2);
  const at = side + Math.round(columnWidth * CAR_AT);

  const past = useMemo(
    () => layOutPast({ entries: timeline?.entries ?? [], years: timeline?.years ?? [], mileageKm, today, from: side + START, to: at - NOSE, filter, target }),
    [timeline, mileageKm, today, side, at, filter, target],
  );
  const ahead = layOutAhead(upcoming ?? [], { at, width, today });
  // As long as the entries are not known, what most cars need, so that the page below stays where it is.
  const depth = Math.max(timeline ? past.depth : BASEMENT, ahead.depth);
  const height = GROUND + depth;
  const road = roadPath(at, width);
  const late = ahead.overdue.at(-1);
  const servicePath = `/vehicles/${vehicle.id}?tab=service`;

  return (
    <>
      <div ref={stage} className="line__stage" style={{ height }}>
        <svg width={width} height={height} viewBox={`0 ${-GROUND} ${width} ${height}`} aria-hidden="true">
          <path className="line__page" d={`M0 0H${at}${road}V${depth}H0Z`} />
          {past.years.map(({ year, x, box }) => (
            <path key={year} className="line__year" d={`M${x} 0V${box.bottom}`} />
          ))}
          {past.marks.map(({ key, kind, x, y }) => y > 0 && <path key={key} className={`line__drop event--${kind}`} d={`M${x} 0V${y}`} />)}
          {ahead.marks.map(({ upcoming: { key }, x, y, top }) => (
            <path key={key} className="line__leader" d={`M${x} ${y}V${top + NAME_HEIGHT}`} />
          ))}
          {late && <path className="line__late" d={`M${at} 0V${late.top + NAME_HEIGHT}`} />}
          <path className="line__track" d={`M0 0H${at}`} />
          <path className="line__road" d={`M${at} 0${road}`} />
          {ahead.marks.map(({ upcoming: { key, due }, x, y }) => (
            <circle key={key} className={`line__date line__date--${due.status}`} cx={x} cy={y} r={7} />
          ))}
          <circle className={`line__today${late ? ' line__today--late' : ''}`} cx={at} cy={0} r={11} />
        </svg>

        <div className="line__head" style={{ left: side }}>
          <Odometer mileageKm={mileageKm} timeline={timeline} onEnterMileage={onEnterMileage} />
        </div>
        <LineFacts vehicle={vehicle} style={{ left: side + Math.max(FACTS.least, Math.round(columnWidth * FACTS.share)), right: Math.round((width - at) * 0.08) + 16 }} />
        <div className="line__car" style={{ right: width - at + HALF_LINE, bottom: height - GROUND + HALF_LINE }}>
          <CarPicture vehicle={vehicle} scale={Math.min(FULL_SCALE, (at - side) / carSize(vehicle).length)} />
        </div>

        <div className="line__ground" style={{ top: GROUND }}>
          <div aria-hidden="true">
            {past.years.map(
              ({ year, mileageKm: km, named, box }) =>
                named && (
                  <span key={year} className="line__year-name" style={{ left: box.left, top: box.top }}>
                    <strong>{year}</strong>
                    {km !== null && formatKm(Math.round(km / 100) * 100)}
                  </span>
                ),
            )}
            {past.labels.map(({ key, text, amount, box, side: where }) => (
              <span key={key} className="line__label" style={where === 'right' ? { left: box.left, top: box.top } : { right: width - box.right, top: box.top }}>
                {text} <span>{amount}</span>
              </span>
            ))}
            <strong className="line__now" style={{ right: width - past.now.right, top: past.now.top }}>
              Heute
            </strong>
          </div>
          {past.marks.length > 0 && (
            <Toolbar aria-label="Einträge auf der Linie">
              {past.marks.map((mark) => (
                <EntryMark key={mark.key} mark={mark} side={mark.x > width / 2 ? 'left' : 'right'} />
              ))}
            </Toolbar>
          )}
          {timeline?.entries.length === 0 && (
            <p className="line__hint" style={{ left: side, width: at - side - 100 }}>
              Noch keine Einträge. Wartungen, Teile und Messungen erscheinen hier bei ihrem Kilometerstand.
            </p>
          )}
          {upcoming?.length === 0 && (
            <p className="line__hint" style={{ left: at + NOSE, right: 16 }}>
              Noch keine Termine. Lege unter <Link to={servicePath}>Wartung</Link> Erinnerungen an, dann stehen sie hier vor dem Auto.
            </p>
          )}
          {[...ahead.overdue.map((mark) => ({ ...mark, x: at })), ...ahead.marks].map(({ upcoming: item, x, top }) => (
            <DueMark key={item.key} upcoming={item} style={{ left: x + 1, top, maxWidth: Math.max(90, width - x - 6) }} onComplete={onComplete} />
          ))}
        </div>
      </div>

      <div ref={column} className="line__foot">
        <EventChips entries={timeline?.entries ?? []} value={filter} onChange={onFilter} />
        {past.marks.some(({ y }) => y > 0) && <span className="line__legend">Je tiefer der Punkt, desto teurer der Eintrag.</span>}
        {upcoming && ahead.more > 0 && (
          <Link to={servicePath} className="line__more">
            {describeAll(upcoming)}
          </Link>
        )}
      </div>
    </>
  );
}
