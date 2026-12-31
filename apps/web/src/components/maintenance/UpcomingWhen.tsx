import { describeUpcoming, type Upcoming } from '../../lib/upcoming';

/** When something is due, in the colour of its state as long as it needs attention. */
export function UpcomingWhen({ upcoming, text = describeUpcoming(upcoming) }: { upcoming: Upcoming; text?: string }) {
  const { status } = upcoming.due;
  const tone = status === 'overdue' ? 'red' : status === 'soon' && 'orange';
  return <span className="list__text">{tone ? <span className={`status-text tone--${tone}`}>{text}</span> : text}</span>;
}
