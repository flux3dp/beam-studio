import { create } from 'zustand';

/** Whether files are being dragged over the work area: none, one file, or several. */
export type FileDragState = 'many' | 'none' | 'one';

export const useFileDragStore = create<{ state: FileDragState }>(() => ({ state: 'none' }));

// dragenter/dragleave fire again for every child element the pointer crosses, so count them and
// only clear when the pointer has really left the container
let depth = 0;

const setState = (state: FileDragState): void => {
  // Repeated dragover events must not re-render the overlay
  if (useFileDragStore.getState().state !== state) useFileDragStore.setState({ state });
};

// Text, URL and canvas-object drags carry no 'Files' type and show nothing
const hasFiles = (e: DragEvent): boolean => Array.from(e.dataTransfer?.types ?? []).includes('Files');

// The number of files is only known for sure on drop; until then items tells it where supported
const getDragState = (e: DragEvent): FileDragState => ((e.dataTransfer?.items?.length ?? 0) > 1 ? 'many' : 'one');

export const handleFileDragEnter = (e: DragEvent): void => {
  if (!hasFiles(e)) return;

  depth += 1;
  setState(getDragState(e));
};

export const handleFileDragOver = (e: DragEvent): void => {
  if (!hasFiles(e) || depth === 0) return;

  setState(getDragState(e));
};

export const handleFileDragLeave = (e: DragEvent): void => {
  if (!hasFiles(e)) return;

  depth = Math.max(0, depth - 1);

  if (depth === 0) setState('none');
};

/** Drop, window blur, dragend and editor unmount: the drag is over whatever state it was in. */
export const clearFileDrag = (): void => {
  depth = 0;
  setState('none');
};
