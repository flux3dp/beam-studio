export interface IChangeLog {
  CHANGES_EN: IChangeLogContent;
  CHANGES_TW: IChangeLogContent;
}

/**
 * One change. The web build shows the desktop app's list, so a change that only concerns the desktop
 * app by its nature (installers, OS integration, the bundled backend) is marked and left out there.
 */
export type ChangeLogEntry = string | { desktopOnly: true; text: string };

interface IChangeLogContent {
  added: ChangeLogEntry[];
  changed: ChangeLogEntry[];
  fixed: ChangeLogEntry[];
}
