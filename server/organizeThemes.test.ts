import { describe, expect, it } from 'vitest';
import { OrganizeModelResponseSchema, organizePrompt, restoreIds, shortenIds, themesToMoves } from './prompts.js';

describe('organize themes', () => {
  it('maps themes to destinations, using a reused folder path when given', () => {
    const res = OrganizeModelResponseSchema.parse({
      themes: [{ name: 'Tax 2024' }, { name: 'Trips', folder: 'C:\\My Documents\\Trips' }],
      moves: [
        { fileId: 'a', theme: 'tax 2024' },
        { fileId: 'b', theme: 'Trips' },
        { fileId: 'c', theme: 'Unknown' },
      ],
    });
    expect(themesToMoves(res)).toEqual({
      moves: [
        { fileId: 'a', destination: 'Tax 2024' },
        { fileId: 'b', destination: 'C:\\My Documents\\Trips' },
      ],
    });
  });

  it('sends short ids and maps them back, dropping unknown ones', () => {
    const { req, back } = shortenIds({ files: [{ id: 'long-uuid-a', name: 'a.txt', type: 'txt' }, { id: 'long-uuid-b', name: 'b.txt', type: 'txt' }], folders: [] });
    expect(req.files.map((f) => f.id)).toEqual(['1', '2']);
    expect(organizePrompt(req)).not.toContain('long-uuid');
    expect(restoreIds({ moves: [{ fileId: '2', destination: 'X' }, { fileId: '9', destination: 'Y' }] }, back)).toEqual({ moves: [{ fileId: 'long-uuid-b', destination: 'X' }] });
  });

  it('tells the model not to reuse the current folder as a theme', () => {
    const p = organizePrompt({ files: [{ id: '1', name: 'a.txt', type: 'txt' }], folders: [], location: 'C:\\Desktop\\butter_and_bloom_demo' });
    expect(p).toContain('The files are in "C:\\Desktop\\butter_and_bloom_demo"');
    expect(organizePrompt({ files: [{ id: '1', name: 'a.txt', type: 'txt' }], folders: [] })).not.toContain('The files are in');
  });

  it('asks for themes first and does not anchor on a generic folder name', () => {
    const p = organizePrompt({ files: [{ id: '1', name: 'a.txt', type: 'txt', snippet: 'hello' }], folders: ['C:\\My Documents'] });
    expect(p).toContain('"themes"');
    expect(p).toContain('hello');
    expect(p).not.toContain('C:\\My Documents\\Reports');
  });
});
