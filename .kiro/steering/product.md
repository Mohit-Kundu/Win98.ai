# Product

WinDOS98.ai is a Windows 98 desktop that runs in the browser. Clippy, an AI assistant, can use the apps for the user.

- Apps: File Explorer, Paint, WordPad, Command Prompt, PDF viewer, Recycle Bin. All share one virtual `C:\` drive stored in the browser.
- The desktop must work without an AI key. AI features are optional and go through the local server proxy.
- Keep the authentic Windows 98 look and behavior. Use `98.css` and `react-old-icons`. Do not add modern styling.
- AI file changes (for example Organize with AI) must show a preview the user approves before anything moves.
- Warn users before files are sent to an external AI service. Never send more file content than the feature needs.
- Applications in `C:\Program Files` cannot be deleted, renamed or moved.
