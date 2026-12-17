import { galvoModels } from '@core/app/actions/beambox/constant';
import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { useDocumentStore } from '@core/app/stores/documentStore';
import deviceMaster from '@core/helpers/device-master';

/** The machine the guide is about when nobody names one: the connected machine, else the document's. */
export const resolveConnectionIssueModel = (): WorkAreaModel =>
  deviceMaster.currentDevice?.info.model ?? useDocumentStore.getState().workarea;

/** Promark and BeamGo connect through Swiftray: the Wi-Fi / IP guide does not apply to them. */
export const isConnectionIssueGuideAvailable = (model: WorkAreaModel = resolveConnectionIssueModel()): boolean =>
  !galvoModels.has(model);
