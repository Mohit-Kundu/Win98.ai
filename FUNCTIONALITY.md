# Functionality

What WinDOS98.ai includes and what it does not. Status is based on `docs/PROGRESS.md`: all feature milestones are implemented, and the E2E suite passes against the mock AI (264 unit tests, 12 browser tests).

## Included

### Desktop shell
- Draggable, resizable windows with minimize, maximize and close.
- Taskbar, Start menu and desktop icons (drag to rearrange; positions are saved). Right-click an icon for Open and Delete.
- Applications cannot be deleted. Pressing Delete on a desktop icon, or choosing Delete from its menu, shows "System Applications cannot be deleted". Dragging an icon onto the Recycle Bin shows the same message and the icon returns to its place.
- A Recycle Bin icon on the desktop shows whether the bin is empty or full.
- Desktop, Start menu and Explorer icons (folder, Paint, document, WordPad, application, assistant, drive, Recycle Bin) are Windows 98 PNGs, mapped in `src/desktop/icons.tsx`. The Explorer toolbar icons are inline SVG: a closed folder with a plus (New Folder), a green upward arrow (Upload), a blue sparkle (Organize with AI) and a funnel (Filter). The Command Prompt icon is inline SVG.
- The browser tab icon is the Windows 98 "My Computer" PNG from `@react95/icons` (MIT), in `public/favicon-16.png` and `public/favicon-32.png`.
- Opening a file launches the matching app by extension: `png`, `jpg`, `jpeg` open Paint; `wpd`, `docx`, `txt`, `md` open WordPad; `pdf` opens PDF preview.

