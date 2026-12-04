import path from 'node:path';
import { timingSafeEqual } from 'node:crypto';
import express from 'express';
import type { Express, NextFunction, Request, RequestHandler, Response } from 'express';
import { createOpenRouterClientFromEnv } from './openrouter.js';
import type { GeminiClient } from './geminiClient.js';
import { createApiRouter, sendError } from './routes/api.js';
import type { ApiOptions } from './routes/api.js';

import { createLogger } from './logger.js';
import { errorSummary } from '../shared/log.js';
export const BODY_LIMIT = '10mb';
const log = createLogger('server');

/** Logs each request when it arrives and again when the response is finished, with status and duration. */
const requestLogger: RequestHandler = (req, res, next) => {
  // Client log forwarding would drown out everything else, and health polling is only shown at debug level.
  if (req.originalUrl === '/api/log') return next();
  const health = req.originalUrl === '/api/health';
  const started = performance.now();
  const target = `${req.method} ${req.originalUrl}`;
  if (health) log.debug(`-> ${target}`);
  else log.info(`-> ${target}`);
  res.on('finish', () => {
    const fields = { status: res.statusCode, ms: Math.round(performance.now() - started) };
    const msg = `<- ${target}`;
    if (res.statusCode >= 500) log.error(msg, fields);
    else if (res.statusCode >= 400) log.warn(msg, fields);
    else if (health) log.debug(msg, fields);
    else log.info(msg, fields);
  });
  res.on('close', () => {
    if (!res.writableFinished) log.warn(`<- ${target} closed before response`, { ms: Math.round(performance.now() - started) });
  });
  next();
};
export const DEFAULT_PORT = 8787;

export type AppOptions = ApiOptions & {
  /** Extra middleware mounted before /api (used by the mock AI to read x-mock-* headers). */
  middleware?: RequestHandler[];
  /** When set, every request (pages and /api) needs HTTP Basic auth with this password. */
  password?: string;
  /** Basic auth user name. Defaults to "admin". */
  username?: string;
  /** Directory of the built frontend (Vite `dist/`). When set, it is served with an index.html fallback. */
  staticDir?: string;
};

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** HTTP Basic auth gate. Compares in constant time and never logs credentials. */
export function basicAuth(username: string, password: string): RequestHandler {
  return (req, res, next) => {
    const [scheme, encoded] = (req.headers.authorization ?? '').split(' ');
    if (scheme?.toLowerCase() === 'basic' && encoded) {
      const decoded = Buffer.from(encoded, 'base64').toString();
      const i = decoded.indexOf(':');
      if (i >= 0 && safeEqual(decoded.slice(0, i), username) && safeEqual(decoded.slice(i + 1), password)) return next();
    }
    res.set('WWW-Authenticate', 'Basic realm="WinDOS98.ai", charset="UTF-8"').status(401).type('text/plain').send('Authentication required.');
  };
}

/** App factory. The AI client is injected so tests and the mock AI (MOCK_GEMINI=1) can replace it. */
export function createApp(opts: AppOptions): Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(requestLogger);
  if (opts.password) app.use(basicAuth(opts.username || 'admin', opts.password));
  app.use(express.json({ limit: BODY_LIMIT }));
  for (const mw of opts.middleware ?? []) app.use('/api', mw);
  app.use('/api', createApiRouter(opts));

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: { code: 'VALIDATION', message: 'Unknown endpoint.' } });
  });

  if (opts.staticDir) {
    const dir = opts.staticDir;
    app.use(express.static(dir));
    app.use((_req, res) => res.sendFile(path.join(dir, 'index.html')));
  }

  // Body-parser errors (oversize, malformed JSON) and anything unexpected. Never leaks error text.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- Express needs the 4-arg signature
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const type = (err as { type?: string } | null)?.type;
    if (type === 'entity.too.large') return sendError(res, 'TOO_LARGE');
    if (type === 'entity.parse.failed' || type === 'encoding.unsupported' || type === 'charset.unsupported') {
      return sendError(res, 'VALIDATION');
    }
    log.error('Unhandled server error', { error: errorSummary(err) });
    sendError(res, 'AI_FAILED');
  });

  return app;
}

export interface Selection {
  gemini: GeminiClient | null;
  middleware: RequestHandler[];
}

/**
 * Chooses the provider. The mock AI is used only when MOCK_GEMINI=1 and the process was not started with
 * `--production` (the `npm start` script). The mock module is loaded with a dynamic import, so it is never
 * loaded otherwise.
 */
export async function selectGeminiClient(
  env: NodeJS.ProcessEnv = process.env,
  argv: string[] = process.argv,
): Promise<Selection> {
  if (env.MOCK_GEMINI === '1' && !argv.includes('--production')) {
    const mock = await import('./mockGemini.js');
    return { gemini: mock.createMockGeminiClient(), middleware: [mock.mockRequestMiddleware] };
  }
  const client = createOpenRouterClientFromEnv(env);
  return { gemini: client, middleware: [] };
}

export async function startServer(port = Number(process.env.PORT) || DEFAULT_PORT) {
  const { gemini, middleware } = await selectGeminiClient();
  const mocked = process.env.MOCK_GEMINI === '1' && gemini !== null && middleware.length > 0;
  const production = process.argv.includes('--production');
  const password = process.env.APP_PASSWORD || undefined;
  if (production && !password) log.warn('APP_PASSWORD is not set: the app is publicly accessible.');
  const app = createApp({
    gemini,
    middleware,
    password,
    username: process.env.APP_USERNAME,
    staticDir: production ? path.resolve(process.cwd(), 'dist') : undefined,
  });
  return app.listen(port, () => {
    log.info(
      `AI proxy listening on http://localhost:${port} (AI ${gemini ? (mocked ? 'enabled: MOCK_GEMINI' : 'enabled: openrouter') : 'disabled: OPENROUTER_API_KEY not set'})`,
    );
  });
}
// Run only when executed directly (npm run server), not when imported by tests.
const entry = process.argv[1]?.replace(/\\/g, '/');
if (entry && import.meta.url.endsWith(entry.split('/').slice(-2).join('/'))) void startServer();
