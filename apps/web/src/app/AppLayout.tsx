import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Link, NavLink, useLocation, useOutlet } from 'react-router';
import { Icon } from '../components/Icon';
import { LogoMark } from '../components/Logo';
import { type ServerStatus, useServerHealth } from '../lib/useServerHealth';
import { NAV_ITEMS } from './navigation';

const STATUS_TEXT: Record<ServerStatus, string> = {
  checking: 'Server wird geprüft …',
  online: 'Server verbunden',
  offline: 'Server nicht erreichbar',
};

export function AppLayout() {
  const location = useLocation();
  const outlet = useOutlet();
  const reduceMotion = useReducedMotion();
  const serverStatus = useServerHealth();

  return (
    <div className="shell">
      <nav className="sidebar" aria-label="Hauptnavigation">
        <Link to="/" className="sidebar__brand">
          <LogoMark size={30} animate />
          Virage
        </Link>
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            className={({ isActive }) =>
              isActive || (item.to === '/' && location.pathname.startsWith('/vehicles')) ? 'sidebar__link active' : 'sidebar__link'
            }
          >
            <Icon name={item.icon} />
            {item.label}
          </NavLink>
        ))}
        <div className="sidebar__footer">
          <span className="label">Status</span>
          <span className="status" role="status">
            <span className={`status__dot status__dot--${serverStatus}`} />
            {STATUS_TEXT[serverStatus]}
          </span>
        </div>
      </nav>
      <main className="content">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={location.pathname}
            initial={reduceMotion ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: -8 }}
            transition={{ duration: 0.35, ease: [0.2, 0.7, 0.2, 1] }}
          >
            {outlet}
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
}
