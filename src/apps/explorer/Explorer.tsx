import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react';
import { useContextProvider } from '../../ai/context';
import {
  actions,
  metadataService,
  organizeFiles,
  proposeOrganization,
  searchNatural,
  validateUpload,
  type AppError,
  type OrganizeMoveInput,
  type OrganizeProposal,
  type Result,
  type SearchHit,
  type SearchPlan,
} from '../../actions';
import { useFolder, type NodeRecord } from '../../actions/vfsHooks';
import type { AppProps } from '../../desktop/appRegistry';
import { ConfirmDialog, MessageBox, PromptDialog } from '../../ui/dialogs';
import { AddressBar } from './AddressBar';
import { ContextMenu, type MenuCommand } from './ContextMenu';
import { FileList, type SelectModifiers } from './FileList';
import { getFileClipboard, setFileClipboard, useFileClipboard } from './clipboard';
import { joinPath } from './fileTypes';
import { OrganizeProposalDialog } from './OrganizeProposalDialog';
import { FolderTree } from './FolderTree';
import { NewFolderIcon, OrganizeIcon, UploadIcon } from './ToolbarIcons';
import { PropertiesDialog } from './PropertiesDialog';
import { SearchBar, type SearchFilterValues } from './SearchBar';
import { SearchResults } from './SearchResults';
import './explorer.css';

type Modal =
  | { kind: 'message'; message: string }
  | { kind: 'newFolder' }
  | { kind: 'rename'; node: NodeRecord }
  | { kind: 'move'; nodes: NodeRecord[] }
  | { kind: 'delete'; nodes: NodeRecord[] }
  | { kind: 'overwrite'; name: string; bytes: ArrayBuffer; mime: string; path: string }
  | { kind: 'properties'; nodeId: string }
  | { kind: 'organizeNotice' }
  | { kind: 'organize'; proposal: OrganizeProposal };

const ORGANIZE_NOTICE =
  'File contents are sent to external LLMs. Do not use this feature with files having sensitive information.\n\nContinue?';

function initialFolderId(launchArgs: unknown): string | null {
  const id = (launchArgs as { folderId?: unknown } | undefined)?.folderId;
  return typeof id === 'string' ? id : null;
}

