import progressCaller from '@core/app/actions/progress-caller';
import { withCanvasLocked } from '@core/app/svgedit/canvases/canvasLock';

import importDxf from './importDxf';

// Guard against importing the same paste twice when more than one paste entry
// point fires for a single Ctrl+V (native clipboard path + document paste event).
let importing = false;

/**
 * Heuristic check for DXF text on the clipboard (e.g. produced by AutoCAD's
 * BEAMCOPY / clip.exe). DXF group codes are right-justified, so the file starts
 * with something like "  0\r\nSECTION\r\n".
 */
export const looksLikeDxfText = (text: string): boolean => {
  if (!text) {
    return false;
  }

  const head = text.slice(0, 1024);

  return (
    /(?:^|[\r\n])[ \t]*0+[ \t]*[\r\n]+[ \t]*SECTION[ \t]*[\r\n]/i.test(head) ||
    (/\bSECTION\b/i.test(head) && /\bENTITIES\b/i.test(text) && /\bEOF\b/i.test(text))
  );
};

/**
 * If the given text is DXF, import it. Returns true if an import was handled: artwork was added,
 * or the user cancelled the unit dialog (a choice, not a failed paste).
 */
export const importDxfFromText = async (text: string): Promise<boolean> => {
  if (importing || !looksLikeDxfText(text)) {
    return false;
  }

  importing = true;

  try {
    const result = await withCanvasLocked(() => importDxf(text, { silent: true }));

    return result !== 'failed';
  } catch (error) {
    console.error('Failed to import DXF from clipboard:', error);

    return false;
  } finally {
    importing = false;
    // importDxf opens the "Loading image" progress but relies on its caller to
    // close it (handleFile does). We call importDxf directly, so close it here.
    progressCaller.popById('loading_image');
  }
};
