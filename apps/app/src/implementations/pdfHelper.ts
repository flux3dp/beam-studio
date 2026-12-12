import childProcess from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import util from 'util';

import { getOS } from '@core/helpers/getOS';
import i18n from '@core/helpers/i18n';
import type { PdfHelper } from '@core/interfaces/IPdfHelper';

import fileSystem from './fileSystem';

const execFile = util.promisify(childProcess.execFile);
const processOptions = { timeout: 120_000, windowsHide: true };
const badCpuType = -86; // Darwin EBADARCH, e.g. Intel-only pdf2svg without Rosetta

const convert = async (input: string, output: string) => {
  const platform = getOS();

  if (platform !== 'MacOS' && platform !== 'Windows') {
    return execFile('pdf2svg', [input, output], processOptions);
  }

  const resources = localStorage.getItem('dev-pdf2svg') ? window.process.cwd() : window.process.resourcesPath;
  const cwd = path.join(resources, 'utils', 'pdf2svg');
  const executable = path.join(cwd, platform === 'Windows' ? 'pdf2svg.exe' : 'pdf2svg');

  try {
    return await execFile(executable, [input, output], { ...processOptions, cwd });
  } catch (error) {
    // Only retry a launch failure. Never reinterpret a rejected document or a timeout.
    if (platform !== 'MacOS' || (error as NodeJS.ErrnoException).errno !== badCpuType) throw error;

    const native = '/opt/homebrew/bin/pdf2svg';
    const cairo = '/opt/homebrew/bin/pdftocairo';

    if (fs.existsSync(native)) return execFile(native, [input, output], processOptions);

    if (fs.existsSync(cairo)) return execFile(cairo, ['-svg', '-f', '1', '-l', '1', input, output], processOptions);

    throw error;
  }
};

const pdfToSvgBlob: PdfHelper['pdfToSvgBlob'] = async (file) => {
  const lang = i18n.lang.beambox.popup.pdf2svg;
  let dir: string | undefined;

  try {
    // Different Electron tabs share the OS temp directory. Never share an input or output filename.
    dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'beam-pdf-'));

    const input = path.join(dir, 'input.pdf');
    const output = path.join(dir, 'output.svg');
    const source = fileSystem.getPathForFile(file);

    if (source) await fs.promises.copyFile(source, input);
    else await fs.promises.writeFile(input, new Uint8Array(await file.arrayBuffer()));

    const { stderr } = await convert(input, output);
    const svg = await fs.promises.readFile(output, 'utf8');

    if (!svg.trim()) throw new Error(stderr || 'Empty SVG');

    // Poppler can warn about recoverable font issues. Normal output is validated by SVG preflight.
    if (stderr) {
      const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');

      if (doc.documentElement.localName !== 'svg' || doc.querySelector('parsererror')) throw new Error(stderr);
    }

    return { blob: new Blob([svg], { type: 'image/svg+xml' }) };
  } catch (error) {
    const failure = error as NodeJS.ErrnoException;

    if (failure.code === 'ENOENT' && failure.syscall === 'spawn pdf2svg') {
      return { errorMessage: lang.error_pdf2svg_not_found };
    }

    return { errorMessage: `${lang.error_when_converting_pdf}\n${failure.message}` };
  } finally {
    if (dir) {
      try {
        await fs.promises.rm(dir, { force: true, maxRetries: 2, recursive: true });
      } catch (error) {
        console.warn('Failed to remove temporary PDF files', error);
      }
    }
  }
};

export const pdfHelper: PdfHelper = { pdfToSvgBlob };
