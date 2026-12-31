import type { CSSProperties } from 'react';
import { Button, Dialog, DialogTrigger, Popover } from 'react-aria-components';
import { formatDate, formatKm } from '../../lib/format';
import type { Reminder } from '../../lib/types';
import { describeBriefly, type Upcoming } from '../../lib/upcoming';
import { UpcomingAction } from '../maintenance/UpcomingAction';
import { UpcomingWhen } from '../maintenance/UpcomingWhen';

interface DueMarkProps {
  upcoming: Upcoming;
  style: CSSProperties;
  onComplete: (reminder: Reminder) => void;
}

/** The name of something that lies ahead. Pressing it tells the rest and offers to get it done. */
export function DueMark({ upcoming, style, onComplete }: DueMarkProps) {
  const { title, note, due } = upcoming;
  return (
    <DialogTrigger>
      <Button className={`line__due line__due--${due.status}`} style={style}>
        <span className="line__due-title">{title}</span>{' '}
        <UpcomingWhen upcoming={upcoming} text={describeBriefly(upcoming)} />
      </Button>
      <Popover className="popover" placement="bottom start">
        <Dialog className="popover__content" aria-label={title}>
          {({ close }) => (
            <>
              <strong>{title}</strong>
              <UpcomingWhen upcoming={upcoming} />
              {due.nextDate && due.nextKm !== null && (
                <span>
                  Fällig am {formatDate(due.nextDate)} oder bei {formatKm(due.nextKm)}, was zuerst kommt.
                </span>
              )}
              {note && <span className="tip__note">{note}</span>}
              <UpcomingAction
                upcoming={upcoming}
                onComplete={(reminder) => {
                  close();
                  onComplete(reminder);
                }}
              />
            </>
          )}
        </Dialog>
      </Popover>
    </DialogTrigger>
  );
}
