import { INTEGRATIONS_ITEM } from '../app/navigation';
import { AccessKeysSection } from '../components/integrations/AccessKeysSection';
import { WebhooksSection } from '../components/integrations/WebhooksSection';
import { PageHeader } from '../components/PageHeader';
import { useCompactLayout } from '../lib/useMediaQuery';

export function IntegrationsPage() {
  const compact = useCompactLayout();
  return (
    <div className="page page--narrow">
      <PageHeader
        back={compact ? { to: '/settings', label: 'Einstellungen' } : { to: '/notifications', label: 'Benachrichtigungen' }}
        title={INTEGRATIONS_ITEM.label}
        description="Werte und Ereignisse für andere Systeme in deinem Netz."
      />
      <AccessKeysSection />
      <WebhooksSection />
    </div>
  );
}
