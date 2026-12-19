export type Path = 'appData' | 'documents' | 'userData';

export type CustomFile = File & {
  // Self defined property, check apps/app/src/implementations/dialog.ts getFileFromDialog
  path?: string;
};

export interface IFileSystem {
  delete(path: string): void;
  exists(path: string): boolean;
  /** Desktop only. Encode an absolute native path for fetch without changing its Save target. */
  getFileURL?(filePath: string): string;
  getPath(path: Path): string;
  getPathForFile(file: CustomFile): string | undefined;
  isDirectory(input: string): boolean;
  isFile(input: string): boolean;
  join(...paths: string[]): string;
  mkdir(path: string, isRecursive: boolean): Promise<string | undefined>;
  /** Open a folder in the system file manager; resolves false when it is missing or cannot be opened. */
  openFolder(path: string): Promise<boolean>;
  readdirSync(path: string): string[];
  readFile(filePath: string, encoding?: BufferEncoding): Buffer | string;
  /** Read an image next to an explicitly opened desktop SVG. Browsers have no sibling-file access. */
  readSvgImage?(file: File, href: string, maxBytes: number): Promise<Uint8Array<ArrayBuffer>>;
  statSync(filePath: string): { birthtime?: string; mtime: string; size: number };
  writeFile(filePath: string, data: Buffer | string): Promise<void>;
  writeStream(path: string, flags: string, data?: Buffer[]): void;
}
