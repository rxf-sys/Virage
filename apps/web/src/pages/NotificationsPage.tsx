import { CalendarSection } from '../components/notifications/CalendarSection';
import { PushSection } from '../components/notifications/PushSection';
import { PageHeader } from '../components/PageHeader';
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
    </div>
  );
}
