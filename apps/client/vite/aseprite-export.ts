import { execFile } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import { promisify } from 'node:util';

import type { Plugin } from 'vite';

const run = promisify(execFile);

export type AsepriteExportOptions = {
  /** Repo root: holds art/characters and tools/aseprite/export.sh. */
  repoRoot: string;
  /** Where export.sh writes <id>.png + <id>.json. */
  spritesDir: string;
};

/** Character id for an Aseprite source path, or null if it isn't one. */
export function characterIdFromPath(path: string): string | null {
  const name = basename(path);
  return name.endsWith('.aseprite') ? name.slice(0, -'.aseprite'.length) : null;
}

/** True when the export is missing or older than its .aseprite source. */
export function isExportStale(sourceMtimeMs: number, exportMtimeMs: number | null): boolean {
  return exportMtimeMs === null || exportMtimeMs < sourceMtimeMs;
}

const mtimeMs = (path: string): number | null => (existsSync(path) ? statSync(path).mtimeMs : null);

/**
 * Dev only (PLAN A4): re-exports a character when its .aseprite file is saved, and exports
 * stale sheets on startup. Vite then sees the new PNG/JSON and reloads the page.
 */
export function asepriteExport({ repoRoot, spritesDir }: AsepriteExportOptions): Plugin {
  const artDir = join(repoRoot, 'art', 'characters');
  const script = join(repoRoot, 'tools', 'aseprite', 'export.sh');
  // One export at a time; Aseprite fires several change events per save.
  let queue = Promise.resolve();
  const pending = new Set<string>();

  return {
    name: 'zodiac:aseprite-export',
    apply: 'serve',
    configureServer(server) {
      const log = server.config.logger;
      const exportCharacter = (id: string): void => {
        if (pending.has(id)) return;
        pending.add(id);
        queue = queue.then(async () => {
          pending.delete(id);
          try {
            await run(script, [id]);
            log.info(`[aseprite] exported ${id}`, { timestamp: true });
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            log.error(`[aseprite] export of ${id} failed: ${message}`, { timestamp: true });
          }
        });
      };

      if (!existsSync(artDir)) return;
      for (const file of readdirSync(artDir)) {
        const id = characterIdFromPath(file);
        const sourceMtime = mtimeMs(join(artDir, file));
        if (id && sourceMtime !== null) {
          if (isExportStale(sourceMtime, mtimeMs(join(spritesDir, `${id}.json`)))) {
            exportCharacter(id);
          }
        }
      }

      server.watcher.add(artDir);
      const onFile = (path: string): void => {
        const id = path.startsWith(artDir) ? characterIdFromPath(path) : null;
        if (id) exportCharacter(id);
      };
      server.watcher.on('change', onFile);
      server.watcher.on('add', onFile);
    },
  };
}
