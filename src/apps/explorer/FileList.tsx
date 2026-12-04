import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import type { NodeRecord } from '../../actions/vfsHooks';
import { Icon } from '../../desktop/icons';
import { formatSize, formatTime, iconFor, typeLabel } from './fileTypes';

export type SelectModifiers = { ctrl: boolean; shift: boolean };

type Band = { x1: number; y1: number; x2: number; y2: number };

export function FileList({ items, selectedIds, cutIds = [], onSelect, onSelectMany, onOpen, onContextMenu, onBackgroundContextMenu, onKeyDown }: {
  items: NodeRecord[];
  selectedIds: string[];
  /** Items waiting to be moved by Paste; drawn dimmed. */
  cutIds?: string[];
  /** Right-click on empty space. */
  onBackgroundContextMenu?: (x: number, y: number) => void;
  onSelect: (id: string | null, mods?: SelectModifiers) => void;
  /** Replace the whole selection (used by drag-selection). */
  onSelectMany: (ids: string[]) => void;
  onOpen: (node: NodeRecord) => void;
  onContextMenu: (node: NodeRecord, x: number, y: number) => void;
  onKeyDown: (e: KeyboardEvent) => void;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const [band, setBand] = useState<Band | null>(null);
  // Always call the latest handler from the window listeners.
  const selectMany = useRef(onSelectMany);
  selectMany.current = onSelectMany;
  const cleanup = useRef<(() => void) | null>(null);
  useEffect(() => () => cleanup.current?.(), []);

  /** Drag-select: press on empty space and drag to select every row the rectangle touches. */
  const startBand = (e: MouseEvent) => {
    const list = listRef.current;
    if (!list || e.button !== 0) return;
    const box = list.getBoundingClientRect();
    // A press on the scrollbar must keep scrolling instead of starting a drag-select.
    if (e.clientX - box.left >= list.clientWidth + list.clientLeft || e.clientY - box.top >= list.clientHeight + list.clientTop) return;
    const additive = e.ctrlKey || e.metaKey;
    const base = additive ? selectedIds : [];
    if (!additive) onSelect(null);
    const origin = list.getBoundingClientRect();
    // Band coordinates are relative to the scrollable content, so the rectangle follows scrolling.
    const toContent = (cx: number, cy: number) => ({
      x: Math.min(Math.max(cx - origin.left + list.scrollLeft, 0), list.scrollWidth),
      y: Math.min(Math.max(cy - origin.top + list.scrollTop, 0), list.scrollHeight),
    });
    const start = toContent(e.clientX, e.clientY);
    let moved = false;
    const onMove = (m: globalThis.MouseEvent) => {
      const p = toContent(m.clientX, m.clientY);
      if (!moved && Math.abs(p.x - start.x) < 3 && Math.abs(p.y - start.y) < 3) return;
      moved = true;
      const next = { x1: Math.min(start.x, p.x), y1: Math.min(start.y, p.y), x2: Math.max(start.x, p.x), y2: Math.max(start.y, p.y) };
      setBand(next);
      const hit: string[] = [];
      list.querySelectorAll<HTMLElement>('[data-node-id]').forEach((row) => {
        const r = row.getBoundingClientRect();
        const top = r.top - origin.top + list.scrollTop;
        const left = r.left - origin.left + list.scrollLeft;
        if (top < next.y2 && top + r.height > next.y1 && left < next.x2 && left + r.width > next.x1) hit.push(row.dataset.nodeId as string);
      });
      selectMany.current(Array.from(new Set([...base, ...hit])));
    };
    const stop = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', stop);
      cleanup.current = null;
      setBand(null);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', stop);
    cleanup.current = stop;
    list.focus();
    e.preventDefault(); // stop the browser starting a text selection while dragging
  };

  return (
    <div
      ref={listRef}
      className="explorer-list sunken-panel"
      role="listbox"
      aria-multiselectable="true"
      aria-label="Files"
      tabIndex={0}
      onKeyDown={onKeyDown}
      onMouseDown={startBand}
      onContextMenu={(e: MouseEvent) => {
        e.preventDefault();
        onBackgroundContextMenu?.(e.clientX, e.clientY);
      }}
    >
      {band && (
        <div
          className="explorer-band"
          style={{ left: band.x1, top: band.y1, width: band.x2 - band.x1, height: band.y2 - band.y1 }}
        />
      )}
      <div className="explorer-row explorer-head" aria-hidden="true">
        <span />
        <span>Name</span>
        <span>Size</span>
        <span>Type</span>
        <span>Modified</span>
      </div>
      {items.map((n) => (
        <div
          key={n.id}
          role="option"
          data-node-id={n.id}
          aria-selected={selectedIds.includes(n.id)}
          className={`explorer-row${selectedIds.includes(n.id) ? ' selected' : ''}${cutIds.includes(n.id) ? ' cut' : ''}`}
          onMouseDown={(e: MouseEvent) => {
            e.stopPropagation();
            // Right-click on an already selected row keeps the whole selection for the context menu.
            if (e.button === 2 && selectedIds.includes(n.id)) return;
            onSelect(n.id, { ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey });
          }}
          onDoubleClick={() => onOpen(n)}
          onContextMenu={(e: MouseEvent) => {
            e.preventDefault();
            e.stopPropagation();
            if (!selectedIds.includes(n.id)) onSelect(n.id);
            onContextMenu(n, e.clientX, e.clientY);
          }}
        >
          <Icon name={iconFor(n)} size={16} />
          <span className="explorer-name">
            {n.name}
            {n.meta.aiStatus === 'error' && (
              <span
                className="explorer-ai-error"
                role="img"
                aria-label="AI analysis failed"
                title={`AI analysis failed${n.meta.aiError ? `: ${n.meta.aiError}` : ''}. Right-click and choose Retry analysis.`}
              >
                {' '}
                ⚠
              </span>
            )}
          </span>
          <span>{n.kind === 'folder' ? '' : formatSize(n.size)}</span>
          <span>{typeLabel(n)}</span>
          <span>{formatTime(n.modifiedAt)}</span>
        </div>
      ))}
      {items.length === 0 && <p className="explorer-empty">This folder is empty.</p>}
    </div>
  );
}
