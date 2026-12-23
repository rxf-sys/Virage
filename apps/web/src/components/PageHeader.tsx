import { type ReactNode, type RefObject, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useCompactLayout } from '../lib/useMediaQuery';
import { type ActionItem, ActionMenu } from './ActionMenu';
import { BackLink, type BackTarget } from './BackLink';

interface PageHeaderProps {
  /** For pages below another one. */
  back?: BackTarget;
  title: string;
  description?: ReactNode;
  /** Something to press right away; below the title on phones. */
  actions?: ReactNode;
  /** The button that adds something to the page, with an `AddLabel`; in the bar on phones. */
  add?: ReactNode;
  menu?: {
    label: string;
    disabled?: boolean;
    /** Links marked as `prominent` are buttons of their own where there is room for them. */
    items: (ActionItem & { prominent?: boolean })[];
  };
}

/** A toolbar that stays in view on larger screens; on phones a large title that moves into the bar above. */
export function PageHeader({ back, title, description, actions, add, menu }: PageHeaderProps) {
  const compact = useCompactLayout();
  const heading = useRef<HTMLHeadingElement>(null);
  const direct = compact ? [] : (menu?.items.filter((item) => item.prominent) ?? []);
  const rest = menu?.items.filter((item) => !direct.includes(item)) ?? [];

  const buttons = (add || menu) && (
    <div className="actions">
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
  );

  return (
    <>
      {compact && <NavigationBar back={back} title={title} heading={heading} buttons={buttons} />}
      <header className={compact ? 'page__header' : 'page__header toolbar'}>
        {!compact && back && <BackLink {...back} />}
        <div className="page__title">
          <h1 ref={heading}>{title}</h1>
          {description && <p>{description}</p>}
        </div>
        {actions}
        {!compact && buttons}
      </header>
    </>
  );
}

interface NavigationBarProps {
  back?: BackTarget;
  title: string;
  heading: RefObject<HTMLHeadingElement | null>;
  buttons?: ReactNode;
}

function NavigationBar({ back, title, heading, buttons }: NavigationBarProps) {
  const bar = useRef<HTMLDivElement>(null);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    // The large title counts as gone once it is behind the bar.
    const observer = new IntersectionObserver(([entry]) => setCollapsed(!entry!.isIntersecting && entry!.boundingClientRect.top < bar.current!.offsetHeight), {
      rootMargin: `-${bar.current!.offsetHeight}px 0px 0px 0px`,
    });
    observer.observe(heading.current!);
    return () => observer.disconnect();
  }, [heading]);

  return (
    <div ref={bar} className={`navbar${back ? '' : ' navbar--root'}${collapsed ? ' navbar--collapsed' : ''}`}>
      {back && <BackLink {...back} />}
      {/* The heading itself is what screen readers get. */}
      <span className="navbar__title" aria-hidden="true">
        {title}
      </span>
      {buttons}
    </div>
  );
}
