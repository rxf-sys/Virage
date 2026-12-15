import type { IconName } from '../components/Icon';

export interface NavItem {
  to: string;
  label: string;
  icon: IconName;
}

export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Garage', icon: 'garage' },
  { to: '/projects', label: 'Projekte', icon: 'projects' },
  { to: '/live', label: 'Live-Daten', icon: 'live' },
  { to: '/service', label: 'Wartung & Dokumente', icon: 'service' },
];
