import { useSyncExternalStore } from 'react';
import type { NodeRecord } from '../../actions/vfsHooks';

/** What Cut or Copy put on the clipboard. Shared by all Explorer windows. */
export interface FileClipboard {
  mode: 'cut' | 'copy';
  nodes: NodeRecord[];
}

let current: FileClipboard | null = null;
const listeners = new Set<() => void>();

export function setFileClipboard(next: FileClipboard | null): void {
  current = next;
  listeners.forEach((l) => l());
}

export function getFileClipboard(): FileClipboard | null {
  return current;
}

export function useFileClipboard(): FileClipboard | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    getFileClipboard,
  );
}
