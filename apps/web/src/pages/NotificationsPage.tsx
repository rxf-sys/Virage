import { CalendarSection } from '../components/notifications/CalendarSection';
import { PushSection } from '../components/notifications/PushSection';
import { List, ListRow, ListText } from '../components/List';
import { PageHeader } from '../components/PageHeader';
import { Section } from '../components/Section';
import { useCompactLayout } from '../lib/useMediaQuery';

export function NotificationsPage() {
  const compact = useCompactLayout();
  return (
    <div className="page page--narrow">
      <PageHeader
        back={compact ? { to: '/settings', label: 'Einstellungen' } : { to: '/service', label: 'Wartung & Kosten' }}
        title="Benachrichtigungen"
        description="HU, Service und ablaufende Dokumente, auch wenn Virage nicht offen ist."
      />
      <PushSection />
      <CalendarSection />
      <Section title="Andere Systeme">
        <List>
          <ListRow title="Anbindungen" to="/integrations">
            <ListText>Home Assistant und Webhooks</ListText>
          </ListRow>
        </List>
      </Section>
    </div>
  );
}
