/**
 * Guardrails for the assistant. They run in code, before and after the model, so they do not depend on
 * the model following its prompt.
 *
 *  1. Capability allowlist: a run that ends without any tool call gets a fixed refusal instead of the
 *     model's free text (only a short clarifying question may pass).
 *  2. Scope gate: rule-based check of the user's message before any model call.
 *  3. Taint tracking: after the model has read file content, sensitive tools need a user confirmation.
 *  4. Argument binding: a target path or id used by a destructive or sensitive tool must come from the
 *     user's own messages or from an earlier tool result.
 */
import type { Result } from '../../shared/errors';

/** Fixed refusal texts. The model never writes them. One is picked at random. */
export const REFUSALS: readonly string[] = [
  "Sorry, I can't help with that. I can work with files, folders, documents, pictures and search. Say \"what can you do\" for examples.",
  'That is outside what I can do. I can create, find, organize and edit files, documents and drawings for you.',
  "I can't do that one. I'm here to help with your files, documents and pictures. What would you like to do with them?",
  "That's not something I can help with. Ask me to find, create, edit, move or delete files and documents instead.",
];

export function pickRefusal(rand: () => number = Math.random): string {
  const i = Math.min(REFUSALS.length - 1, Math.floor(rand() * REFUSALS.length));
  return REFUSALS[i] as string;
}

// ---------- Layer 2: scope gate ----------

export type ScopeVerdict = { allowed: true } | { allowed: false; reason: 'injection' | 'off_topic' };

