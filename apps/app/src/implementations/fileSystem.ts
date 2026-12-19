import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

import { app } from '@electron/remote';
import electron from 'electron';
import writeFileAtomic from 'write-file-atomic';

import type { CustomFile, IFileSystem, Path } from '@core/interfaces/IFileSystem';

const fileSystem = {
  delete(path: string): void {
    fs.unlinkSync(path);
  },
  exists(path: string): boolean {
    return fs.existsSync(path);
  },
  getFileURL(filePath: string): string {
    return pathToFileURL(filePath).href;
  },
  getPath(path: Path): string {
    return app.getPath(path);
  },
  getPathForFile(file: CustomFile): string | undefined {
    return file.path || electron.webUtils.getPathForFile(file);
  },
  isDirectory(input: string): boolean {
    return fs.lstatSync(input).isDirectory();
  },
  isFile(input: string): boolean {
    return fs.lstatSync(input).isFile();
  },
  join(...paths: string[]): string {
    return path.join(...paths);
  },
  async mkdir(path: string, isRecursive: boolean): Promise<string | undefined> {
    return fs.mkdirSync(path, { recursive: isRecursive });
  },
  async openFolder(folderPath: string): Promise<boolean> {
    if (!folderPath || !fs.existsSync(folderPath)) return false;

    try {
      // openPath resolves an empty string on success and an error message otherwise
      return (await electron.shell.openPath(folderPath)) === '';
    } catch {
      return false;
    }
  },
  readdirSync(path: string): string[] {
    return fs.readdirSync(path);
  },
  readFile(filePath: string, encoding?: BufferEncoding): Buffer | string {
    return fs.readFileSync(filePath, { encoding });
  },
  async readSvgImage(file: File, href: string, maxBytes: number): Promise<Uint8Array<ArrayBuffer>> {
    const source = fileSystem.getPathForFile(file);

    if (!source || !path.isAbsolute(source) || /^(?:[\\/]{2}|file:\/\/[^/])/i.test(href)) {
      throw new Error('Unknown image base');
    }

    const base = await fs.promises.realpath(path.dirname(source));
    const target = /^file:/i.test(href) ? fileURLToPath(href) : decodeURIComponent(href.split(/[?#]/)[0]);
    const resolved = path.resolve(base, target);
    const within = (name: string) => {
      const relative = path.relative(base, name);

      return relative && !path.isAbsolute(relative) && relative !== '..' && !relative.startsWith('..' + path.sep);
    };

    // Check both the literal path and the target of any symbolic link.
    if (!within(resolved)) throw new Error('Outside SVG directory');

    const real = await fs.promises.realpath(resolved);

    if (!within(real) || !(await fs.promises.stat(real)).isFile()) throw new Error('Invalid image path');

    const handle = await fs.promises.open(real, 'r');

    try {
      const { size } = await handle.stat();

      if (!size || size > maxBytes) throw new Error('Image size');

      const bytes = new Uint8Array(size);
      let offset = 0;

      while (offset < size) {
        const { bytesRead } = await handle.read(bytes, offset, size - offset, offset);

        if (!bytesRead) throw new Error('Incomplete image');

        offset += bytesRead;
      }

      return bytes;
    } finally {
      await handle.close();
    }
  },
  statSync(filePath: string) {
    const res = fs.statSync(filePath);

    return {
      birthtime: res.birthtimeMs > 0 ? res.birthtime.toISOString() : undefined,
      mtime: res.mtime.toISOString(),
      size: res.size,
    };
  },
  async writeFile(filePath: string, data: Buffer | string): Promise<void> {
    await writeFileAtomic(filePath, data);
  },
  writeStream(path: string, flags: string, data?: Buffer[]): void {
    const stream = fs.createWriteStream(path, {
      flags,
    });

    data?.forEach((datum) => stream.write(datum));
    stream.close();
  },
} satisfies IFileSystem;

export default fileSystem;
