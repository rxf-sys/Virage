import type { IconName } from '../components/Icon';

export interface NavItem {
  to: string;
  label: string;
  /** For the tab bar, where every item only gets a fifth of the width of a phone. */
  shortLabel?: string;
  icon: IconName;
  /** Paths of pages that belong to this item but do not start with `to`. */
  owns?: string[];
}

export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Garage', icon: 'garage', owns: ['/vehicles', '/logs'] },
  { to: '/projects', label: 'Projekte', icon: 'projects', owns: ['/parts'] },
  { to: '/service', label: 'Wartung & Kosten', shortLabel: 'Wartung', icon: 'service' },
  { to: '/live', label: 'Live-Daten', shortLabel: 'Live', icon: 'live' },
];

/** Belongs to the projects. */
export const PARTS_ITEM: NavItem = { to: '/parts', label: 'Einkauf & Lager', icon: 'stock' };

/** Only shown when the server has the login turned on. */
export const ACCESS_ITEM: NavItem = { to: '/access', label: 'Zugang', icon: 'key' };

/** Holds what the foot of the sidebar shows on larger screens. */
export const SETTINGS_ITEM: NavItem = { to: '/settings', label: 'Einstellungen', icon: 'settings', owns: ['/notifications', '/integrations', '/access'] };

export const NOTIFICATIONS_ITEM: NavItem = { to: '/notifications', label: 'Benachrichtigungen', icon: 'reminder' };

export const INTEGRATIONS_ITEM: NavItem = { to: '/integrations', label: 'Anbindungen', icon: 'link' };

const isWithin = (pathname: string, base: string) => pathname === base || pathname.startsWith(`${base}/`);

/** Whether the page belongs to the item, however deep it is below it. */
export const ownsPath = ({ to, owns = [] }: NavItem, pathname: string) => [to, ...owns].some((base) => isWithin(pathname, base));
