/** The machine, the document or the work area changed while the starter was loading */
export class StarterTargetChangedError extends Error {
  constructor() {
    super('The machine or the document changed while the starter was loading');
    this.name = 'StarterTargetChangedError';
  }
}

export const createAbortError = (): DOMException => new DOMException('Starter loading canceled', 'AbortError');

export const isAbortError = (error: unknown): boolean => error instanceof DOMException && error.name === 'AbortError';
