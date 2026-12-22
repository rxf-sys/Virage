import { type ReactNode, type RefObject, useEffect, useRef, useState } from 'react';
import { useCompactLayout } from '../lib/useMediaQuery';
import { BackLink, type BackTarget } from './BackLink';

interface PageHeaderProps {
  /** For pages below another one. */
  back?: BackTarget;
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
}

/** A toolbar that stays in view on larger screens; on phones a large title that moves into the bar above. */
export function PageHeader({ back, title, description, actions }: PageHeaderProps) {
  const compact = useCompactLayout();
  const heading = useRef<HTMLHeadingElement>(null);

  return (
    <>
      {compact && <NavigationBar back={back} title={title} heading={heading} />}
      <header className={compact ? 'page__header' : 'page__header toolbar'}>
        {!compact && back && <BackLink {...back} />}
        <div className="page__title">
          <h1 ref={heading}>{title}</h1>
          {description && <p>{description}</p>}
        </div>
        {actions}
      </header>
    </>
  );
}

function NavigationBar({ back, title, heading }: { back?: BackTarget; title: string; heading: RefObject<HTMLHeadingElement | null> }) {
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
    </div>
  );
}
