import { readdirSync } from 'fs';
import { join } from 'path';
import { pathToFileURL } from 'url';

export class Loader {
  static async load<T>(dir: string, ...args: unknown[]): Promise<T[]> {
    const files = readdirSync(dir).filter(
      (f) => /\.(ts|js)$/.test(f) && !f.endsWith(".d.ts")
    );
    const items: T[] = [];
    for (const file of files) {
      const mod = await import(pathToFileURL(join(dir, file)).href);
      // `import()` of a CommonJS module (e.g. the built dist/ under `node`)
      // wraps `module.exports` in `mod.default`, so the class ends up one
      // level deeper (`mod.default.default`). Under tsx/ESM it is `mod.default`.
      // Unwrap to the actual constructor so decorated default exports load.
      const candidate =
        typeof mod.default === "function"
          ? mod.default
          : typeof mod.default?.default === "function"
            ? mod.default.default
            : undefined;
      if (typeof candidate === "function") {
        items.push(new candidate(...args));
      }
    }
    return items;
  }
}
