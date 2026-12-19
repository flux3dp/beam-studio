import fileSystem from '@core/implementations/fileSystem';

/** Display metadata only. Never open files based on a path from a document. */
export const originalPath = (file: Blob): string | undefined => {
  if (!(file instanceof File)) return undefined;

  try {
    return fileSystem.getPathForFile(file) || file.webkitRelativePath || file.name || undefined;
  } catch {
    // A synthesized File may not have a native handle.
    return file.name || undefined;
  }
};
