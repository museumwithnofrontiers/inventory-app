import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

describe('project-cleanup order', () => {
  it('waits for the Explore monuments and pictures, which give the Explore project its items', () => {
    const testDir = dirname(fileURLToPath(import.meta.url));
    const source = readFileSync(join(testDir, '..', '..', 'src', 'cli', 'import.ts'), 'utf-8');
    const block = /key: 'project-cleanup',[\s\S]*?dependencies: \[([^\]]*)\]/.exec(source);
    expect(block).not.toBeNull();
    const dependencies = [...(block?.[1] ?? '').matchAll(/'([^']+)'/g)].map((m) => m[1]);
    expect(dependencies).toEqual(
      expect.arrayContaining(['explore-monument', 'explore-monument-picture'])
    );
  });
});
