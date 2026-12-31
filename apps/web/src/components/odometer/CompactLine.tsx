import { useState } from 'react';
import { carSize } from '../../lib/bodies';
import { formatWholeEuro } from '../../lib/money';
import { roadPath } from '../../lib/odometerLine';
import { describePlace } from '../../lib/timeline';
import { useElementWidth } from '../../lib/useElementWidth';
import { useInspection } from '../../lib/useInspection';
import { CarPicture } from '../car/CarPicture';
import { EmptyNote } from '../EmptyState';
import { LicensePlate } from '../LicensePlate';
import { List, ListRow, ListText, ListValue } from '../List';
import { UpcomingAction } from '../maintenance/UpcomingAction';
import { UpcomingWhen } from '../maintenance/UpcomingWhen';
import { Section } from '../Section';
import { EventChips } from './EventChips';
import { LineFacts } from './LineFacts';
import type { LineProps } from './OdometerLine';
import { Odometer } from './Odometer';

/** What is left of the road next to the car. */
const ROAD = 56;
const CLIMB = 58;
const MAX_LENGTH = 470;
/** Above the car, for the odometer. */
const HEAD = 106;
/** Of the page below the line. */
const FOOT = 14;
const HALF_LINE = 2;
/** How much of each list is there before all of it is asked for. */
const SHOWN = 3;

/** The car on its line, and below it the same as on the wide one: a list of what lies ahead and one of what was. */
export function CompactLine({ vehicle, timeline, upcoming, filter, onFilter, onEnterMileage, onComplete }: LineProps) {
  const [stage, width] = useElementWidth<HTMLDivElement>();
  const [expanded, setExpanded] = useState(false);
  const inspection = useInspection(vehicle.id);
  const { length, height: carHeight } = carSize(vehicle);
  const at = width - ROAD;
  const scale = Math.min(at - 10, MAX_LENGTH) / length;
  const ground = HEAD + Math.round(carHeight * scale);
  const height = ground + FOOT;
  const road = roadPath(at, width, CLIMB);
  const late = upcoming?.[0]?.due.status === 'overdue';

  const entries = timeline?.entries.filter(({ kind }) => filter === 'all' || kind === filter).toReversed();
  const limit = expanded ? Infinity : SHOWN;
  const hidden = [
    upcoming && upcoming.length > SHOWN && `${upcoming.length} Termine`,
    entries && entries.length > SHOWN && `${entries.length} Einträge`,
  ].filter(Boolean);

  return (
    <>
      <div ref={stage} className="line__stage" style={{ height }}>
        <svg width={width} height={height} viewBox={`0 ${-ground} ${width} ${height}`} aria-hidden="true">
          <path className="line__page" d={`M0 0H${at}${road}V${FOOT}H0Z`} />
          <path className="line__track" d={`M0 0H${at}`} />
          <path className="line__road" d={`M${at} 0${road}`} />
          <circle className={`line__today${late ? ' line__today--late' : ''}`} cx={at} cy={0} r={9.5} />
        </svg>
        <div className="line__head">
          <Odometer mileageKm={vehicle.mileageKm} timeline={timeline} onEnterMileage={onEnterMileage} />
          {vehicle.licensePlate && <LicensePlate plate={vehicle.licensePlate} inspection={inspection} small />}
        </div>
        <div className="line__car" style={{ right: width - at, bottom: FOOT + HALF_LINE }}>
          <CarPicture vehicle={vehicle} scale={scale} />
        </div>
      </div>
      <LineFacts vehicle={vehicle} limit={3} />

      <Section title="Voraus">
        {upcoming?.length === 0 && <EmptyNote icon="reminder">Noch keine Termine. Lege unter Wartung Erinnerungen an, dann stehen sie hier.</EmptyNote>}
        {upcoming && upcoming.length > 0 && (
          <div className="way way--ahead">
            <List>
              {upcoming.slice(0, limit).map((item) => (
                <ListRow
                  key={item.key}
                  leading={<i className={`way__stop line__date--${item.due.status}`} />}
                  title={item.title}
                  actions={<UpcomingAction upcoming={item} onComplete={onComplete} />}
                >
                  <UpcomingWhen upcoming={item} />
                </ListRow>
              ))}
            </List>
          </div>
        )}
      </Section>

      <Section title="Bisher">
        <EventChips entries={timeline?.entries ?? []} value={filter} onChange={onFilter} />
        {timeline?.entries.length === 0 && (
          <EmptyNote icon="history">Noch keine Einträge. Wartungen, Teile und Messungen erscheinen hier mit ihrem Kilometerstand.</EmptyNote>
        )}
        {entries && entries.length > 0 && (
          <div className="way">
            <List ordered>
              {entries.slice(0, limit).map((entry) => (
                <ListRow
                  key={`${entry.kind}-${entry.id}`}
                  to={entry.path}
                  leading={<i className={`way__stop event event--${entry.kind}`} />}
                  title={entry.title}
                  trailing={!!entry.costCents && <ListValue>{formatWholeEuro(entry.costCents)}</ListValue>}
                >
                  <ListText>{describePlace(entry)}</ListText>
                </ListRow>
              ))}
            </List>
          </div>
        )}
        {hidden.length > 0 && (
          <button type="button" className="list__more" onClick={() => setExpanded(!expanded)}>
            {expanded ? 'Weniger zeigen' : `Alle ${hidden.join(' und ')}`}
          </button>
        )}
      </Section>
    </>
  );
}
