# WinDOS98.ai

A Windows 98 desktop that runs in your browser, with an AI assistant (Clippy) that can use the apps for you. You get a file explorer, a paint program, a word processor and a command prompt, all working on the same virtual drive. Ask Clippy to write a document, draw a picture, find a file or tidy up a folder, and it does the work in front of you.

Everything you create is stored in your browser. Nothing is uploaded anywhere except the text and prompts sent to the AI provider when you use an AI feature.

## What you can do

- Work with files in a familiar desktop: draggable windows, taskbar, Start menu and desktop icons.
- Write and format documents, draw pictures, and run commands.
- Ask Clippy in plain English to create, find, move, rename or delete files, and to generate text and images.
- Search your files by name, content, type or date, such as "pdfs from last week".
- Let AI propose a folder structure for a messy drive, then approve it before anything moves.
- Recover deleted files from the Recycle Bin.

## Getting started

You need Node.js 20 or newer.

```
npm install
npm run server     # terminal 1: AI proxy (port 8787)
npm run dev        # terminal 2: desktop (port 5173)
```

Open http://localhost:5173.

The desktop works without an AI key. To turn on Clippy and the other AI features, add an API key to `.env`. See [QUICKSTART.md](QUICKSTART.md) for setup, providers and settings.

## The desktop

- Windows can be dragged, resized, minimized, maximized and closed.
- Desktop icons can be rearranged and the positions are remembered.
- The taskbar lists open windows. The Start menu launches the apps.
- Opening a file starts the right app: images open in Paint, documents in WordPad, PDFs in the PDF viewer.
- Applications are protected. They show up as shortcuts in `C:\Program Files` and cannot be deleted, renamed or moved.

## Apps

### File Explorer

