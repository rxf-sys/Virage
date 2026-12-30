import { useQuery } from '@tanstack/react-query';
import { Link, NavLink } from 'react-router';
import { BackupState } from '../components/backup/BackupState';
import { Icon, type IconName } from '../components/Icon';
import { LogoMark } from '../components/Logo';
import { ServerState } from '../components/ServerState';
import { ThemePicker } from '../components/ThemePicker';
import { queries } from '../lib/queries';
import { SEARCH_SHORTCUT } from '../lib/shortcuts';
import { useAuth } from './auth';
import { ACCESS_ITEM, NAV_ITEMS } from './navigation';
import type { ShellState } from './shell';

function SidebarLink({ to, icon, label }: { to: string; icon: IconName; label: string }) {
  return (
    <NavLink to={to} end={to === '/'} className={({ isActive }) => (isActive ? 'sidebar__link active' : 'sidebar__link')}>
      <Icon name={icon} />
      <span className="sidebar__text">{label}</span>
    </NavLink>
  );
}

/** Navigation of larger screens. */
export function Sidebar({ theme, chooseTheme, serverStatus, openSearch }: ShellState) {
  const { loginEnabled } = useAuth();
  const vehicles = useQuery(queries.vehicles());
  const navItems = loginEnabled ? [...NAV_ITEMS, ACCESS_ITEM] : NAV_ITEMS;

  return (
    <div className="shell__sidebar">
      <nav className="sidebar" aria-label="Hauptnavigation">
        <Link to="/" className="sidebar__brand">
          <LogoMark size={22} animate color="var(--label)" />
          Virage
        </Link>
        <button type="button" className="sidebar__search" onClick={openSearch}>
          <Icon name="search" />
          <span className="sidebar__text">Suchen</span>
          <kbd>{SEARCH_SHORTCUT}</kbd>
        </button>
        <div className="sidebar__items">
          {navItems.map((item) => (
            <SidebarLink key={item.to} {...item} />
          ))}
          {vehicles.data && vehicles.data.length > 0 && (
            <>
              <span className="sidebar__section">Fahrzeuge</span>
              {vehicles.data.map((v) => (
                <SidebarLink key={v.id} to={`/vehicles/${v.id}`} icon="car" label={[v.model, v.variant].filter(Boolean).join(' ')} />
              ))}
            </>
          )}
        </div>
        <div className="sidebar__footer">
          <ThemePicker value={theme} onChange={chooseTheme} />
          <ServerState status={serverStatus} />
          <BackupState />
        </div>
      </nav>
    </div>
  );
}
