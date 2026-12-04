import { historyReducer, historyText, initialHistory, type HistoryState } from './state';

export interface FeedResult {
  /** Text to write to the terminal (already includes line endings and escape codes). */
  output: string;
  /** Lines submitted with Enter, in order. */
  submitted: string[];
}

/**
 * Pure line editor for xterm: the terminal has no line discipline, so this keeps the buffer,
 * handles editing keys, Enter, Ctrl+C, and Up/Down history. Left/Right/Home/End move the cursor
 * inside the line, and typing, Backspace and Delete act at the cursor.
 */
export class LineEditor {
  private buf = '';
  private pos = 0;
  private history: HistoryState = initialHistory;
  private prompt: string;

  constructor(prompt = '') {
    this.prompt = prompt;
  }

  get buffer(): string {
    return this.buf;
  }

  /** Cursor index within the buffer (0 = before the first character). */
  get cursor(): number {
    return this.pos;
  }

  get historyEntries(): readonly string[] {
    return this.history.entries;
  }

  setPrompt(prompt: string): void {
    this.prompt = prompt;
  }

  /** Redraw the whole line and put the cursor back at `pos`. */
  private redraw(): string {
    const back = this.buf.length - this.pos;
    return `\r\x1b[K${this.prompt}${this.buf}${back > 0 ? `\x1b[${back}D` : ''}`;
  }

  private setBuffer(text: string): void {
    this.buf = text;
    this.pos = text.length;
  }

  feed(data: string): FeedResult {
    let output = '';
    const submitted: string[] = [];
    for (let i = 0; i < data.length; i++) {
      const ch = data[i] as string;
      if (ch === '\x1b') {
        // CSI keys arrive as ESC [ <params> <final>; some terminals send ESC O <final> for Home/End.
        const lead = data[i + 1];
        if (lead === '[') {
          let j = i + 2;
          while (j < data.length && /[0-9;]/.test(data[j] as string)) j++;
          const params = data.slice(i + 2, j);
          const final = data[j];
          i = j;
          if (final === 'A' || final === 'B') {
            this.history = historyReducer(this.history, { type: final === 'A' ? 'up' : 'down' });
            this.setBuffer(historyText(this.history));
            output += this.redraw();
          } else if (final === 'D' && this.pos > 0) {
            this.pos--;
            output += '\x1b[D';
          } else if (final === 'C' && this.pos < this.buf.length) {
            this.pos++;
            output += '\x1b[C';
          } else if (final === 'H' || (final === '~' && (params === '1' || params === '7'))) {
            this.pos = 0;
            output += this.redraw();
          } else if (final === 'F' || (final === '~' && (params === '4' || params === '8'))) {
            this.pos = this.buf.length;
            output += this.redraw();
          } else if (final === '~' && params === '3' && this.pos < this.buf.length) {
            this.buf = this.buf.slice(0, this.pos) + this.buf.slice(this.pos + 1);
            output += this.redraw();
          }
        } else if (lead === 'O') {
          const final = data[i + 2];
          i += 2;
          if (final === 'H') this.pos = 0;
          else if (final === 'F') this.pos = this.buf.length;
          output += this.redraw();
        }
        continue;
      }
      if (ch === '\r' || ch === '\n') {
        if (ch === '\n' && data[i - 1] === '\r') continue;
        const line = this.buf;
        this.buf = '';
        this.pos = 0;
        this.history = historyReducer(this.history, { type: 'push', line });
        submitted.push(line);
        output += '\r\n';
      } else if (ch === '\x7f' || ch === '\b') {
        if (this.pos > 0) {
          const atEnd = this.pos === this.buf.length;
          this.buf = this.buf.slice(0, this.pos - 1) + this.buf.slice(this.pos);
          this.pos--;
          output += atEnd ? '\b \b' : this.redraw();
        }
      } else if (ch === '\x03') {
        this.buf = '';
        this.pos = 0;
        this.history = { ...this.history, cursor: this.history.entries.length };
        output += '^C\r\n' + this.prompt;
      } else if (ch >= ' ') {
        const atEnd = this.pos === this.buf.length;
        this.buf = this.buf.slice(0, this.pos) + ch + this.buf.slice(this.pos);
        this.pos++;
        output += atEnd ? ch : this.redraw();
      }
    }
    return { output, submitted };
  }
}