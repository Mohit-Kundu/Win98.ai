import type { NodeRecord } from '../vfs/db';
import type { VfsService } from '../vfs/service';
import { extensionOf } from './associations';
import { docxToText } from './wordpad/docx';
import { parseWpd, tiptapToPlainText } from './wordpad/format';

/** Longest snippet sent per file. */
export const MAX_SNIPPET_CHARS = 500;
/** Total snippet budget per request, so a large batch stays cheap. */
export const SNIPPET_BUDGET_CHARS = 30_000;
/** Smallest per-file snippet when the budget is shared. */
const MIN_SNIPPET_CHARS = 150;

/** Per-file snippet length for a batch of the given size. */
export function snippetLimit(fileCount: number): number {
  return Math.max(MIN_SNIPPET_CHARS, Math.min(MAX_SNIPPET_CHARS, Math.floor(SNIPPET_BUDGET_CHARS / Math.max(1, fileCount))));
}

const clean = (s: string, max: number): string => s.replace(/\s+/g, ' ').trim().slice(0, max);

/** Plain text of a text-like file, or undefined for other types. Never throws. */
async function readText(node: NodeRecord, vfs: VfsService): Promise<string | undefined> {
  const ext = extensionOf(node.name);
  if (ext !== 'txt' && ext !== 'md' && ext !== 'wpd' && ext !== 'docx') return undefined;
  try {
    const read = await vfs.read(node.id);
    if (!read.ok) return undefined;
    if (ext === 'wpd') {
      const doc = parseWpd(read.value.bytes);
      return doc.ok ? tiptapToPlainText(doc.value) : undefined;
    }
    if (ext === 'docx') return await docxToText(read.value.bytes);
    return new TextDecoder().decode(read.value.bytes.slice(0, MAX_SNIPPET_CHARS * 4));
  } catch {
    return undefined;
  }
}

/**
 * The start of a file's content for theme detection. Uses stored PDF text, then the text of txt, md, wpd and docx files.
 * Falls back to the AI description. Returns undefined when nothing is available.
 */
export async function buildSnippet(node: NodeRecord, vfs: VfsService, max: number): Promise<string | undefined> {
  const text = node.meta.extractedText ?? (await readText(node, vfs));
  const fromText = text ? clean(text, max) : '';
  if (fromText) return fromText;
  const fromDescription = node.meta.description ? clean(node.meta.description, max) : '';
  return fromDescription || undefined;
}
