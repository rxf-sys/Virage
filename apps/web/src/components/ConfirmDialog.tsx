import { Button, Dialog, Heading, Modal, ModalOverlay } from 'react-aria-components';

interface ConfirmDialogProps {
  title: string;
  text: string;
  confirmLabel: string;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  onConfirm: () => void;
}

/** Asks before something is lost: an action sheet on phones, a small dialog on larger screens. */
export function ConfirmDialog({ title, text, confirmLabel, isOpen, onOpenChange, onConfirm }: ConfirmDialogProps) {
  return (
    <ModalOverlay className="overlay" isOpen={isOpen} onOpenChange={onOpenChange} isDismissable>
      <Modal className="prompt-frame">
        <Dialog className="prompt" role="alertdialog">
          <Heading slot="title" className="prompt__title">
            {title}
          </Heading>
          <p className="prompt__text">{text}</p>
          <div className="prompt__actions">
            <Button slot="close" className="btn">
              Abbrechen
            </Button>
            <Button
              className="btn btn--danger"
              onPress={() => {
                onOpenChange(false);
                onConfirm();
              }}
            >
              {confirmLabel}
            </Button>
          </div>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
