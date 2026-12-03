import { useEffect, useState, type FormEvent } from 'react';
import { ROOT_ID, type NodeRecord } from '../vfs/db';
import { useFolder } from '../vfs/hooks';
import { vfs } from '../vfs/service';
import { ModalDialog, PromptDialog } from './dialogs';

const ROOT_LABEL = 'C:\\';

/** Same flat style as the Explorer toolbar icons (folder with a green arrow or plus). */
const ICON = { width: 16, height: 16, viewBox: '0 0 24 24', 'aria-hidden': true } as const;
const FOLDER_PATH = 'M2 5h8l2 2h10v13H2z';
const UpFolderIcon = () => (
  <svg {...ICON}>
    <path d={FOLDER_PATH} fill="#ffd84a" stroke="#000" strokeLinejoin="round" />
    <path d="M12 8l-5 5h3v5h4v-5h3z" fill="#008000" stroke="#000" strokeLinejoin="round" />
  </svg>
);
const NewFolderIcon = () => (
  <svg {...ICON}>
    <path d={FOLDER_PATH} fill="#ffd84a" stroke="#000" strokeLinejoin="round" />
    <path d="M18 1v6M15 4h6" stroke="#008000" strokeWidth="2" />
  </svg>
);
/** Win98-style "Open" dialog that browses the virtual file system and returns the chosen file's path. */
export function FilePickerDialog({
  title = 'Open',
  mode = 'open',
  initialName = '',
  startPath,
  extensions,
  filterLabel = 'all files',
  onPick,
  onCancel,
}: {
  title?: string;
  /** `save` relabels the button to Save and prefills `initialName`. */
  mode?: 'open' | 'save';
  initialName?: string;
  /** Folder to show first. Falls back to the drive root when it does not exist. */
  startPath: string;
  /** Lowercase extensions (no dot) to list. Folders are always listed. */
  extensions?: readonly string[];
  filterLabel?: string;
  onPick: (path: string) => void;
  onCancel: () => void;
}) {
  const [folder, setFolder] = useState<NodeRecord | null>(null);
  const [folderPath, setFolderPath] = useState(ROOT_LABEL);
  /** Folders from the drive root down to the current one, for the Location dropdown. */
  const [trail, setTrail] = useState<NodeRecord[]>([]);
  const [selected, setSelected] = useState<NodeRecord | null>(null);
  const [name, setName] = useState(initialName);
  const [naming, setNaming] = useState(false);
  const [error, setError] = useState('');
  const children = useFolder(folder?.id ?? null);

  const enter = async (node: NodeRecord, resetName = true) => {
    const chain: NodeRecord[] = [node];
    for (let cur: NodeRecord | undefined = node; cur?.parentId; ) {
      cur = await vfs.get(cur.parentId);
      if (cur) chain.unshift(cur);
    }
    setFolder(node);
    setFolderPath(await vfs.pathOf(node.id));
    setTrail(chain);
    setError('');
    setSelected(null);
    if (resetName && mode !== 'save') setName('');
  };

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const r = await vfs.resolve(startPath);
      const start = r.ok && r.value.kind === 'folder' ? r.value : await vfs.get(ROOT_ID);
      if (start && !cancelled) await enter(start, false);
    })();
    return () => {
      cancelled = true;
    };
  }, [startPath]);

  const items = children
    .filter((n) => n.system !== 'recycleBin')
    .filter((n) => n.kind === 'folder' || !extensions || extensions.includes((n.ext ?? '').toLowerCase()))
    .sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === 'folder' ? -1 : 1));

  const goUp = async () => {
    if (!folder?.parentId) return;
    const parent = await vfs.get(folder.parentId);
    if (parent) await enter(parent);
  };

  const createFolder = async (raw: string) => {
    setNaming(false);
    const folderName = raw.trim();
    if (!folder || folderName === '') return;
    const r = await vfs.create({ parentId: folder.id, name: folderName, kind: 'folder' });
    if (!r.ok) return setError(r.error.message);
    await enter(r.value);
  };

  const pickNode = async (n: NodeRecord) => onPick(await vfs.pathOf(n.id));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const typed = name.trim();
    if (selected?.kind === 'file' && selected.name === typed) return pickNode(selected);
    if (typed === '') return;
    // A typed name or path is resolved relative to the folder being shown.
    const sep = folderPath.endsWith('\\') ? '' : '\\';
    onPick(/[\\/]/.test(typed) ? typed : folderPath + sep + typed);
  };

  return (
    <ModalDialog title={title} onClose={onCancel}>
      <form onSubmit={(e) => void submit(e)} className="ui-picker">
        <div className="ui-picker-look">
          <label htmlFor="ui-picker-path">Location:</label>
          <select
            id="ui-picker-path"
            value={folder?.id ?? ''}
            onChange={(e) => {
              const target = trail.find((n) => n.id === e.target.value);
              if (target) void enter(target);
            }}
          >
            {trail.map((n, i) => (
              <option key={n.id} value={n.id}>
                {'\u00A0\u00A0'.repeat(i)}
                {n.parentId === null ? ROOT_LABEL : n.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="ui-picker-icon"
            aria-label="Up one level"
            title="Up One Level"
            disabled={!folder?.parentId}
            onClick={() => void goUp()}
          >
            <UpFolderIcon />
          </button>
          <button
            type="button"
            className="ui-picker-icon"
            aria-label="New folder"
            title="Create New Folder"
            disabled={!folder || folder.system === 'programFiles'}
            onClick={() => setNaming(true)}
          >
            <NewFolderIcon />
          </button>
        </div>
        <div className="sunken-panel ui-picker-list" role="listbox" aria-label="Files">
          {items.length === 0 && <div className="ui-picker-empty">This folder is empty.</div>}
          {items.map((n) => (
            <div
              key={n.id}
              role="option"
              aria-selected={selected?.id === n.id}
              className={`ui-picker-row${selected?.id === n.id ? ' selected' : ''}`}
              onClick={() => {
                setSelected(n);
                if (n.kind === 'file') setName(n.name);
              }}
              onDoubleClick={() => void (n.kind === 'folder' ? enter(n) : mode === 'save' ? setName(n.name) : pickNode(n))}
            >
              <span aria-hidden="true">{n.kind === 'folder' ? '📁' : '📄'}</span> {n.name}
            </div>
          ))}
        </div>
        <div className="ui-picker-field">
          <label htmlFor="ui-picker-name">File name:</label>
          <input id="ui-picker-name" type="text" autoFocus value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        {error && <p role="alert">{error}</p>}
        <p className="ui-picker-types">Supported file types: {filterLabel}</p>
        <div className="ui-modal-buttons">
          <button
            type="submit"
            onClick={(e) => {
              // Open on a selected folder navigates into it instead of submitting.
              if (selected?.kind === 'folder' && name.trim() === '') {
                e.preventDefault();
                void enter(selected);
              }
            }}
          >
            {mode === 'save' ? 'Save' : 'Open'}
          </button>
          <button type="button" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </form>
      {/* Outside the form so its submit event does not reach the picker's own form. */}
      {naming && (
        <PromptDialog
          title="New Folder"
          label="Folder name:"
          initialValue="New Folder"
          onSubmit={(v) => void createFolder(v)}
          onCancel={() => setNaming(false)}
        />
      )}
    </ModalDialog>
  );
}
