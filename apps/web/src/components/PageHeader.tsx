import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useCompactLayout } from '../lib/useMediaQuery';
import { type ActionItem, ActionMenu } from './ActionMenu';
import { BackLink, type BackTarget } from './BackLink';

interface PageHeaderProps {
  /** For pages below another one. */
  back?: BackTarget;
  title: string;
  /** Belongs to the title, such as the plate of a vehicle: next to it, or on phones in front of the description. */
  badge?: ReactNode;
  description?: ReactNode;
  /** The areas of the page: a `SegmentedControl` of the kind `tabs`. */
  tabs?: ReactNode;
  /** Something to press right away. */
  actions?: ReactNode;
  /** The button that adds something to the page, with an `ActionLabel`. */
  add?: ReactNode;
  menu?: {
    label: string;
    disabled?: boolean;
    /** Links marked as `prominent` are buttons of their own where there is room for them. */
    items: (ActionItem & { prominent?: boolean })[];
  };
}

/** The sand above every page. Title, areas and actions stay in view; on phones the description moves away with the page. */
export function PageHeader({ back, title, badge, description, tabs, actions, add, menu }: PageHeaderProps) {
  const compact = useCompactLayout();
  const direct = compact ? [] : (menu?.items.filter((item) => item.prominent) ?? []);
  const rest = menu?.items.filter((item) => !direct.includes(item)) ?? [];

  return (
    <>
      <header className="sand header">
        {back && <BackLink {...back} />}
        <div className="header__title">
          <h1>{title}</h1>
          {!compact && badge}
          {!compact && description && <p>{description}</p>}
        </div>
        {tabs}
        {(actions || add || menu) && (
          <div className="header__actions">
            {actions}
            {direct.map(({ label, href = '', download }) =>
              download ? (
                <a key={label} href={href} className="btn" download>
                  {label}
                </a>
              ) : (
                <Link key={label} to={href} className="btn">
                  {label}
                </Link>
              ),
            )}
            {add}
            {menu && rest.length > 0 && <ActionMenu label={menu.label} disabled={menu.disabled} items={rest} />}
          </div>
        )}
      </header>
      {compact && (badge || description) && (
        <p className="sand header-note">
          {badge}
          {description && <span>{description}</span>}
        </p>
      )}
    </>
  );
}
