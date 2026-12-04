import { execFile } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import { promisify } from 'node:util';

import type { Plugin } from 'vite';

const run = promisify(execFile);

export type AsepriteExportOptions = {
  /** Repo root: holds art/ and tools/aseprite/. */
  repoRoot: string;
  /** Where export.sh writes character <id>.png + <id>.json. */
  spritesDir: string;
  /** Where export-court.sh writes the court pieces. */
  courtDir: string;
  /** Where export-hud.sh writes the HUD art (the pixel font). */
  hudDir: string;
  /** Where export-ui.sh writes the menu frames (PNG only). */
  uiDir: string;
};

/** One folder of .aseprite sources, the script that exports them and where exports land. */
type ArtSet = {
  artDir: string;
  script: string;
  exportsDir: string;
  /** Extension of the export checked for staleness (default json). */
  exportExt?: string;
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
 * Dev only (PLAN A4): re-exports a character, court piece, HUD art or menu frame when its .aseprite file is saved,
 * and exports stale ones on startup. Vite then sees the new PNG/JSON and reloads the page.
 */
export function asepriteExport({
  repoRoot,
  spritesDir,
  courtDir,
  hudDir,
  uiDir,
}: AsepriteExportOptions): Plugin {
  const tools = join(repoRoot, 'tools', 'aseprite');
  const sets: ArtSet[] = [
    {
      artDir: join(repoRoot, 'art', 'characters'),
      script: join(tools, 'export.sh'),
      exportsDir: spritesDir,
    },
    {
      artDir: join(repoRoot, 'art', 'court'),
      script: join(tools, 'export-court.sh'),
      exportsDir: courtDir,
    },
    {
      artDir: join(repoRoot, 'art', 'hud'),
      script: join(tools, 'export-hud.sh'),
      exportsDir: hudDir,
    },
    {
      artDir: join(repoRoot, 'art', 'ui'),
      script: join(tools, 'export-ui.sh'),
      exportsDir: uiDir,
      exportExt: 'png',
    },
  ];
  // One export at a time; Aseprite fires several change events per save.
  let queue = Promise.resolve();
  const pending = new Set<string>();

  return {
    name: 'zodiac:aseprite-export',
    apply: 'serve',
    configureServer(server) {
      const log = server.config.logger;
      const exportFile = (set: ArtSet, id: string): void => {
        const key = `${set.artDir}/${id}`;
        if (pending.has(key)) return;
        pending.add(key);
        queue = queue.then(async () => {
          pending.delete(key);
          try {
            await run(set.script, [id]);
            log.info(`[aseprite] exported ${id}`, { timestamp: true });
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            log.error(`[aseprite] export of ${id} failed: ${message}`, { timestamp: true });
          }
        });
      };

      for (const set of sets) {
        if (!existsSync(set.artDir)) continue;
        for (const file of readdirSync(set.artDir)) {
          const id = characterIdFromPath(file);
          const sourceMtime = mtimeMs(join(set.artDir, file));
          if (id && sourceMtime !== null) {
            if (
              isExportStale(
                sourceMtime,
                mtimeMs(join(set.exportsDir, `${id}.${set.exportExt ?? 'json'}`)),
              )
            ) {
              exportFile(set, id);
            }
          }
        }
        server.watcher.add(set.artDir);
      }

      const onFile = (path: string): void => {
        const set = sets.find((s) => path.startsWith(s.artDir));
        const id = set ? characterIdFromPath(path) : null;
        if (set && id) exportFile(set, id);
      };
      server.watcher.on('change', onFile);
      server.watcher.on('add', onFile);
    },
  };
}
