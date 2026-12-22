import type { ServerStatus } from '../lib/useServerHealth';

const STATUS_TEXT: Record<ServerStatus, string> = {
  checking: 'Server wird geprüft …',
  online: 'Server verbunden',
  offline: 'Server nicht erreichbar',
};

export function ServerState({ status }: { status: ServerStatus }) {
  return (
    <span className="status" role="status">
      <span className={`status__dot status__dot--${status}`} />
      {STATUS_TEXT[status]}
    </span>
  );
}
