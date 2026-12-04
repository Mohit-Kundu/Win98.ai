import { useEffect } from 'react';
import { createPortal } from 'react-dom';

export type MenuCommand = 'open' | 'cut' | 'copy' | 'paste' | 'rename' | 'move' | 'delete' | 'properties' | 'retry';

const ITEMS: Array<{ cmd: MenuCommand; label: string }> = [
  { cmd: 'open', label: 'Open' },
  { cmd: 'cut', label: 'Cut' },
  { cmd: 'copy', label: 'Copy' },
  { cmd: 'paste', label: 'Paste' },
  { cmd: 'rename', label: 'Rename' },
  { cmd: 'move', label: 'Move to...' },
  { cmd: 'delete', label: 'Delete' },
  { cmd: 'properties', label: 'Properties' },
];
const RETRY_ITEM = { cmd: 'retry' as const, label: 'Retry analysis' };

/** Commands that still make sense when several items are selected. */
const MULTI_CMDS: MenuCommand[] = ['cut', 'copy', 'move', 'delete'];
/** Commands shown when right-clicking empty space. */
const BACKGROUND_CMDS: MenuCommand[] = ['paste'];

export function ContextMenu({ x, y, canRetry = false, multi = false, background = false, canPaste = false, onCommand, onClose }: {
  x: number;
  y: number;
  /** More than one item is selected: only show commands that work on a set. */
  multi?: boolean;
  /** Right-clicked empty space: only Paste is offered. */
  background?: boolean;
  /** The clipboard holds something to paste. */
  canPaste?: boolean;
  /** Show "Retry analysis" (the selected file has an AI metadata error). */
  canRetry?: boolean;
  onCommand: (cmd: MenuCommand) => void;
  onClose: () => void;
}) {
  useEffect(() => {
    const close = () => onClose();
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [onClose]);
  // Portaled: windows use CSS transforms, which would otherwise offset position:fixed.
  return createPortal(
    <ul className="explorer-menu" role="menu" style={{ left: x, top: y }} onMouseDown={(e) => e.stopPropagation()}>
      {(background ? ITEMS.filter((i) => BACKGROUND_CMDS.includes(i.cmd)) : multi ? ITEMS.filter((i) => MULTI_CMDS.includes(i.cmd)) : canRetry ? [...ITEMS, RETRY_ITEM] : ITEMS).map((i) => (
        <li key={i.cmd} role="none">
          <button type="button" role="menuitem" disabled={i.cmd === 'paste' && !canPaste} onClick={() => onCommand(i.cmd)}>
            {i.label}
          </button>
        </li>
      ))}
    </ul>,
    document.body,
  );
}
