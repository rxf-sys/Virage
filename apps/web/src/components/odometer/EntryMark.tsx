import { Button, Dialog, DialogTrigger, Popover } from 'react-aria-components';
import { Link } from 'react-router';
import { formatWholeEuro } from '../../lib/money';
import type { PastMark } from '../../lib/odometerLine';
import { describeEntries, describePlace, sumOf } from '../../lib/timeline';
import type { TimelineEntry } from '../../lib/types';

interface EntryMarkProps {
  mark: PastMark;
  /** Which side of the mark has more room. */
  side: 'left' | 'right';
}

/** One point of the line. Pointing at it tells what it is, pressing it leads to the pages of its entries. */
export function EntryMark({ mark: { kind, x, y, entries, hit }, side }: EntryMarkProps) {
  const name = describeEntries(entries);
  return (
    <DialogTrigger>
      <Button
        className="line__mark"
        aria-label={name}
        style={{ left: hit.left, top: hit.top, width: hit.right - hit.left, height: hit.bottom - hit.top }}
      >
        {({ isHovered, isFocusVisible }) => (
          <>
            <i className={`event event--${kind}`} style={{ left: x - hit.left, top: y - hit.top }} />
            {(isHovered || isFocusVisible) && (
              <span className={`tip line__tip line__tip--${side}`}>
                <EntryDetails entries={entries} limit={6} />
              </span>
            )}
          </>
        )}
      </Button>
      <Popover className="popover" placement="top">
        <Dialog className="popover__content" aria-label={entries.length > 1 ? name : entries[0]!.title}>
          <EntryDetails entries={entries} linked />
        </Dialog>
      </Popover>
    </DialogTrigger>
  );
}

function EntryDetails({ entries, limit = Infinity, linked = false }: { entries: TimelineEntry[]; limit?: number; linked?: boolean }) {
  const several = entries.length > 1;
  const sum = sumOf(entries);
  const hidden = entries.length > limit + 1 ? entries.length - limit : 0;
  return (
    <>
      {(hidden > 0 ? entries.slice(0, limit) : entries).map((entry) => (
        <span key={`${entry.kind}-${entry.id}`} className="line__entry">
          <span className="line__entry-title">
            <strong>{linked ? <Link to={entry.path}>{entry.title}</Link> : entry.title}</strong>
            {!!entry.costCents && <span>{formatWholeEuro(entry.costCents)}</span>}
          </span>
          <span className="tip__note">{[describePlace(entry), entry.detail].filter(Boolean).join(', ')}</span>
        </span>
      ))}
      {hidden > 0 && <span className="tip__note">und {hidden} mehr</span>}
      {several && sum > 0 && (
        <span className="line__entry-title line__sum">
          <span>Zusammen</span>
          <strong>{formatWholeEuro(sum)}</strong>
        </span>
      )}
    </>
  );
}
