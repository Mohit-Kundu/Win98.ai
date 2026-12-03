import type { IParagraphOptions, IRunOptions, Paragraph } from 'docx';
import { err, ok, type Result } from '../../../shared/errors';
import { htmlToTiptapJson, type TipTapJSON } from './format';

/** Word (.docx) import and export. `mammoth` and `docx` are loaded on first use to keep them out of the main bundle. */
export const DOCX_EXT = 'docx';
export const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

type Docx = typeof import('docx');

/** Browsers take an ArrayBuffer; mammoth's Node build only accepts a Buffer (used by the test runner). */
function mammothInput(bytes: ArrayBuffer): { arrayBuffer: ArrayBuffer } | { buffer: Buffer } {
  const NodeBuffer = (globalThis as { Buffer?: typeof Buffer }).Buffer;
  return NodeBuffer ? { buffer: NodeBuffer.from(bytes) } : { arrayBuffer: bytes };
}

async function loadMammoth() {
  const mod = await import('mammoth');
  return (mod as unknown as { default?: typeof mod }).default ?? mod;
}

/** Word styles the sanitizer cannot represent are mapped onto the heading levels WordPad has. */
const STYLE_MAP = [
  'u => u',
  "p[style-name='Title'] => h1:fresh",
  "p[style-name='Heading 4'] => h3:fresh",
  "p[style-name='Heading 5'] => h3:fresh",
  "p[style-name='Heading 6'] => h3:fresh",
];

/** Open a .docx as a sanitized WordPad document. Images, tables and page layout are not imported. */
export async function docxToTiptap(bytes: ArrayBuffer): Promise<Result<TipTapJSON>> {
  try {
    const mammoth = await loadMammoth();
    const r = await mammoth.convertToHtml(
      mammothInput(bytes),
      { styleMap: STYLE_MAP, convertImage: mammoth.images.imgElement(async () => ({ src: '' })) },
    );
    return ok(htmlToTiptapJson(r.value));
  } catch {
    return err('VALIDATION', 'The file is not a valid Word document.');
  }
}

/** Plain text of a .docx, for search and AI metadata. Returns '' when the file cannot be read. */
export async function docxToText(bytes: ArrayBuffer): Promise<string> {
  try {
    const mammoth = await loadMammoth();
    return (await mammoth.extractRawText(mammothInput(bytes))).value;
  } catch {
    return '';
  }
}

export interface DocxImageSource {
  bytes: ArrayBuffer;
  mime?: string | undefined;
}
/** Resolves a WordPad image node (VFS id) to its bytes, or null when the file is gone. */
export type DocxImageReader = (vfsId: string) => Promise<DocxImageSource | null>;

interface ReadyImage {
  data: Uint8Array;
  type: 'png' | 'jpg' | 'gif' | 'bmp';
  width: number;
  height: number;
  alt: string;
}

const IMAGE_TYPES: Record<string, ReadyImage['type']> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/gif': 'gif',
  'image/bmp': 'bmp',
};
const MAX_IMAGE_WIDTH = 600;
const FALLBACK_SIZE = { width: 320, height: 240 };

async function imageSize(bytes: ArrayBuffer, mime: string): Promise<{ width: number; height: number }> {
  try {
    if (typeof createImageBitmap === 'function') {
      const bmp = await createImageBitmap(new Blob([bytes], { type: mime }));
      const size = { width: bmp.width, height: bmp.height };
      bmp.close();
      if (size.width > 0 && size.height > 0) return size;
    }
  } catch {
    // Fall through to the default size.
  }
  return FALLBACK_SIZE;
}

function collectImageIds(n: TipTapJSON, out: Set<string>): void {
  if (n.type === 'image' && typeof n.attrs?.vfsId === 'string') out.add(n.attrs.vfsId);
  for (const c of n.content ?? []) collectImageIds(c, out);
}

async function loadImages(doc: TipTapJSON, read: DocxImageReader | undefined): Promise<Map<string, ReadyImage>> {
  const images = new Map<string, ReadyImage>();
  if (!read) return images;
  const ids = new Set<string>();
  collectImageIds(doc, ids);
  for (const id of ids) {
    const src = await read(id).catch(() => null);
    const type = src ? IMAGE_TYPES[(src.mime ?? '').toLowerCase()] : undefined;
    if (!src || !type) continue; // Unsupported formats (for example SVG) are written as their alt text.
    const natural = await imageSize(src.bytes, src.mime ?? '');
    const scale = natural.width > MAX_IMAGE_WIDTH ? MAX_IMAGE_WIDTH / natural.width : 1;
    images.set(id, {
      data: new Uint8Array(src.bytes),
      type,
      width: Math.max(1, Math.round(natural.width * scale)),
      height: Math.max(1, Math.round(natural.height * scale)),
      alt: '',
    });
  }
  return images;
}

const SAFE_LINK = /^(https?:|mailto:)/i;
const ORDERED_REF = 'wp-ordered';

interface Ctx {
  d: Docx;
  images: Map<string, ReadyImage>;
  instance: { next: number };
}

interface ListState {
  ordered: boolean;
  level: number;
  instance: number;
}

function runOptions(n: TipTapJSON): IRunOptions {
  const marks = n.marks ?? [];
  const has = (t: string) => marks.some((m) => m.type === t);
  const font = marks.find((m) => m.type === 'fontStyle')?.attrs as { family?: string | null; size?: string | null } | undefined;
  const o: Record<string, unknown> = { text: n.text ?? '' };
  if (has('bold')) o.bold = true;
  if (has('italic')) o.italics = true;
  if (has('underline')) o.underline = {};
  if (has('strike')) o.strike = true;
  if (has('code')) o.font = 'Courier New';
  if (font?.family) o.font = font.family;
  const size = Number(font?.size);
  if (Number.isFinite(size) && size > 0) o.size = Math.round(size * 2);
  return o as IRunOptions;
}

