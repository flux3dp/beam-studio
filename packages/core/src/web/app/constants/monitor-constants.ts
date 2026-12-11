export enum Mode {
  CAMERA = 'CAMERA',
  FILE = 'FILE',
  FILE_PREVIEW = 'FILE_PREVIEW',
  /** the History tab: this machine's job history; the Job tab's task stays loaded behind it */
  HISTORY = 'HISTORY',
  PREVIEW = 'PREVIEW',
  WORKING = 'WORKING',
}

export enum ItemType {
  FILE = 'FILE',
  FOLDER = 'FOLDER',
}

export default {
  ItemType,
  Mode,
};
