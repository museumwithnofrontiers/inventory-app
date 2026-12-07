import { describe, expect, it } from 'vitest';
import { pictureVariants } from '../../src/utils/per-language-pictures.js';

const row = (lang: string, path: string) => ({ lang, path, caption: '' });

/** M4 (pass 10): one image per file of a picture's language rows. */
describe('pictureVariants', () => {
  it('keeps one image with no language when every language row has the same file', () => {
    const variants = pictureVariants([
      row('de', 'trails/iam/it/1/titles/1.jpg'),
      row('en', 'trails/iam/it/1/titles/1.jpg'),
      row('fr', ' Trails/IAM/it/1/titles/1.jpg '),
    ]);
    expect(variants).toHaveLength(1);
    expect(variants[0]).toMatchObject({
      path: 'trails/iam/it/1/titles/1.jpg',
      lang: null,
      sharedBy: [],
    });
    expect(variants[0]!.rows).toHaveLength(3);
  });

  it('makes one image per language when each language has its own file, in the rows order', () => {
    const variants = pictureVariants([
      row('de', 'trails/iam/it/1/covers/de/1.jpg'),
      row('en', 'trails/iam/it/1/covers/en/1.jpg'),
      row('it', 'trails/iam/it/1/covers/it/1.jpg'),
    ]);
    expect(variants.map((v) => [v.lang, v.path])).toEqual([
      ['de', 'trails/iam/it/1/covers/de/1.jpg'],
      ['en', 'trails/iam/it/1/covers/en/1.jpg'],
      ['it', 'trails/iam/it/1/covers/it/1.jpg'],
    ]);
  });

  it('gives a file several languages share, but not all, the first of them and names the others', () => {
    const variants = pictureVariants([
      row('en', 'a/en.jpg'),
      row('es', 'a/shared.jpg'),
      row('pt', 'a/shared.jpg'),
    ]);
    expect(variants.map((v) => [v.lang, v.sharedBy])).toEqual([
      ['en', []],
      ['es', ['pt']],
    ]);
  });

  it('skips rows without a file', () => {
    expect(pictureVariants([row('en', ''), row('fr', '  ')])).toEqual([]);
  });
});
