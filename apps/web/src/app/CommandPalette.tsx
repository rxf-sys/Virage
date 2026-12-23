import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Autocomplete, Dialog, Header, Input, Menu, MenuItem, MenuSection, Modal, ModalOverlay, RouterProvider, SearchField } from 'react-aria-components';
import { useNavigate } from 'react-router';
import { Icon } from '../components/Icon';
import { BACKUP_URL } from '../lib/api';
import { type CommandGroup, projectCommands, searchCommands, vehicleCommands } from '../lib/commands';
import { queries } from '../lib/queries';
import { useAuth } from './auth';
import { ACCESS_ITEM, INTEGRATIONS_ITEM, NAV_ITEMS, NOTIFICATIONS_ITEM, PARTS_ITEM, SETTINGS_ITEM } from './navigation';

const ACTIONS: CommandGroup = {
  title: 'Aktionen',
  commands: [
    { id: 'add-vehicle', label: 'Fahrzeug hinzufügen', icon: 'add', href: '/vehicles/new', keywords: 'neu anlegen' },
    { id: 'add-project', label: 'Neues Projekt', icon: 'add', href: '/projects/new', keywords: 'anlegen Umbau' },
    { id: 'backup', label: 'Backup herunterladen', icon: 'download', href: BACKUP_URL, download: true, keywords: 'Sicherung Export' },
  ],
};

/** Search over everything the app can open, for the keyboard first. */
export function CommandPalette({ onClose }: { onClose: () => void }) {
  const [query, setQuery] = useState('');
  const navigate = useNavigate();
  const { loginEnabled } = useAuth();
  const vehicles = useQuery(queries.vehicles());
  const projects = useQuery(queries.projects());
  const pages = [...NAV_ITEMS, PARTS_ITEM, NOTIFICATIONS_ITEM, INTEGRATIONS_ITEM, SETTINGS_ITEM, ...(loginEnabled ? [ACCESS_ITEM] : [])];

  const groups = searchCommands(
    [
      vehicleCommands(vehicles.data ?? []),
      projectCommands(projects.data ?? []),
      { title: 'Seiten', commands: pages.map(({ to, label, icon }) => ({ id: `page-${to}`, label, icon, href: to })) },
      ACTIONS,
    ],
    query,
  );

  return (
    <RouterProvider navigate={(path) => void navigate(path)}>
      <ModalOverlay className="overlay" isOpen isDismissable onOpenChange={(open) => !open && onClose()}>
        <Modal className="palette">
          <Dialog className="palette__dialog" aria-label="Suchen">
            <Autocomplete inputValue={query} onInputChange={setQuery}>
              <SearchField className="palette__field" aria-label="Suchen" autoFocus>
                <Icon name="search" size={18} />
                <Input className="palette__input" placeholder="Fahrzeug, Projekt oder Seite" />
              </SearchField>
              <Menu
                className="menu palette__list"
                aria-label="Treffer"
                onAction={onClose}
                renderEmptyState={() => <p className="palette__empty">Nichts gefunden. Suche nach Modell, Kennzeichen, Projekt oder Bereich.</p>}
              >
                {groups.map(({ title, commands }) => (
                  <MenuSection key={title} id={title}>
                    <Header className="palette__title">{title}</Header>
                    {commands.map((c) => (
                      <MenuItem key={c.id} id={c.id} className="menu__item palette__item" textValue={c.label} href={c.href} download={c.download}>
                        <Icon name={c.icon} />
                        <span className="palette__label">{c.label}</span>
                        {c.detail && <span className="palette__detail">{c.detail}</span>}
                      </MenuItem>
                    ))}
                  </MenuSection>
                ))}
              </Menu>
            </Autocomplete>
          </Dialog>
        </Modal>
      </ModalOverlay>
    </RouterProvider>
  );
}
