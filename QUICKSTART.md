# Quick Start

## Requirements

- Node.js 20 or newer
- npm

## Run the app

Open two terminals in the project folder.

```
npm install
```

Terminal 1, the AI proxy server (port 8787):

```
npm run server
```

Terminal 2, the desktop (port 5173):

```
npm run dev
```

Open http://localhost:5173.

## Enable the AI (optional)

Without an API key the desktop works, but Clippy and other AI features reply "AI is not available".

The server uses OpenRouter by default and reads `OPENROUTER_API_KEY` from the environment. `npm run server` and `npm start` load `.env` from the project root (Node 20.6 or later), so you can put the variables there. Variables set in the terminal also work and take precedence over `.env`.

PowerShell:

```
$env:OPENROUTER_API_KEY = "your-key"
npm run server
```

macOS / Linux:

```
OPENROUTER_API_KEY=your-key npm run server
```

To try the AI offline with scripted replies, set `MOCK_GEMINI=1` the same way.

## Environment variables
| Variable | Default | Purpose |
| --- | --- | --- |
| `OPENROUTER_API_KEY` | none | OpenRouter key, used when `AI_PROVIDER=openrouter`. |
| `OPENROUTER_TEXT_MODEL` | `deepseek/deepseek-v4-flash` | OpenRouter model for chat, search, metadata and text tasks. |
| `OPENROUTER_IMAGE_MODEL` | `black-forest-labs/flux.2-klein-4b` | OpenRouter model for image generation. |
| `OPENROUTER_IMAGE_API` | `images` | `images` calls OpenRouter's image endpoint (FLUX and other image-only models). `chat` uses chat completions with image output. |
| `MOCK_GEMINI` | unset | Set to `1` to use the scripted mock AI (development and tests). Ignored by `npm start`. |
| `PORT` | `8787` | Proxy server port. |
| `LOG_LEVEL` | `info` | Terminal log level: `debug`, `info`, `warn`, `error` or `silent`. |

Logs print in the terminal that runs `npm run server`: each request with status and duration, model call latency and errors, and the browser's AI steps, tool results and caught errors. Prompts are not logged, long tool arguments are cut to 60 characters, and the API key is never logged.

## Production build
```
npm run build
npm start
```
`npm run build` type checks and writes the bundle to `dist/`. `npm start` runs the proxy in production mode (mock disabled).

## Other commands
| Command | What it does |
| --- | --- |
| `npm test` | Docs check, scope check and Vitest unit tests |
| `npm run e2e` | Browser tests (stop the running servers first so ports 5173 and 8787 are free) |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript check |
| `npm run build` | Type check and production build into `dist/` |