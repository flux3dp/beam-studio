import type { CanvasMode } from '@core/app/constants/canvasMode';
import type { SelectedDeviceRef } from '@core/helpers/menubar/machineMenuOrder';

export interface Tab {
  hasUnsavedChanges?: boolean;
  id: number;
  isCloud: boolean;
  isLoading: boolean;
  isPreviewMode: boolean;
  isWelcomeTab: boolean;
  /** Present only on the Machines page. Reflects the document that most recently opened it. */
  machines?: { selected: SelectedDeviceRef };
  mode?: CanvasMode;
  title: string;
}

export default Tab;