export function Explorer({ windowId, launchArgs }: AppProps) {
  const [rootId, setRootId] = useState<string | null>(null);
  const [folderId, setFolderId] = useState<string | null>(initialFolderId(launchArgs));
  const [folderPath, setFolderPath] = useState('C:\\');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const anchorId = useRef<string | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; background?: boolean } | null>(null);
  const [modal, setModal] = useState<Modal | null>(null);
  const [search, setSearch] = useState<{ hits: SearchHit[]; plan: SearchPlan } | null>(null);
  const [searching, setSearching] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const [organizing, setOrganizing] = useState(false);
  const searchSeq = useRef(0);

  const clipboard = useFileClipboard();
  const cutIds = useMemo(() => (clipboard?.mode === 'cut' ? clipboard.nodes.map((n) => n.id) : []), [clipboard]);
  const allItems = useFolder(folderId);
  // The Recycle Bin folder opens only from its own window.
  const items = useMemo(() => allItems.filter((n) => n.system !== 'recycleBin'), [allItems]);
  useContextProvider('explorer', windowId, () =>
    folderId === null ? undefined : { app: 'explorer', folderId, folderPath, selectedIds },
  );

  // Resolve the root folder once. Also the fallback when the shown folder disappears.
  useEffect(() => {
    void actions.listFolder({ path: 'C:\\' }).then((r) => {
      if (!r.ok) return;
      setRootId(r.value.folder.node.id);
      setFolderId((cur) => cur ?? r.value.folder.node.id);
    });
  }, []);

  // Keep the displayed path current (renames and moves change it) and recover from deletion.
  useEffect(() => {
    if (folderId === null || rootId === null) return;
    let cancelled = false;
    void actions.listFolder({ folderId }).then((r) => {
      if (cancelled) return;
      // A folder that was deleted now lives in the Recycle Bin, so leave it like a missing folder.
      if (r.ok && !/^C:\\Recycle Bin(\\|$)/i.test(r.value.folder.path)) setFolderPath(r.value.folder.path);
      else setFolderId(rootId);
    });
    return () => {
      cancelled = true;
    };
  }, [folderId, rootId, items]);

  const fail = useCallback((error: AppError) => setModal({ kind: 'message', message: error.message }), []);
  const check = useCallback(
    <T,>(r: Result<T>): r is { ok: true; value: T } => {
      if (!r.ok) fail(r.error);
      return r.ok;
    },
    [fail],
  );

  const selectedNodes = useMemo(() => items.filter((n) => selectedIds.includes(n.id)), [items, selectedIds]);
  // Single-item commands (open, rename, properties, retry) apply only when exactly one item is selected.
  const selected = selectedNodes.length === 1 ? (selectedNodes[0] ?? null) : null;

  /** Click selection: plain click selects one, Ctrl toggles, Shift selects the range from the anchor. */
  const select = (id: string | null, mods?: SelectModifiers) => {
    if (id === null) {
      setSelectedIds([]);
      anchorId.current = null;
    } else if (mods?.shift && anchorId.current !== null) {
      const a = items.findIndex((n) => n.id === anchorId.current);
      const b = items.findIndex((n) => n.id === id);
      if (a < 0 || b < 0) return setSelectedIds([id]);
      const [lo, hi] = a < b ? [a, b] : [b, a];
      const range = items.slice(lo, hi + 1).map((n) => n.id);
      setSelectedIds(mods.ctrl ? Array.from(new Set([...selectedIds, ...range])) : range);
    } else if (mods?.ctrl) {
      setSelectedIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
      anchorId.current = id;
    } else {
      setSelectedIds([id]);
      anchorId.current = id;
    }
  };

  const navigate = (id: string) => {
    setFolderId(id);
    select(null);
  };

  const goToPath = async (path: string) => {
    const r = await actions.listFolder({ path });
    if (!check(r)) return;
    if (/^C:\\Recycle Bin(\\|$)/i.test(r.value.folder.path)) return fail({ code: 'NOT_FOUND', message: `Cannot find "${path}".` } as AppError);
    clearSearch();
    navigate(r.value.folder.node.id);
  };

  const open = async (node: NodeRecord) => {
    if (node.kind === 'folder') return navigate(node.id);
    check(await actions.openFile({ fileId: node.id }));
  };

  const runSearch = async (query: string, filters: SearchFilterValues) => {
    const seq = ++searchSeq.current;
    setSearching(true);
    const r = await searchNatural({ query, filters });
    if (seq !== searchSeq.current) return; // a newer search or Clear superseded this one
    setSearching(false);
    if (check(r)) setSearch(r.value);
  };

  const clearSearch = () => {
    searchSeq.current++;
    setSearching(false);
    setSearch(null);
  };

  const openHit = async (hit: SearchHit) => {
    if (hit.kind === 'folder') {
      clearSearch();
      return navigate(hit.id);
    }
    check(await actions.openFile({ fileId: hit.id }));
  };

  const runCommand = (cmd: MenuCommand) => {
    setMenu(null);
    if (cmd === 'delete' && selectedNodes.length > 0) return setModal({ kind: 'delete', nodes: selectedNodes });
    if (cmd === 'move' && selectedNodes.length > 0) return setModal({ kind: 'move', nodes: selectedNodes });
    if (cmd === 'cut' || cmd === 'copy') return copyToClipboard(cmd);
    if (cmd === 'paste') return void paste();
    if (!selected) return;
    if (cmd === 'open') void open(selected);
    else if (cmd === 'rename') setModal({ kind: 'rename', node: selected });
    else if (cmd === 'retry') metadataService.retry(selected.id);
    else setModal({ kind: 'properties', nodeId: selected.id });
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
      e.preventDefault();
      setSelectedIds(items.map((n) => n.id));
    } else if ((e.ctrlKey || e.metaKey) && ['x', 'c', 'v'].includes(e.key.toLowerCase())) {
      e.preventDefault();
      const k = e.key.toLowerCase();
      if (k === 'v') void paste();
      else copyToClipboard(k === 'x' ? 'cut' : 'copy');
    } else if (e.key === 'Delete' && selectedNodes.length > 0) setModal({ kind: 'delete', nodes: selectedNodes });
    else if (!selected) return;
    else if (e.key === 'Enter') void open(selected);
    else if (e.key === 'F2') setModal({ kind: 'rename', node: selected });
  };

  const createFolder = async (name: string) => {
    setModal(null);
    if (folderId === null) return;
    check(await actions.createFolder({ parentId: folderId, name }));
  };

  const rename = async (node: NodeRecord, name: string) => {
    setModal(null);
    check(await actions.renameNode({ nodeId: node.id, name }));
  };

  /** Run one action per node, then report the first few failures in a single message. */
  const forEachNode = async (nodes: NodeRecord[], run: (node: NodeRecord) => Promise<Result<unknown>>) => {
    const failures: string[] = [];
    for (const node of nodes) {
      const r = await run(node);
      if (!r.ok) failures.push(nodes.length > 1 ? `${node.name}: ${r.error.message}` : r.error.message);
    }
    if (failures.length === 0) return;
    const lines = failures.slice(0, 5);
    if (failures.length > 5) lines.push(`...and ${failures.length - 5} more.`);
    setModal({ kind: 'message', message: lines.join('\n') });
  };

  const move = async (nodes: NodeRecord[], destinationPath: string) => {
    setModal(null);
    await forEachNode(nodes, (n) => actions.moveNode({ nodeId: n.id, destinationPath }));
  };

  const copyToClipboard = (mode: 'cut' | 'copy') => {
    if (selectedNodes.length > 0) setFileClipboard({ mode, nodes: selectedNodes });
  };

  /** Paste into the current folder. Cut moves the items, Copy duplicates them. */
  const paste = async () => {
    const clip = getFileClipboard();
    if (!clip || folderId === null) return;
    await forEachNode(clip.nodes, (n) =>
      clip.mode === 'cut'
        ? actions.moveNode({ nodeId: n.id, destinationId: folderId })
        : actions.copyNode({ nodeId: n.id, destinationId: folderId }),
    );
    if (clip.mode === 'cut') setFileClipboard(null);
  };

  const remove = async (nodes: NodeRecord[]) => {
    setModal(null);
    await forEachNode(nodes, (n) => actions.deleteNode({ nodeId: n.id }));
    const gone = new Set(nodes.map((n) => n.id));
    setSelectedIds((cur) => cur.filter((id) => !gone.has(id)));
  };

  const save = async (path: string, bytes: ArrayBuffer, mime: string, overwrite: boolean) => {
    const r = await actions.saveFile({ path, bytes, mime, overwrite });
    if (!r.ok && r.error.code === 'CONFLICT_OVERWRITE') {
      setModal({ kind: 'overwrite', name: path, bytes, mime, path });
      return;
    }
    setModal(null);
    check(r);
  };

  /** Organize the selected files, the files in the selected folder, or the files in the current folder. */
  const startOrganize = async () => {
    if (folderId === null || organizing) return;
    setModal(null);
    setOrganizing(true);
    const selectedFiles = selectedNodes.filter((n) => n.kind === 'file');
    const r = await proposeOrganization(
      selectedFiles.length > 0
        ? { fileIds: selectedFiles.map((n) => n.id) }
        : { folderId: selected?.kind === 'folder' ? selected.id : folderId },
    );
    setOrganizing(false);
    if (check(r)) setModal({ kind: 'organize', proposal: r.value });
  };

  const applyOrganize = async (moves: OrganizeMoveInput[]) => {
    setModal(null);
    const r = await organizeFiles({ moves });
    if (!check(r)) return;
    const { moved, failed } = r.value;
    const lines = [`Moved ${moved.length} of ${moves.length} file(s).`, ...failed.slice(0, 5).map((f) => `Not moved: ${f.message}`)];
    if (failed.length > 5) lines.push(`...and ${failed.length - 5} more.`);
    setModal({ kind: 'message', message: lines.join('\n') });
  };

  const onUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    const [first] = files;
    if (!first) return;
    if (files.length === 1) {
      const file = first;
      const v = validateUpload(file.name, file.size);
      if (!v.ok) return fail(v.error);
      await save(joinPath(folderPath, file.name), await file.arrayBuffer(), file.type || 'application/octet-stream', false);
      return;
    }
    const problems: string[] = [];
    const conflicts: { path: string; bytes: ArrayBuffer; mime: string; name: string }[] = [];
    for (const file of files) {
      const v = validateUpload(file.name, file.size);
      if (!v.ok) {
        problems.push(`${file.name}: ${v.error.message}`);
        continue;
      }
      const path = joinPath(folderPath, file.name);
      const bytes = await file.arrayBuffer();
      const mime = file.type || 'application/octet-stream';
      const r = await actions.saveFile({ path, bytes, mime, overwrite: false });
      if (r.ok) continue;
      if (r.error.code === 'CONFLICT_OVERWRITE') conflicts.push({ path, bytes, mime, name: path });
      else problems.push(`${file.name}: ${r.error.message}`);
    }
    if (problems.length > 0) {
      const lines = problems.slice(0, 5);
      if (problems.length > 5) lines.push(`...and ${problems.length - 5} more.`);
      if (conflicts.length > 0) lines.push(`${conflicts.length} file(s) already exist and were skipped.`);
      setModal({ kind: 'message', message: lines.join('\n') });
    } else if (conflicts[0]) {
      // The overwrite dialog handles one file at a time; ask about the first, skip the rest.
      setModal({ kind: 'overwrite', ...conflicts[0] });
    }
  };

  return (
    <div className="explorer">
      <div className="explorer-toolbar">
        <button type="button" className="explorer-tool-btn" onClick={() => setModal({ kind: 'newFolder' })}>
          <NewFolderIcon />
          <span>New Folder</span>
        </button>
        <button type="button" className="explorer-tool-btn" onClick={() => fileInput.current?.click()}>
          <UploadIcon />
          <span>Upload</span>
        </button>
        <button type="button" className="explorer-tool-btn" disabled={organizing} onClick={() => setModal({ kind: 'organizeNotice' })}>
          <OrganizeIcon />
          <span>{organizing ? 'Organizing...' : 'Organize with AI'}</span>
        </button>
        <input
          ref={fileInput}
          type="file"
          hidden
          multiple
          aria-label="Upload files"
          accept=".pdf,.txt,.md,.docx,.png,.jpg,.jpeg"
          onChange={(e) => void onUpload(e)}
        />
        <AddressBar path={folderPath} onNavigate={(p) => void goToPath(p)} />
        <SearchBar busy={searching} active={search !== null} onSearch={(q, f) => void runSearch(q, f)} onClear={clearSearch} />
      </div>
      <div className="explorer-body">
        {rootId && (
          <div className="explorer-tree-pane sunken-panel">
            <FolderTree rootId={rootId} selectedId={folderId} onSelect={navigate} />
          </div>
        )}
        {search ? (
          <SearchResults hits={search.hits} onOpen={(h) => void openHit(h)} />
        ) : (
          <FileList
            items={items}
            selectedIds={selectedIds}
            cutIds={cutIds}
            onSelect={select}
            onSelectMany={setSelectedIds}
            onOpen={(n) => void open(n)}
            onContextMenu={(_n, x, y) => setMenu({ x, y })}
            onBackgroundContextMenu={(x, y) => {
              select(null);
              setMenu({ x, y, background: true });
            }}
            onKeyDown={onKeyDown}
          />
        )}
      </div>
      <div className="status-bar">
        <p className="status-bar-field">
          {search
            ? `${search.hits.length} result(s)`
            : `${items.length} object(s)`}
        </p>
      </div>

      {menu && <ContextMenu x={menu.x} y={menu.y} background={menu.background} canPaste={clipboard !== null} canRetry={selected?.meta.aiStatus === 'error'} multi={selectedNodes.length > 1} onCommand={runCommand} onClose={() => setMenu(null)} />}

      {modal?.kind === 'message' && <MessageBox title="Explorer" message={modal.message} onClose={() => setModal(null)} />}
      {modal?.kind === 'newFolder' && (
        <PromptDialog title="New Folder" label="Folder name:" initialValue="New Folder" onSubmit={(n) => void createFolder(n)} onCancel={() => setModal(null)} />
      )}
      {modal?.kind === 'rename' && (
        <PromptDialog title="Rename" label="New name:" initialValue={modal.node.name} onSubmit={(n) => void rename(modal.node, n)} onCancel={() => setModal(null)} />
      )}
      {modal?.kind === 'move' && (
        <PromptDialog title="Move to" label="Destination folder path:" initialValue="C:\" onSubmit={(p) => void move(modal.nodes, p)} onCancel={() => setModal(null)} />
      )}
      {modal?.kind === 'delete' && (
        <ConfirmDialog
          title="Confirm Delete"
          message={
            modal.nodes.length === 1 && modal.nodes[0]
              ? `Are you sure you want to move "${modal.nodes[0].name}"${modal.nodes[0].kind === 'folder' ? ' and everything in it' : ''} to the Recycle Bin?`
              : `Are you sure you want to move these ${modal.nodes.length} items${modal.nodes.some((n) => n.kind === 'folder') ? ' (and everything in any folders)' : ''} to the Recycle Bin?`
          }
          onConfirm={() => void remove(modal.nodes)}
          onCancel={() => setModal(null)}
        />
      )}
      {modal?.kind === 'overwrite' && (
        <ConfirmDialog
          title="Confirm Overwrite"
          message={`"${modal.name}" already exists. Do you want to replace it?`}
          onConfirm={() => void save(modal.path, modal.bytes, modal.mime, true)}
          onCancel={() => setModal(null)}
        />
      )}
      {modal?.kind === 'organizeNotice' && (
        <ConfirmDialog
          title="Privacy Notice"
          message={ORGANIZE_NOTICE}
          confirmLabel="Confirm"
          cancelLabel="Cancel"
          onConfirm={() => void startOrganize()}
          onCancel={() => setModal(null)}
        />
      )}
      {modal?.kind === 'organize' && (
        <OrganizeProposalDialog
          moves={modal.proposal.moves}
          skipped={modal.proposal.rejected + modal.proposal.unchanged}
          onConfirm={(m) => void applyOrganize(m)}
          onCancel={() => setModal(null)}
        />
      )}
      {modal?.kind === 'properties' && <PropertiesDialog nodeId={modal.nodeId} onClose={() => setModal(null)} />}
    </div>
  );
}
