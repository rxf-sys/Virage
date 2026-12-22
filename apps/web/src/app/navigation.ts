import type { IconName } from '../components/Icon';

export interface NavItem {
  to: string;
  label: string;
  icon: IconName;
}

export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Garage', icon: 'garage' },
  { to: '/projects', label: 'Projekte', icon: 'projects' },
  { to: '/service', label: 'Wartung & Kosten', icon: 'service' },
  { to: '/live', label: 'Live-Daten', icon: 'live' },
];

/** Only shown when the server has the login turned on. */
export const ACCESS_ITEM: NavItem = { to: '/access', label: 'Zugang', icon: 'key' };