### Virtual file system
- One shared drive (`C:\`) stored in the browser with IndexedDB (Dexie).
- All apps read and write it through one action layer, so a file saved in one app shows up in the others.
- Uploads up to 20 MB.
- Two system folders: `C:\Program Files` holds one read-only shortcut (`.lnk`) per application, and `C:\Recycle Bin` holds deleted items. System folders and shortcuts cannot be renamed, moved or deleted, and nothing can be created or moved into them.
- Opening a shortcut launches its application.

### Recycle Bin
- Deleting a file or folder in Explorer, with CMD `del` or `rd`, or through Clippy's `delete_node` moves it to the Recycle Bin instead of removing it.
- The Recycle Bin window lists name, original location, date deleted, type and size. A search box and Search button at the right of the toolbar filter the list by name or original folder. Toolbar buttons show a small icon left of their label. Toolbar and right-click: Restore, Delete Permanently (asks first) and Empty Recycle Bin (asks first).
- Restore puts the item back where it was. If that folder no longer exists, it goes to `C:\Desktop`. If the name is taken, it is restored as `name (restored).ext`. A message says where it went.
- Only items directly in the bin can be restored or deleted permanently. Deleting an item that is already in the bin removes it for good.
- Deleted files are not searched, indexed, analyzed by AI or offered by "Organize with AI". The bin folder itself is hidden in Explorer.

### File Explorer
- Folder tree (drive, folders and files, each with an icon) and file list. App shortcuts (`.lnk`) use their desktop icon in the tree, file list, search results and Recycle Bin.
- New folder, rename (F2), cut/copy/paste, move, delete (Delete key, with confirmation; moves to the Recycle Bin), properties, open (Enter or double-click).
- Multi-select in the file list: Ctrl+click toggles an item, Shift+click selects a range, Ctrl+A selects all. Dragging with the left button from empty space draws a selection box (hold Ctrl to add to the current selection). Move, delete (Delete key or right-click, one confirmation) and Organize with AI work on the whole selection. Open, rename, properties and Retry analysis need exactly one item, and the right-click menu shows only Cut, Copy, Move to and Delete for several.
- Cut, copy and paste (Ctrl+X, Ctrl+C, Ctrl+V or the right-click menu; right-clicking empty space offers Paste). The clipboard is shared by all Explorer windows and pastes into the folder being shown. Cut items are dimmed and Paste moves them. Copy duplicates files and folders with their contents, adding - Copy to the name when it is taken. System items cannot be copied, and nothing can be pasted into the Recycle Bin, a system folder, or the copied folder itself.
- Path bar: click a path segment to jump to that folder, or click the empty area to type a path and press Enter (Esc cancels).
- Shows `C:\Program Files` as read-only. Deleting an application shortcut there shows "System Applications cannot be deleted".
- Upload one or more files from the host machine (PDF, TXT, MD, DOCX, PNG, JPG, JPEG), with an overwrite prompt. With several files, errors are listed in one message, and only the first name conflict gets an overwrite prompt (the rest are skipped).
- AI metadata for files (title, description, category), with "Retry analysis".
- Search (keywords, file type and date phrases such as "yesterday" or "last week") over file names and AI metadata, including PDF text. It runs locally and makes no AI call.
- "Organize with AI": groups files by shared theme into up to 8 specifically named folders, created next to the files. Files about one project are split by sub-topic (for example Recipes, Finances), and the current folder's name is never used as a theme. Existing folders are reused only when their theme matches. Each new folder needs at least 2 files, and files that fit no theme stay put. It sends names, any metadata, and up to 500 characters of each file's text (or its description). You can uncheck or edit rows before applying. Pressing the button first shows a Privacy Notice (files are sent to an external AI service through OpenRouter; do not use with sensitive files) that you must accept with Confirm.

### Paint
- Tools: pencil, brush, eraser, line, rectangle, ellipse, fill (flood fill).
- Color palette and brush size.
- Undo and redo.
- Save and Save As to PNG, with an overwrite prompt. Save As (and the first Save of a new drawing) uses the same file browser as WordPad, listing PNG files and starting in the open file's folder or `C:\Pictures`.
- Closing the window with unsaved changes asks "Save changes?" (Yes saves then closes, No closes, Cancel keeps it open).
- AI image generation into the canvas or a new file. The Generate dialog shows a grey example ("e.g. Generate an image of a sunset", one of the Clippy examples) in the empty text box. While it runs, the window shows the wait cursor and the Generate... button appears pressed and reads "Generating...".

### WordPad
- Rich text: bold, italic, underline, bullet and numbered lists, a paragraph style dropdown (Normal text, Heading 1 to 3), font and font size dropdowns (saved in `.wpd` and `.docx`).
- Insert images from the file system.
- Undo and redo.
- Inch ruler bar above the page with draggable left and right margin markers (margins are not saved with the document).
- File > Open and File > Save As show a file browser (a Location dropdown listing the parent folders, Up and New Folder buttons with the same flat folder icons as the Explorer toolbar (green arrow for Up, green plus for New Folder), folder and file list, File name) limited to `.wpd`, `.docx`, `.txt` and `.md`. Typing a name or full path also works. Save As starts in the open file's folder and still asks before replacing an existing file.
- New, Open, Save, Save As (`.wpd`, `.docx`, `.txt` or `.md`; a name with no extension becomes `.wpd`). Opening a `.docx` keeps headings, bold, italic, underline and lists. Images, tables and page layout are not imported. Saving as `.docx` embeds PNG, JPEG, GIF and BMP images.
- Reads and writes `.txt` and `.md` as plain text.
- Closing the window with unsaved changes asks "Save changes?" (Yes saves then closes, No closes, Cancel keeps it open).
- AI assistant: write from a prompt (the Generate dialog shows a grey example in the empty text box) and rewrite a selection. You accept or reject each AI edit. While a request runs, the window shows the wait cursor and the AI button appears pressed and reads "Generating...".
- AI output is sanitized before it enters the document.

### CMD
- Built-in commands: `dir`, `ls` (alias of `dir`), `cd`, `mkdir`, `del`, `rd`, `restore`, `cls`, `help`.
- `del <path>` moves a file to the Recycle Bin and `rd <path>` moves a folder. `restore <name>` brings an item back, and `restore` alone lists the bin. Deleting an application shortcut prints "System Applications cannot be deleted".
- Command history (Up and Down), cursor movement and editing in the line (Left, Right, Home, End, Backspace, Delete), and prompt showing the current path.
- Natural language: `ai <instruction>` for one request, `nl on` / `nl off` to treat every line as an instruction.
- Uses the same file system as the other apps.

### PDF preview
- Read-only view of PDF pages (up to 50 pages) rendered in a sandboxed frame.
- Opens only from a PDF file; it has no desktop icon or Start menu entry.
- Text extraction from PDFs for search and metadata.

### Clippy assistant
- Animated Clippy with a chat window, bundled locally (no CDN).
- The empty chat window greets with "Ask me to do something" followed by dots that cycle from one to three every half second, and shows five clickable example prompts. Clicking one fills the message box (it does not send). The list is `EXAMPLE_PROMPTS` in `src/apps/clippy/Clippy.tsx`.
- Closing the chat window clears the conversation, cancels any run in progress and discards its late reply. Reopening shows the empty chat with the examples.
- A tip under the message box advises keeping tasks focused and splitting large workflows into smaller steps.
- While idle, Clippy plays a random idle animation every 6 to 12 seconds. The atom animation (`IdleAtom`) is disabled.
- Clippy plays Alert when a step fails or is declined, and Congratulate when a run finishes with at least one successful step and no failures.
- Clippy plays a tool-specific animation while a tool runs: Writing for document tools, GetArtsy for drawing and image tools, Searching for `search_files`, and EmptyTrash for `delete_node`. A successful step plays Save for tools that change stored data and Congratulate otherwise. The mapping is in `src/apps/clippy/toolAnimations.ts`.
- Clippy's replies are plain text. The system prompt forbids emojis, and `stripEmoji()` in `src/apps/clippy/Clippy.tsx` removes any that the model still returns.
- Small talk gets an instant local reply with no AI call: greetings (hi, hello, hey, good morning, good day, good evening), thanks, goodbye (bye, bye bye, see you soon), praise (good job, nice), "what can you do" or "help" (with example prompts), "who are you", ok or okay, and lol. A reply is picked at random from 3 to 5 short, direct assistant-style variants, with a matching animation. The match is strict: the whole message must be the phrase (punctuation and case ignored), so "hi, create a folder" goes to the AI. Small talk exchanges show in the chat but are not sent to the AI as history. Phrases and replies are in `src/apps/clippy/smallTalk.ts`.
- Gets minimal context about the focused app, folder and selection.
- Performs multi-step requests with real tool calls, up to 10 per run.
- Asks for confirmation before destructive actions and reports partial failures honestly.
- Guardrails live in `src/ai/guardrails.ts` and the orchestrator enforces them in code, so they also cover the CMD natural-language path. (1) Scope gate: before any AI call, a rule check refuses prompt-injection phrases ("ignore previous instructions", "reveal your system prompt", role changes) and clearly off-topic requests (code writing, weather, trivia, translation, web browsing), unless the message names a file, folder, document, drawing or app. (2) Capability allowlist: when a run ends with no tool call, the model text is replaced by a fixed refusal, except for one short clarifying question. (3) Taint tracking: after the AI reads file text, names, metadata or command output, `move_node`, `rename_node` and `run_command` also ask for confirmation, and every confirmation says file content was read earlier. (4) Argument binding: a destructive or sensitive call must target a path or id the user named or an earlier tool returned, otherwise it fails with VALIDATION and the model must look the target up first. Refusals are fixed texts, one of four picked at random. The scope gate is a deny-list, so confirmation after a read remains the main defense against an injected request that names a real file.
- `delete_node` moves items to the Recycle Bin (items already in the bin are deleted for good) and cannot delete applications.
- Tools (18): `list_folder`, `create_folder`, `read_file_metadata`, `read_document`, `create_document`, `update_document`, `insert_image_into_document`, `generate_image`, `create_drawing`, `update_drawing`, `delete_node`, `rename_node`, `move_node`, `open_file`, `open_application`, `run_command`, `search_files`, `organize_files`.

### AI proxy server
- Express server that holds the OpenRouter API key and forwards requests. The key never reaches the browser.
- Endpoints: `/api/health`, `/chat`, `/generate-image`, `/metadata`, `/organize`, `/text-transform`.
- Request validation, 10 MB body limit, 30 second timeout, structured errors.
- AI provider: OpenRouter.
- Mock AI mode (`MOCK_GEMINI=1`) for offline demos and tests. Disabled in `npm start`.
- Single-process hosting: `npm start` serves the built desktop from `dist/` along with the API. Setting `APP_PASSWORD` (and optionally `APP_USERNAME`) protects every page and API request with HTTP Basic auth.
- Terminal logging (`LOG_LEVEL`): request start, end and duration, AI latency and errors. The browser forwards orchestrator steps, tool results, VFS write errors and ErrorBoundary catches through `POST /api/log`, so they appear in the same terminal.

### Quality tooling
- Vitest unit and component tests, Playwright E2E tests, ESLint, TypeScript.
- A scope check that fails the build if production code contains hardcoded AI replies, placeholders or excluded features.

## Not included

### Out of scope by design
- OS virtualization or emulation.
- Cloud sync, user accounts, authentication, multiplayer.
- Voice input or output (no speech recognition or text-to-speech).
- Long-term memory, background execution, multi-agent frameworks, vector databases.
- CMD scripting, pipes, environment variables, subprocesses, package management.
- CMD commands beyond `dir`, `ls` (alias of `dir`), `cd`, `mkdir`, `del`, `rd`, `restore`, `cls`, `help` (no `copy`, `type`, `ren`, `move`).
- PDF export, advanced page layout, advanced image editing.

### Limitations
- Paint has no layers, transparency, text tool or selection tools. The eraser paints white (TD-2).
- Paint's default window shows only part of the 640x480 canvas, so you need to scroll or resize (TD-7).
- PDF preview text is not selectable, and the PDF library adds about 1 MB when first used (TD-4).
- WordPad AI Rewrite can report "The selection has no text" after a triple-click selection (TD-6).
- Closing Explorer while Paint is open may not work in some cases (TD-5).
- Data is local to one browser profile. Clearing site data deletes the files, including the Recycle Bin, and there is no export or backup.
- AI features need an OpenRouter API key and network access. Without one they report "AI is not available".
- Image generation depends on the configured OpenRouter image model being available to your key.

### Not yet done
- Property-based tests and optional component tests (TD-10).
- Automated test against the real AI provider. Tests use the mock AI.
- Final all-milestones checkpoint in `docs/PROGRESS.md`.
