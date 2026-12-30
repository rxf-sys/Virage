import { Link, useLocation } from 'react-router';
import { Icon } from '../components/Icon';
import { NAV_ITEMS, ownsPath, SETTINGS_ITEM } from './navigation';

/** Navigation of phones. A tab stays marked on the pages below it and leads back to its first page. */
export function TabBar() {
  const { pathname } = useLocation();
  return (
    <nav className="tabbar" aria-label="Hauptnavigation" data-theme="dark">
      {[...NAV_ITEMS, SETTINGS_ITEM].map((item) => (
        <Link key={item.to} to={item.to} className="tabbar__item" aria-current={pathname === item.to ? 'page' : ownsPath(item, pathname) || undefined}>
          <Icon name={item.icon} size={24} />
          {item.shortLabel ?? item.label}
        </Link>
      ))}
    </nav>
  );
}