function inlineChildren(c: Ctx, n: TipTapJSON): Array<InstanceType<Docx['TextRun']> | InstanceType<Docx['ExternalHyperlink']>> {
  const { d } = c;
  const out: Array<InstanceType<Docx['TextRun']> | InstanceType<Docx['ExternalHyperlink']>> = [];
  for (const k of n.content ?? []) {
    if (k.type === 'hardBreak') {
      out.push(new d.TextRun({ break: 1 }));
    } else if (k.type === 'text') {
      const href = (k.marks ?? []).find((m) => m.type === 'link')?.attrs?.href;
      if (typeof href === 'string' && SAFE_LINK.test(href)) {
        const o = runOptions(k);
        out.push(new d.ExternalHyperlink({ link: href, children: [new d.TextRun({ ...o, color: '0563C1', underline: {} })] }));
      } else {
        out.push(new d.TextRun(runOptions(k)));
      }
    }
  }
  return out;
}

const HEADINGS = (d: Docx) => [d.HeadingLevel.HEADING_1, d.HeadingLevel.HEADING_2, d.HeadingLevel.HEADING_3] as const;

function blockToParagraphs(c: Ctx, n: TipTapJSON, list?: ListState, quote = false, first = { v: true }): Paragraph[] {
  const { d } = c;
  const base: { -readonly [K in keyof IParagraphOptions]: IParagraphOptions[K] } = {};
  const indent = quote ? 720 : 0;
  if (list) {
    // Only the first paragraph of a list item carries the bullet or number.
    if (first.v) {
      if (list.ordered) base.numbering = { reference: ORDERED_REF, level: list.level, instance: list.instance };
      else base.bullet = { level: list.level };
      first.v = false;
    } else {
      base.indent = { left: 720 * (list.level + 1) };
    }
  } else if (indent) {
    base.indent = { left: indent };
  }

  switch (n.type) {
    case 'paragraph':
      return [new d.Paragraph({ ...base, children: inlineChildren(c, n) })];
    case 'heading': {
      const level = Math.min(3, Math.max(1, Number(n.attrs?.level) || 1));
      return [new d.Paragraph({ ...base, heading: HEADINGS(d)[level - 1]!, children: inlineChildren(c, n) })];
    }
    case 'codeBlock': {
      const lines = (n.content ?? []).map((k) => k.text ?? '').join('').split('\n');
      const runs = lines.map((line, i) => new d.TextRun({ text: line, font: 'Courier New', ...(i > 0 ? { break: 1 } : {}) }));
      return [new d.Paragraph({ ...base, children: runs })];
    }
    case 'horizontalRule':
      return [new d.Paragraph({ border: { bottom: { style: d.BorderStyle.SINGLE, size: 6, space: 1, color: 'auto' } } })];
    case 'image': {
      const id = typeof n.attrs?.vfsId === 'string' ? n.attrs.vfsId : '';
      const img = c.images.get(id);
      const alt = typeof n.attrs?.alt === 'string' ? n.attrs.alt : 'image';
      if (!img) return [new d.Paragraph({ ...base, children: [new d.TextRun({ text: `[${alt}]`, italics: true })] })];
      return [
        new d.Paragraph({
          ...base,
          children: [
            new d.ImageRun({
              type: img.type,
              data: img.data,
              transformation: { width: img.width, height: img.height },
              altText: { name: alt, title: alt, description: alt },
            }),
          ],
        }),
      ];
    }
    case 'bulletList':
    case 'orderedList': {
      const state: ListState = {
        ordered: n.type === 'orderedList',
        level: list ? list.level + 1 : 0,
        instance: n.type === 'orderedList' ? c.instance.next++ : 0,
      };
      return (n.content ?? []).flatMap((item) => {
        const itemFirst = { v: true };
        return (item.content ?? []).flatMap((child) => blockToParagraphs(c, child, state, quote, isList(child) ? { v: false } : itemFirst));
      });
    }
    case 'blockquote':
      return (n.content ?? []).flatMap((child) => blockToParagraphs(c, child, undefined, true));
    default:
      return (n.content ?? []).flatMap((child) => blockToParagraphs(c, child, list, quote, first));
  }
}

const isList = (n: TipTapJSON): boolean => n.type === 'bulletList' || n.type === 'orderedList';

/** Build a .docx from a WordPad document. Images are embedded via `readImage`. */
export async function tiptapToDocx(doc: TipTapJSON, readImage?: DocxImageReader): Promise<ArrayBuffer> {
  const d = await import('docx');
  const images = await loadImages(doc, readImage);
  const ctx: Ctx = { d, images, instance: { next: 1 } };
  const children = (doc.content ?? []).flatMap((n) => blockToParagraphs(ctx, n));
  const file = new d.Document({
    numbering: {
      config: [
        {
          reference: ORDERED_REF,
          levels: Array.from({ length: 9 }, (_, i) => ({
            level: i,
            format: d.LevelFormat.DECIMAL,
            text: `%${i + 1}.`,
            alignment: d.AlignmentType.START,
            style: { paragraph: { indent: { left: 720 * (i + 1), hanging: 360 } } },
          })),
        },
      ],
    },
    sections: [{ children: children.length > 0 ? children : [new d.Paragraph({})] }],
  });
  return d.Packer.toArrayBuffer(file);
}
