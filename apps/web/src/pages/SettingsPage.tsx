import { useAuth } from '../app/auth';
import { useShell } from '../app/shell';
import { BackupSection } from '../components/backup/BackupSection';
import { List, ListRow, ListText } from '../components/List';
import { PageHeader } from '../components/PageHeader';
import { ServerState } from '../components/ServerState';
import { ThemePicker } from '../components/ThemePicker';

/** What the foot of the sidebar holds on larger screens. */
export function SettingsPage() {
  const { loginEnabled } = useAuth();
  const { theme, chooseTheme, serverStatus } = useShell();

  return (
    <div className="page page--narrow">
      <PageHeader title="Einstellungen" />
      <section className="card section">
        <h2>Darstellung</h2>
        <ThemePicker value={theme} onChange={chooseTheme} />
      </section>
      <section className="card section">
        <h2>Erinnerungen</h2>
        <List>
          <ListRow title="Benachrichtigungen" to="/notifications">
            <ListText>Mitteilungen und Kalender-Abo</ListText>
          </ListRow>
        </List>
      </section>
      <BackupSection />
      <section className="card section">
        <h2>Server</h2>
        <ServerState status={serverStatus} />
        <List>
          {loginEnabled && (
            <ListRow title="Zugang" to="/access">
              <ListText>Passkeys und Abmelden</ListText>
            </ListRow>
          )}
          <ListRow title="Anbindungen" to="/integrations">
            <ListText>Home Assistant und Webhooks</ListText>
          </ListRow>
        </List>
      </section>
    </div>
  );
}
