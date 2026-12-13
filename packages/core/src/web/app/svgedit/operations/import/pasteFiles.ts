export const pasteFiles = async (files: FileList, handleFile: (file: File) => Promise<void>): Promise<boolean> => {
  // Clipboard access ends with the paste event. Snapshot before the first dialog opens.
  const batch = Array.from(files);

  for (const file of batch) {
    await handleFile(file);
  }

  return batch.length > 0;
};
