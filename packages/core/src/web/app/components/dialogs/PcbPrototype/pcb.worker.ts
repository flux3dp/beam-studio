import { compile } from './compile';
import type { Project } from './project';

self.onmessage = ({ data }: MessageEvent<Project>) => {
  try {
    self.postMessage({ result: compile(data) });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : 'Could not compute PCB geometry.' });
  }
};
