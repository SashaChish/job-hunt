import { existsSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SRC_DIR = fileURLToPath(new URL('..', import.meta.url));
const MODULE = /\.tsx?$/;
const TEST_FILE = /\.test\.tsx?$/;

const CORE_FOLDERS = ['utils', 'domain', 'schemas', 'requests', 'hooks'].map((name) =>
  join(SRC_DIR, 'core', name),
);
const SERVER_FOLDERS = ['db', 'crawl'].map((name) => join(SRC_DIR, 'server', name));

const subfolders = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => join(dir, entry.name));

/* Every feature has its own utils and hooks, so a feature added later is checked too. */
const featureFolders = (): string[] =>
  subfolders(join(SRC_DIR, 'features')).flatMap((feature) =>
    ['utils', 'hooks'].map((name) => join(feature, name)).filter((dir) => existsSync(dir)),
  );

const moduleFolders = (): string[] => [...CORE_FOLDERS, ...SERVER_FOLDERS, ...featureFolders()];

const shown = (path: string): string => `src/${relative(SRC_DIR, path)}`;

describe('module folders', () => {
  it('holds no module file directly in a module folder', () => {
    const flat = moduleFolders().flatMap((dir) =>
      readdirSync(dir, { withFileTypes: true })
        .filter((entry) => entry.isFile() && MODULE.test(entry.name))
        .map(
          (entry) =>
            `${shown(join(dir, entry.name))}: move it to ${shown(join(dir, entry.name.replace(/(\.test)?\.tsx?$/, '')))}/ (index.ts, and <name>.test.ts for its test)`,
        ),
    );
    expect(flat).toEqual([]);
  });

  it('gives every module folder an index.ts or index.tsx', () => {
    const missing = moduleFolders()
      .flatMap(subfolders)
      .filter((dir) => !existsSync(join(dir, 'index.ts')) && !existsSync(join(dir, 'index.tsx')))
      .map((dir) => `${shown(dir)}: add index.ts, which holds the code of the module`);
    expect(missing).toEqual([]);
  });

  it('names every test after its module folder', () => {
    const misnamed = moduleFolders()
      .flatMap(subfolders)
      .flatMap((dir) =>
        readdirSync(dir)
          .filter((file) => TEST_FILE.test(file))
          .filter((file) => file !== `${dir.split('/').pop()}.test.ts`)
          .map((file) => `${shown(join(dir, file))}: rename it to ${dir.split('/').pop()}.test.ts`),
      );
    expect(misnamed).toEqual([]);
  });
});
