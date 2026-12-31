import { Children, type ReactElement, type ReactNode, useState } from 'react';
import { Link } from 'react-router';
import { Icon } from './Icon';

interface ListProps {
  label?: string;
  /** For entries in a meaningful order, such as a history. */
  ordered?: boolean;
  /** Shows only the first entries until the user asks for all of them. */
  limit?: number;
  children: ReactNode;
}

/** The one list of the app. Its children are `ListRow`s with a key. */
export function List({ label, ordered = false, limit, children }: ListProps) {
  const Tag = ordered ? 'ol' : 'ul';
  const { shown, more } = useLimit(Children.toArray(children) as ReactElement[], limit);
  // Rows that come later fade in, which shows what is new.
  const [first] = useState(() => new Set(shown.map((row) => row.key)));
  return (
    <>
      <Tag className="list" aria-label={label}>
        {shown.map((row) => (
          <li key={row.key} className={`list__item${first.has(row.key) ? '' : ' appears'}`}>
            {row}
          </li>
        ))}
      </Tag>
      {more}
    </>
  );
}

/** For tables and lists of their own kind: the first entries, and the button below them that shows the rest. */
export function useLimit<T>(items: T[], limit = Infinity): { shown: T[]; more: ReactNode } {
  const [expanded, setExpanded] = useState(false);
  if (expanded || items.length <= limit) return { shown: items, more: null };
  return {
    shown: items.slice(0, limit),
    more: (
      <button type="button" className="list__more" onClick={() => setExpanded(true)}>
        Alle {items.length} anzeigen
      </button>
    ),
  };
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
  /** An `ActionMenu`, or a single small button. */
  actions?: ReactNode;
  /** Makes the whole row a link … */
  to?: string;
  /** … or a button that is `pressed` or not. */
  onPress?: () => void;
  pressed?: boolean;
}

/** One entry of a `List`. */
export function ListRow({ leading, overline, title, children, trailing, actions, to, onPress, pressed }: ListRowProps) {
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
      {trailing && <Box className="list__trailing">{trailing}</Box>}
      {to && (
        <span className="list__chevron">
          <Icon name="forward" size={14} />
        </span>
      )}
    </>
  );
  if (to) {
    return (
      <Link to={to} className="list__row list__row--action">
        {content}
      </Link>
    );
  }
  if (onPress) {
    return (
      <button type="button" className="list__row list__row--action" aria-pressed={pressed} onClick={onPress}>
        {content}
      </button>
    );
  }
  return (
    <div className="list__row">
      {content}
      {actions && <div className="list__actions">{actions}</div>}
    </div>
  );
}

export const ListText = ({ children }: { children: ReactNode }) => <span className="list__text">{children}</span>;

/** An amount or measurement at the end of a row. */
export const ListValue = ({ children }: { children: ReactNode }) => <span className="list__value">{children}</span>;