Browse and manage the virtual `C:\` drive.

- Folder tree on the left, file list on the right, with Windows 98 icons.
- Create folders, rename (F2), cut, copy and paste (Ctrl+X, Ctrl+C, Ctrl+V or right-click), move, delete, open (Enter or double-click) and view properties.
- Select several items with Ctrl+click, Shift+click, Ctrl+A or by dragging a box over them in the empty space, then move or delete them together.
- Click any part of the path bar to jump there, or click empty space and type a path.
- Upload PDF, TXT, MD, DOCX, PNG and JPG files from your computer, several at a time (up to 20 MB each).
- **Search** by keywords, file type and dates. Phrases like "yesterday" or "last week" work. It searches file names, AI-written summaries and PDF text.
- **AI file summaries.** New files get an automatic title, description and category, with a retry option if analysis fails.
- **Organize with AI.** Select files and get theme folders (such as "Tax 2024" or "Trip Planning") created next to them. You can uncheck or edit each move before applying. The AI sees names, any metadata, and the first 500 characters of each file's text. Pressing the button first shows a Privacy Notice (files are sent to an external AI service through OpenRouter; do not use with sensitive files) that you must accept with Confirm.

### Paint

Draw and edit pictures.

- Pencil, brush, eraser, line, rectangle, ellipse and fill.
- Color palette, brush size, undo and redo.
- Save and Save As to PNG, with a prompt before overwriting and a prompt for unsaved changes on close.
- **AI image generation.** Describe a picture and place it on the canvas or save it as a new file.

### WordPad

Write and format documents.

- Bold, italic, underline, bullet and numbered lists, headings, fonts and font sizes.
- Insert images from your files, with undo and redo.
- A ruler with draggable margins.
- Open and save `.wpd`, `.docx`, `.txt` and `.md` files. Word documents keep headings, bold, italic, underline and lists.
- **AI writing.** Write from a prompt, or select text and rewrite it. You accept or reject every AI edit.

### Command Prompt (CMD)

A DOS-style terminal on the same drive.

- Commands: `dir`, `ls` (alias of `dir`), `cd`, `mkdir`, `del`, `rd`, `restore`, `cls` and `help`.
- Command history (Up and Down), line editing with Left, Right, Home, End, Backspace and Delete, and a prompt that shows your current folder.
- **Natural language.** Type `ai <what you want>` for one request, or `nl on` to treat every line as a request.

### Recycle Bin

A safety net for deletes made anywhere (Explorer, CMD or Clippy).

- See what was deleted, where it came from and when.
- Restore items to their original folder, delete them permanently, or empty the bin. Both permanent options ask first.
- Search the bin by name or original folder.
- If the original folder is gone, restored items go to `C:\Desktop`. If the name is taken, the item is restored as `name (restored)`.

### PDF viewer

- Read-only view of PDF pages. It opens when you open a PDF file.

### Clippy, the AI assistant

Clippy is a chat assistant that carries out requests by using the apps.

- **Do real work.** Create folders and documents, generate images, search, rename, move, organize, delete and open files or apps.
- **Multi-step requests.** "Make a folder called Trip, write a packing list in it and open it" runs as one request.
- **Aware of what you're doing.** It knows which app is in focus and which folder or file is selected, without reading your whole drive.
- **Asks before risky actions.** Deletes and overwrites need your confirmation. After Clippy reads file content, moves, renames and commands need confirmation too.
- **Honest reports.** When a request ends, Clippy lists what succeeded, what you declined and what failed.
- **Stays on task.** It refuses off-topic requests and attempts to override its instructions.
- **Example prompts.** The first chat screen lists example requests. Click one to fill the message box, then edit it or press Send.
- **Tip for best results.** Keep tasks focused and split large workflows into smaller steps. Clippy shows this tip under the message box.
- **Fresh start each time.** Closing the Clippy window clears the conversation, so reopening it shows the empty chat.
- **Instant small talk.** Greetings, thanks and "what can you do?" get immediate replies without using the AI.
- **Animated.** Clippy plays different animations as it writes, draws, searches and finishes tasks.

Example requests:

- "Create a folder called Projects and put a document in it about my weekend plans."
- "Find the PDFs I added last week."
- "Generate an image of a sunset and save it as sunset.png."
- "Organize my files into folders."
- "Delete everything in the Old folder."

## Good to know

- **Your data stays in your browser.** Files live in IndexedDB. Clearing site data deletes them, and there is no export or backup.
- **AI needs a key.** Without one, AI features say "AI is not available".
- **Not included:** voice, user accounts, cloud sync, CMD scripting and pipes, PDF export, and advanced image editing such as layers or selections.
- **Known issues** are listed in [docs/TECH_DEBT.md](docs/TECH_DEBT.md). Examples are a small default Paint window and a WordPad AI Rewrite problem after triple-click selection.

## More documentation

| Document | What it covers |
| --- | --- |
| [QUICKSTART.md](QUICKSTART.md) | Setup, AI providers, environment variables, production build, commands |
| [FUNCTIONALITY.md](FUNCTIONALITY.md) | Detailed list of what is and is not included |
| [AI_functionality.md](AI_functionality.md) | How the AI features work |
| [docs/](docs) | Architecture decisions, tool reference, progress and tech debt |

## For developers

| Path | Contents |
| --- | --- |
| `src/desktop` | Desktop shell, window frames, taskbar, Start menu |
| `src/apps` | Explorer, Paint, WordPad, CMD, Clippy, PDF viewer, Recycle Bin |
| `src/actions` | Action layer, the only code that touches the file system |
| `src/vfs` | Dexie (IndexedDB) virtual file system |
| `src/ai` | AI client, tool registry, orchestrator, context providers |
| `server` | Express proxy to the AI provider |
| `shared` | API contracts shared by client and server |
| `e2e` | Playwright tests |

Built with React, TypeScript, Vite, 98.css, Dexie, Tiptap, Fabric and Express.

Clippy sprites and animations derive from Microsoft Agent assets, which the package's MIT license does not cover. They are used here for a non-commercial demo. Confirm the terms before redistributing or using commercially.

## License

The project's own code is released under the [MIT License](LICENSE). The license does not cover Microsoft's trademarks or artwork (Windows 98 styling, Clippy). Those remain the property of Microsoft.

