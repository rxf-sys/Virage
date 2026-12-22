import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Link, NavLink, useLocation, useOutlet } from 'react-router';
import { Icon } from '../components/Icon';
import { LogoMark } from '../components/Logo';
import { api } from '../lib/api';
import { THEME_CHOICES, THEME_LABELS, useTheme } from '../lib/theme';
import { useAsync } from '../lib/useAsync';
import { type ServerStatus, useServerHealth } from '../lib/useServerHealth';
import { useAuth } from './auth';
import { ACCESS_ITEM, NAV_ITEMS } from './navigation';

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
  const { choice, choose } = useTheme();
  const { loginEnabled } = useAuth();
  const navItems = loginEnabled ? [...NAV_ITEMS, ACCESS_ITEM] : NAV_ITEMS;
  // Reload the vehicle list when the route changes, so added or renamed vehicles show up.
  const vehicles = useAsync(() => api.listVehicles(), [location.pathname]);

  return (
    <div className="shell">
      <div className="shell__sidebar">
        <nav className="sidebar" aria-label="Hauptnavigation">
          <Link to="/" className="sidebar__brand">
            <LogoMark size={22} animate color="var(--label)" />
            Virage
          </Link>
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) => (isActive ? 'sidebar__link active' : 'sidebar__link')}
            >
              <Icon name={item.icon} />
              {item.label}
            </NavLink>
          ))}
          {vehicles.data && vehicles.data.length > 0 && (
            <>
              <span className="sidebar__section">Fahrzeuge</span>
              {vehicles.data.map((v) => (
                <NavLink key={v.id} to={`/vehicles/${v.id}`} className={({ isActive }) => (isActive ? 'sidebar__link active' : 'sidebar__link')}>
                  <Icon name="car" />
                  <span className="sidebar__text">{[v.model, v.variant].filter(Boolean).join(' ')}</span>
                </NavLink>
              ))}
            </>
          )}
          <div className="sidebar__footer">
            <div className="segmented segmented--small" role="radiogroup" aria-label="Darstellung">
              {THEME_CHOICES.map((c) => (
                <button key={c} type="button" role="radio" aria-checked={choice === c} className="segmented__item" onClick={() => choose(c)}>
                  {THEME_LABELS[c]}
                </button>
              ))}
            </div>
            <span className="status" role="status">
              <span className={`status__dot status__dot--${serverStatus}`} />
              {STATUS_TEXT[serverStatus]}
            </span>
          </div>
        </nav>
      </div>
      <main className="content">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={location.pathname}
            initial={reduceMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? undefined : { opacity: 0 }}
            transition={{ duration: 0.25, ease: [0.2, 0.7, 0.2, 1] }}
          >
            {outlet}
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
}
