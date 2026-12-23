import { type ReactNode, useEffect, useState } from 'react';
import { Dialog, Modal, ModalOverlay } from 'react-aria-components';
import { useWakeLock } from '../../lib/useWakeLock';

interface HudProps {
  /** How many gauges there are; decides about the columns. */
  count: number;
  onClose: () => void;
  children: ReactNode;
}

/** Only the gauges, large on black. Mirrored, they can be read as a reflection in the windscreen. */
export function Hud({ count, onClose, children }: HudProps) {
  return (
    <ModalOverlay className="hud-overlay" isOpen onOpenChange={(open) => !open && onClose()}>
      <Modal className="hud-frame">
        <Dialog className="hud" aria-label="Vollbildanzeige" data-theme="dark">
          <HudContent count={count} onClose={onClose}>
            {children}
          </HudContent>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}

function HudContent({ count, onClose, children }: HudProps) {
  const [mirrored, setMirrored] = useState(false);
  useWakeLock();
  useFullscreen(onClose);
  return (
    <>
      <div className="hud__gauges" data-count={count} data-mirrored={mirrored || undefined}>
        {children}
      </div>
      <div className="hud__bar">
        <button type="button" className="btn" aria-pressed={mirrored} onClick={() => setMirrored(!mirrored)}>
          Spiegeln
        </button>
        <button type="button" className="btn" onClick={onClose}>
          Schließen
        </button>
      </div>
    </>
  );
}

/** Hides the bars of the browser where it can. Leaving that with a gesture or key closes the display. */
function useFullscreen(onLeave: () => void) {
  useEffect(() => {
    const root = document.documentElement;
    if (!root.requestFullscreen) return;
    let entered = false;
    const change = () => {
      if (document.fullscreenElement) entered = true;
      else if (entered) onLeave();
    };
    document.addEventListener('fullscreenchange', change);
    root.requestFullscreen().catch((error: unknown) => console.warn('The display stays within the browser window', error));
    return () => {
      document.removeEventListener('fullscreenchange', change);
      if (document.fullscreenElement) void document.exitFullscreen();
    };
  }, [onLeave]);
}
