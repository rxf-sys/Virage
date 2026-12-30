import { type ChangeEvent, useContext, useRef, useState } from 'react';
import { Button, Menu, MenuItem, MenuTrigger, Modal, ModalOverlay, OverlayTriggerStateContext, Popover, RouterProvider } from 'react-aria-components';
import { useNavigate } from 'react-router';
import { useCompactLayout } from '../lib/useMediaQuery';
import { ConfirmDialog } from './ConfirmDialog';
import { Icon } from './Icon';

/** One entry of an `ActionMenu`: a link, a file to choose or something to do. */
export interface ActionItem {
  label: string;
  /** A page of the app, or a file with `download`. */
  href?: string;
  download?: boolean;
  upload?: { accept: string; onFiles: (files: File[]) => void };
  onAction?: () => void;
  /** For actions that delete something: shown in red, and `onAction` runs after the user agreed. */
  confirm?: { title: string; text: string; confirmLabel?: string };
}

interface ActionMenuProps {
  /** What the actions belong to, for screen readers. */
  label: string;
  items: ActionItem[];
  disabled?: boolean;
  /** For a button on top of a photo. */
  overlay?: boolean;
}

/** The "…" button with everything that is not needed all the time: a menu on larger screens, an action sheet on phones. */
export function ActionMenu({ label, items, disabled = false, overlay = false }: ActionMenuProps) {
  const compact = useCompactLayout();
  const navigate = useNavigate();
  const inputs = useRef(new Map<string, HTMLInputElement>());
  // The question stays in place while its dialog fades out.
  const [question, setQuestion] = useState<ActionItem>();
  const [asking, setAsking] = useState(false);

  function choose(item: ActionItem) {
    if (item.upload) inputs.current.get(item.label)?.click();
    else if (item.confirm) {
      setQuestion(item);
      setAsking(true);
    } else item.onAction?.();
  }

  function handleFiles(event: ChangeEvent<HTMLInputElement>, item: ActionItem) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (files.length > 0) item.upload?.onFiles(files);
  }

  const menu = (
    <Menu className="menu" aria-label={label}>
      {items.map((item) => (
        <MenuItem
          key={item.label}
          id={item.label}
          className={`menu__item${item.confirm ? ' menu__item--danger' : ''}`}
          href={item.href}
          download={item.download}
          onAction={() => choose(item)}
        >
          {item.label}
        </MenuItem>
      ))}
    </Menu>
  );

  return (
    <RouterProvider navigate={(path) => void navigate(path)}>
      <MenuTrigger>
        <Button className={`btn btn--icon${overlay ? ' btn--float' : ''}`} aria-label={label} isDisabled={disabled}>
          <Icon name="more" size={20} />
        </Button>
        {compact ? (
          <ModalOverlay className="overlay" isDismissable>
            <Modal className="action-sheet">
              {menu}
              <CancelButton />
            </Modal>
          </ModalOverlay>
        ) : (
          <Popover className="menu-popover" placement="bottom end" offset={4}>
            {menu}
          </Popover>
        )}
      </MenuTrigger>
      {items.map(
        (item) =>
          item.upload && (
            <input
              key={item.label}
              ref={(input) => {
                if (input) inputs.current.set(item.label, input);
                else inputs.current.delete(item.label);
              }}
              type="file"
              hidden
              aria-label={item.label}
              accept={item.upload.accept}
              onChange={(event) => handleFiles(event, item)}
            />
          ),
      )}
      {question?.confirm && (
        <ConfirmDialog
          title={question.confirm.title}
          text={question.confirm.text}
          confirmLabel={question.confirm.confirmLabel ?? 'Löschen'}
          isOpen={asking}
          onOpenChange={setAsking}
          onConfirm={() => question.onAction?.()}
        />
      )}
    </RouterProvider>
  );
}

function CancelButton() {
  const sheet = useContext(OverlayTriggerStateContext);
  return (
    <Button className="btn action-sheet__cancel" onPress={() => sheet?.close()}>
      Abbrechen
    </Button>
  );
}
