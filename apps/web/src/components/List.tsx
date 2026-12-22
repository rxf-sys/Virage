import { AnimatePresence, motion } from 'motion/react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Icon } from './Icon';

interface ListProps {
  label?: string;
  /** For entries in a meaningful order, such as a history. */
  ordered?: boolean;
  children: ReactNode;
}

/** The one list of the app. Its children are `ListRow`s with a key. */
export function List({ label, ordered = false, children }: ListProps) {
  const Tag = ordered ? 'ol' : 'ul';
  return (
    <Tag className="list" aria-label={label}>
      <AnimatePresence initial={false}>{children}</AnimatePresence>
    </Tag>
  );
}

interface ListRowProps {
  /** A short sign, code or number in front of the text. */
  leading?: ReactNode;
  /** What the entry belongs to, in a small line above the title. */
  overline?: ReactNode;
  title: ReactNode;
  /** Lines below the title; `ListText` for plain text. */
  children?: ReactNode;
  trailing?: ReactNode;
  actions?: ReactNode;
  /** On phones, puts the actions below the text. For rows with more than one. */
  wrapActions?: boolean;
  /** Makes the whole row a link … */
  to?: string;
  /** … or a button that is `pressed` or not. */
  onPress?: () => void;
  pressed?: boolean;
}

export function ListRow({ leading, overline, title, children, trailing, actions, wrapActions = false, to, onPress, pressed }: ListRowProps) {
  // A button may only hold text-level elements.
  const Box = onPress ? 'span' : 'div';
  const content = (
    <>
      {leading && <Box className="list__leading">{leading}</Box>}
      <Box className="list__main">
        {overline && <span className="list__overline">{overline}</span>}
        <span className="list__title">{title}</span>
        {children}
      </Box>
      {(trailing || to) && (
        <Box className="list__trailing">
          {trailing}
          {to && (
            <span className="list__chevron">
              <Icon name="forward" size={14} />
            </span>
          )}
        </Box>
      )}
    </>
  );
  return (
    <motion.li className="list__item" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      {to ? (
        <Link to={to} className="list__row list__row--action">
          {content}
        </Link>
      ) : onPress ? (
        <button type="button" className="list__row list__row--action" aria-pressed={pressed} onClick={onPress}>
          {content}
        </button>
      ) : (
        <div className={`list__row${wrapActions ? ' list__row--wrap' : ''}`}>
          {content}
          {actions && <div className="list__actions">{actions}</div>}
        </div>
      )}
    </motion.li>
  );
}

export const ListText = ({ children }: { children: ReactNode }) => <span className="list__text">{children}</span>;

/** An amount or measurement at the end of a row. */
export const ListValue = ({ children }: { children: ReactNode }) => <span className="list__value">{children}</span>;
