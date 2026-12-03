import { create } from 'zustand';
import type { PriorTurn, StoppedBy } from '../../ai/types';
import type { SmallTalkAnimation } from './smallTalk';
import type { ToolAnimation } from './toolAnimations';

export type StepLineStatus = 'running' | 'ok' | 'failed' | 'declined';

export interface StepLine {
  id: number;
  tool: string;
  status: StepLineStatus;
  /** Short detail from the real tool result (path or error). */
  detail?: string;
}

export type ChatMessage =
  | {
      id: number;
      role: 'user';
      text: string;
      /** Answered locally by a small talk reply. Shown in the chat but never sent to the AI as history. */
      smallTalk?: boolean;
    }
  | {
      id: number;
      role: 'assistant';
      /** A local small talk reply (no AI call). Excluded from the history sent to the AI. */
      smallTalk?: boolean;
      /** The model's own words. Display only, never evidence of success. */
      text: string;
      /** Authoritative summary built from the executed steps. */
      report: string;
      steps: StepLine[];
      stoppedBy: StoppedBy;
    };

type NewMessage = ChatMessage extends infer M ? (M extends { id: number } ? Omit<M, 'id'> : never) : never;

export type ClippyPhase = 'idle' | 'thinking' | 'speaking';

/** One-shot animation reaction. A new id triggers a new play. */
export interface ClippyReaction {
  id: number;
  animation: 'Alert' | ToolAnimation | SmallTalkAnimation;
}

interface ChatStore {
  open: boolean;
  phase: ClippyPhase;
  reaction: ClippyReaction | null;
  running: boolean;
  messages: ChatMessage[];
  liveSteps: StepLine[];
  setOpen(open: boolean): void;
  setPhase(phase: ClippyPhase): void;
  react(animation: ClippyReaction['animation']): void;
  setRunning(running: boolean): void;
  addMessage(message: NewMessage): void;
  setLiveSteps(updater: (steps: StepLine[]) => StepLine[]): void;
  reset(): void;
}

let nextId = 1;
export const nextChatId = () => nextId++;

const initial = { open: false, phase: 'idle' as ClippyPhase, reaction: null as ClippyReaction | null, running: false, messages: [] as ChatMessage[], liveSteps: [] as StepLine[] };

/** Session-only chat state. Lives in memory, so closing the chat or reloading the page clears it (no long-term memory). */
export const useChatStore = create<ChatStore>((set) => ({
  ...initial,
  // Closing the chat ends the conversation: the next open starts empty.
  setOpen: (open) => set(open ? { open } : { open, messages: [], liveSteps: [], running: false }),
  setPhase: (phase) => set({ phase }),
  react: (animation) => set({ reaction: { id: nextChatId(), animation } }),
  setRunning: (running) => set({ running }),
  addMessage: (m) => set((s) => ({ messages: [...s.messages, { ...m, id: nextChatId() } as ChatMessage] })),
  setLiveSteps: (updater) => set((s) => ({ liveSteps: updater(s.liveSteps) })),
  reset: () => set({ ...initial }),
}));

/** Last turns as plain text for the Orchestrator (it keeps at most the last 6). */
export function priorTurns(messages: ChatMessage[]): PriorTurn[] {
  const turns: PriorTurn[] = [];
  for (const m of messages) {
    if (m.smallTalk) continue; // Small talk answered locally never reaches the AI.
    if (m.role === 'user') turns.push({ role: 'user', text: m.text });
    else {
      // The report is authoritative, so the model sees what really happened.
      const text = [m.text, m.report].filter((t) => t.trim()).join('\n');
      if (text) turns.push({ role: 'assistant', text });
    }
  }
  return turns;
}
