import { AnimatePresence, motion } from 'motion/react';
import { Link } from 'react-router';
import { formatDate } from '../../lib/format';
import { DUE_LABELS, describeDue } from '../../lib/maintenance';
import type { Reminder } from '../../lib/types';
import { StatusPill } from '../StatusPill';

interface ReminderListProps {
  reminders: Reminder[];
  showVehicle?: boolean;
  busy?: boolean;
  onDelete?: (reminder: Reminder) => void;
}

export function ReminderList({ reminders, showVehicle = false, busy, onDelete }: ReminderListProps) {
  return (
    <ul className="reminder-list">
      <AnimatePresence initial={false}>
        {reminders.map((r) => (
          <motion.li
            key={r.id}
            layout
            className={`reminder reminder--${r.due.status}`}
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0 }}
          >
            <div className="reminder__main">
              {showVehicle && (
                <Link to={`/vehicles/${r.vehicleId}`} className="reminder__vehicle">
                  {r.vehicleLabel}
                </Link>
              )}
              <span className="reminder__title">{r.title}</span>
              <span className="reminder__meta">
                {describeDue(r.due)}
                {r.due.nextDate && r.due.status !== 'done' && ` · ${formatDate(r.due.nextDate)}`}
              </span>
            </div>
            <StatusPill status={`due-${r.due.status}`} label={DUE_LABELS[r.due.status]} />
            {onDelete && (
              <button type="button" className="btn btn--small" disabled={busy} aria-label={`${r.title} löschen`} onClick={() => onDelete(r)}>
                Löschen
              </button>
            )}
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  );
}
