# Tech

- Stack: React 19, TypeScript, Vite, Zustand, Dexie (IndexedDB), react-rnd, Tiptap, Fabric, xterm. Backend is a small Express server in `server/`, validated with Zod.
- Commands: `npm run dev` (UI, port 5173), `npm run server` (AI proxy, port 8787), `npm run lint`, `npm run typecheck`, `npm test`, `npm run e2e`.
- Tests use Vitest, Testing Library and fast-check. Put tests next to the source file as `*.test.ts(x)`. Use `*.preservation.test.tsx` for tests that lock in existing behavior.
- Secrets and API keys live in `.env`, never in code or logs. Keep `.env.example` current when adding variables.
- Validate input at the server boundary. Sanitize any HTML rendered from files or AI output (DOMPurify).
- Run `npm run lint` and `npm run typecheck` before calling work done.
