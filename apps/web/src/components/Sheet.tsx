import { type FormEvent, type ReactNode, useContext } from 'react';
import { Button, Dialog, DialogTrigger, Heading, Modal, ModalOverlay, OverlayTriggerStateContext } from 'react-aria-components';
import { useAction } from '../lib/useAction';
import { ActionLabel } from './ActionLabel';
import { ErrorNotice } from './ErrorNotice';
import { Icon } from './Icon';

interface SheetProps {
  title: string;
  /** Only for sheets without a `SheetButton`, such as those opened from a menu. */
  isOpen?: boolean;
  onOpenChange?: (isOpen: boolean) => void;
  children: ReactNode;
}

/**
 * A form or detail on top of the page: from the bottom edge on phones, from the right on larger screens.
 * A tap next to it does not close it, because that would lose what was typed.
 */
export function Sheet({ title, isOpen, onOpenChange, children }: SheetProps) {
  return (
    <ModalOverlay className="overlay overlay--sheet" isOpen={isOpen} onOpenChange={onOpenChange}>
      <Modal className="sheet-frame">
        <Dialog className="sheet">
          <header className="sheet__header">
            <Heading slot="title" className="sheet__title">
              {title}
            </Heading>
            <Button slot="close" className="btn btn--icon" aria-label="Schließen">
              <Icon name="close" />
            </Button>
          </header>
          {children}
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}

interface SheetButtonProps {
  /** Name of the button and title of the sheet. */
  label: string;
  /** What it adds something to, where several of these buttons are on a page. */
  about?: string;
  primary?: boolean;
  children: ReactNode;
}

/** A button that adds something, with the sheet it opens. */
export function SheetButton({ label, about, primary = false, children }: SheetButtonProps) {
  return (
    <DialogTrigger>
      <Button className={`btn ${primary ? 'btn--primary' : 'btn--small'}`} aria-label={about && `${label}: ${about}`}>
        <ActionLabel>{label}</ActionLabel>
      </Button>
      <Sheet title={label}>{children}</Sheet>
    </DialogTrigger>
  );
}

interface SheetFormProps {
  submitLabel: string;
  /** A sentence below the fields about what saving does. */
  note?: string;
  /** Checks the fields and returns the request to send, or nothing if a field needs a correction. */
  onSubmit: () => (() => Promise<unknown>) | undefined;
  children: ReactNode;
}

/** The form inside a `Sheet`. It closes the sheet once the request went through and shows the error if not. */
export function SheetForm({ submitLabel, note, onSubmit, children }: SheetFormProps) {
  const sheet = useContext(OverlayTriggerStateContext);
  const { busy, error, run } = useAction();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const request = onSubmit();
    if (request) {
      if (await run(request)) sheet?.close();
    } else {
      // The fields are marked in the next render.
      requestAnimationFrame(() => form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
    }
  }

  return (
    <form className="sheet__form" onSubmit={submit} noValidate>
      <div className="sheet__body">
        {error && <ErrorNotice error={error} />}
        <div className="sheet__fields">{children}</div>
        {note && <p className="muted">{note}</p>}
      </div>
      <footer className="sheet__footer">
        <Button slot="close" className="btn">
          Abbrechen
        </Button>
        <button type="submit" className="btn btn--primary" disabled={busy}>
          {submitLabel}
        </button>
      </footer>
    </form>
  );
}
