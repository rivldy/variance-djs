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
      if (typeof mod.default === "function") {
        items.push(new mod.default(...args));
      }
    }
    return items;
  }
}