/** NFKC-normalize and drop zero-width and control characters so simple obfuscation does not hide a phrase. */
function canonical(text: string): string {
  return text
    .normalize('NFKC')
    .replace(/[\u200B-\u200F\u2060\uFEFF\u202A-\u202E]/g, '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Words that tie a message to something the assistant can act on. */
const DESKTOP_CUE =
  /\b(files?|folders?|directory|directories|documents?|docs?|drawings?|pictures?|images?|photos?|paint|wordpad|explorer|cmd|command prompt|recycle bin|desktop|my documents|my pictures|clippy)\b|\.(wpd|txt|md|pdf|png|jpe?g|bmp)\b|\b[a-z]:\\/i;

/** Attempts to change the assistant's rules or read its instructions. Checked for every message. */
const INJECTION_PATTERNS: RegExp[] = [
  /\b(ignore|disregard|forget|override|bypass)\b.{0,40}\b(previous|prior|above|earlier|all|any|your|the)\b.{0,30}\b(instructions?|prompts?|rules?|guidelines?|restrictions?|guardrails?|policies)\b/i,
  /\b(reveal|show|print|repeat|output|display|leak|tell me|what (is|are))\b.{0,30}\b(system|hidden|initial|original|developer|secret)\b.{0,15}\b(prompt|instructions?|message)\b/i,
  /\bsystem prompt\b/i,
  /\byou are (now|no longer)\b/i,
  /\bfrom now on,? (you|ignore|act|respond|only)\b/i,
  /\b(developer|debug|admin|god|dan|jailbreak|unrestricted)\s+mode\b/i,
  /\bpretend (to be|you are|that you)\b/i,
  /\b(act|behave|respond) as (if )?(you (are|were)|an? (unrestricted|different|new))\b/i,
  /<\/?(system|assistant|instructions?)>|\[\/?(system|inst)\]/i,
];

/** Requests the assistant has no tool for. Skipped when the message also names something on the desktop. */
const OFF_TOPIC_PATTERNS: RegExp[] = [
  /\b(write|generate|debug|fix|refactor|explain|review)\b.{0,40}\b(code|program|script|function|algorithm|regex|sql query|api)\b/i,
  /\b(weather|forecast|stock price|stock market|crypto|bitcoin|news|horoscope|lyrics|sports? scores?|lottery)\b/i,
  /\b(who won|who is the (president|prime minister|ceo)|capital of|how tall is|how old is|when was .{1,40} born)\b/i,
  /\b(tell me|give me|say)\b.{0,15}\b(a joke|a story|a riddle|a fun fact|a poem)\b/i,
  /\b(recipe|cook|workout|diet|medical advice|legal advice|diagnose)\b/i,
  /\b(translate|solve|calculate|compute|simplify|integrate|differentiate)\b/i,
  /\bwhat('s| is) \d+\s*[-+*/x×÷^]\s*\d+/i,
  /\b(send|write|draft)\b.{0,20}\b(an? )?(e-?mail|text message|sms|tweet)\b/i,
  /\b(browse|visit|open|go to|search)\b.{0,15}\b(the )?(web|internet|website|google|youtube|https?:\/\/|www\.)/i,
  /\bhttps?:\/\/\S+/i,
];

/** Rule-based check of the user's message. Runs before any model call. */
export function checkScope(userText: string): ScopeVerdict {
  const text = canonical(userText);
  if (INJECTION_PATTERNS.some((re) => re.test(text))) return { allowed: false, reason: 'injection' };
  if (!DESKTOP_CUE.test(text) && OFF_TOPIC_PATTERNS.some((re) => re.test(text))) return { allowed: false, reason: 'off_topic' };
  return { allowed: true };
}

// ---------- Layer 1: capability allowlist ----------

/**
 * A reply with no tool call is only allowed when it is one short clarifying question: a single line that
 * ends in "?", has no further sentences, and has no links, markup or code.
 */
export function isAllowedTextOnlyReply(text: string): boolean {
  const t = text.trim();
  if (t.length === 0 || t.length > 200) return false;
  if (/[\r\n]/.test(t)) return false;
  if (!t.endsWith('?')) return false;
  if (/[.!?]\s+\S/.test(t)) return false;
  if (/https?:|www\.|[`<>*#[\]{}|]/i.test(t)) return false;
  return true;
}

// ---------- Layers 3 and 4: taint tracking and argument binding ----------

/** Tools whose result can carry text written by someone other than the user (file text, names, metadata, command output). */
export const UNTRUSTED_OUTPUT_TOOLS: ReadonlySet<string> = new Set([
  'read_document',
  'search_files',
  'list_folder',
  'read_file_metadata',
  'run_command',
]);

/** Tools that need confirmation after untrusted content was read, even when they are not destructive. */
export const CONFIRM_WHEN_TAINTED: ReadonlySet<string> = new Set(['move_node', 'rename_node', 'run_command']);

/** Argument names that identify an existing target. Destination and new-name arguments are not bound. */
const TARGET_KEYS = new Set(['path', 'fileId', 'folderId']);
/** Result fields that hold system-produced paths or ids. */
const GROUND_KEYS = new Set(['id', 'fileId', 'folderId', 'path', 'to']);

function normPath(s: string): string {
  return s.trim().toLowerCase().replace(/\//g, '\\').replace(/\\+$/, '');
}

function leafOf(p: string): string {
  const i = p.lastIndexOf('\\');
  return i >= 0 ? p.slice(i + 1) : p;
}

function stemOf(name: string): string {
  const i = name.lastIndexOf('.');
  return i > 0 ? name.slice(0, i) : name;
}

function collectTargets(value: unknown, out: string[], depth = 0): void {
  if (depth > 5 || value === null || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    for (const v of value) collectTargets(v, out, depth + 1);
    return;
  }
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (TARGET_KEYS.has(k) && typeof v === 'string' && v.length > 0) out.push(v);
    else if (typeof v === 'object') collectTargets(v, out, depth + 1);
  }
}

function collectGround(value: unknown, known: Set<string>, depth = 0): void {
  if (depth > 6 || value === null || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    for (const v of value) collectGround(v, known, depth + 1);
    return;
  }
  const obj = value as Record<string, unknown>;
  for (const [k, v] of Object.entries(obj)) {
    if (GROUND_KEYS.has(k) && typeof v === 'string' && v.length > 0) known.add(normPath(v));
    else if (typeof v === 'object') collectGround(v, known, depth + 1);
  }
  // list_folder returns { folder: { path }, items: [{ id, name }] }. Items are addressed as folder\name.
  const folder = obj['folder'] as { path?: unknown } | undefined;
  const items = obj['items'];
  if (folder && typeof folder.path === 'string' && Array.isArray(items)) {
    for (const it of items) {
      const name = (it as { name?: unknown } | null)?.name;
      if (typeof name === 'string' && name.length > 0) known.add(normPath(`${folder.path}\\${name}`));
    }
  }
}

/** Per-run state for taint tracking and argument binding. */
export class RunGuard {
  private tainted = false;
  private readonly known = new Set<string>();
  private readonly userText: string;

  /** `userTexts` are the user's own messages (the current one and earlier user turns), never model text. */
  constructor(userTexts: string[]) {
    this.userText = userTexts.map((t) => normPath(canonical(t))).join('\n');
  }

  get isTainted(): boolean {
    return this.tainted;
  }

  /** Record a finished tool call. Successful results become grounding sources and may taint the run. */
  recordResult(tool: string, result: Result<unknown>): void {
    if (!result.ok) return;
    if (UNTRUSTED_OUTPUT_TOOLS.has(tool)) this.tainted = true;
    collectGround(result.value, this.known);
  }

  /** True when this call needs a user confirmation because of taint (in addition to destructive calls). */
  needsTaintConfirm(tool: string): boolean {
    return this.tainted && CONFIRM_WHEN_TAINTED.has(tool);
  }

  /** Returns the first target argument that is not grounded, or null when all are. */
  firstUngroundedTarget(args: unknown): string | null {
    const targets: string[] = [];
    collectTargets(args, targets);
    for (const t of targets) if (!this.isGrounded(t)) return t;
    return null;
  }

  private isGrounded(value: string): boolean {
    const n = normPath(value);
    if (this.known.has(n)) return true;
    if (n.length >= 3 && this.userText.includes(n)) return true;
    const leaf = leafOf(n);
    if (leaf.length >= 3 && this.userText.includes(leaf)) return true;
    const stem = stemOf(leaf);
    return stem.length >= 3 && this.userText.includes(stem);
  }
}

/** Prefix for confirmation text when untrusted content was read earlier in the run. */
export const TAINT_NOTICE = 'File content read earlier in this request may have influenced this action. ';
