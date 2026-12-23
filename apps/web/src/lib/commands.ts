import type { IconName } from '../components/Icon';
import { vehicleTitle } from './format';
import type { ProjectSummary, Vehicle } from './types';

export interface Command {
  id: string;
  label: string;
  /** What the entry belongs to; searched as well. */
  detail?: string;
  icon: IconName;
  href: string;
  download?: boolean;
  /** Other words for it. */
  keywords?: string;
  /** Only found by searching, to keep the list short. */
  hidden?: boolean;
}

export interface CommandGroup {
  title: string;
  commands: Command[];
}

const VEHICLE_PAGES: { label: string; path: string; icon: IconName; keywords: string }[] = [
  { label: 'Umbau', path: '?tab=build', icon: 'projects', keywords: 'Projekte Wunschliste Wertentwicklung Versionen Verlauf' },
  { label: 'Wartung', path: '?tab=service', icon: 'service', keywords: 'Erinnerungen Wartungsheft Tankbuch Tanken Verbrauch Kosten Service' },
  { label: 'Daten', path: '?tab=data', icon: 'live', keywords: 'Messfahrten Logs VCDS Leistung Fehlerspeicher Dokumente PDF' },
  { label: 'Versionen vergleichen', path: '/compare', icon: 'versions', keywords: 'Unterschiede' },
  { label: 'Fahrzeugakte', path: '/dossier', icon: 'document', keywords: 'Verkauf drucken' },
  { label: 'Bearbeiten', path: '/edit', icon: 'car', keywords: 'Stammdaten' },
];

export function vehicleCommands(vehicles: Vehicle[]): CommandGroup {
  return {
    title: 'Fahrzeuge',
    commands: vehicles.flatMap((v): Command[] => [
      {
        id: `vehicle-${v.id}`,
        label: vehicleTitle(v),
        detail: v.licensePlate ?? undefined,
        icon: 'car',
        href: `/vehicles/${v.id}`,
        keywords: [v.engineCode, v.vin, v.colorName].filter(Boolean).join(' '),
      },
      ...VEHICLE_PAGES.map((page) => ({
        id: `vehicle-${v.id}-${page.label}`,
        label: page.label,
        detail: vehicleTitle(v),
        icon: page.icon,
        href: `/vehicles/${v.id}${page.path}`,
        keywords: page.keywords,
        hidden: true,
      })),
    ]),
  };
}

export const projectCommands = (projects: ProjectSummary[]): CommandGroup => ({
  title: 'Projekte',
  commands: projects.map((p) => ({
    id: `project-${p.id}`,
    label: p.title,
    detail: p.vehicleLabel,
    icon: 'projects',
    href: `/projects/${p.id}`,
    hidden: p.status !== 'active',
  })),
});

/** For comparing without regard to case, accents and the two ways to write "ß". */
const simplify = (text: string) =>
  text
    .toLocaleLowerCase('de')
    .replaceAll('ß', 'ss')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '');

/** The commands that contain every word of the query, or the visible ones as long as there is none. */
export function searchCommands(groups: CommandGroup[], query: string): CommandGroup[] {
  const words = simplify(query).split(/\s+/).filter(Boolean);
  return groups
    .map(({ title, commands }) => ({
      title,
      commands: commands.filter((c) => {
        if (words.length === 0) return !c.hidden;
        const text = simplify([c.label, c.detail, c.keywords].filter(Boolean).join(' '));
        return words.every((word) => text.includes(word));
      }),
    }))
    .filter(({ commands }) => commands.length > 0);
}
