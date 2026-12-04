// @vitest-environment node
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from './index.js';

const basic = (u: string, p: string) => `Basic ${Buffer.from(`${u}:${p}`).toString('base64')}`;

describe('password protection and static hosting', () => {
  const dir = mkdtempSync(join(tmpdir(), 'dist-'));
  writeFileSync(join(dir, 'index.html'), '<title>desktop</title>');
  const app = createApp({ gemini: null, password: 's3cret', username: 'me', staticDir: dir });

  it('rejects requests without or with wrong credentials', async () => {
    const none = await request(app).get('/');
    expect(none.status).toBe(401);
    expect(none.headers['www-authenticate']).toContain('Basic');
    expect((await request(app).get('/api/health').set('Authorization', basic('me', 'nope'))).status).toBe(401);
    expect((await request(app).get('/').set('Authorization', basic('other', 's3cret'))).status).toBe(401);
  });

  it('serves the frontend and API with correct credentials, with an index.html fallback', async () => {
    const auth = basic('me', 's3cret');
    expect((await request(app).get('/').set('Authorization', auth)).text).toContain('desktop');
    expect((await request(app).get('/some/route').set('Authorization', auth)).text).toContain('desktop');
    expect((await request(app).get('/api/health').set('Authorization', auth)).body).toEqual({ ok: true, ai: false });
    expect((await request(app).get('/api/nope').set('Authorization', auth)).status).toBe(404);
  });

  it('allows a password containing a colon and defaults the user name to admin', async () => {
    const a = createApp({ gemini: null, password: 'a:b' });
    expect((await request(a).get('/api/health').set('Authorization', basic('admin', 'a:b'))).status).toBe(200);
  });

  it('does not require auth when no password is set', async () => {
    expect((await request(createApp({ gemini: null })).get('/api/health')).status).toBe(200);
  });
});