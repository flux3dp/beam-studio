import alertCaller from '@core/app/actions/alert-caller';
import ObjectPanelController from '@core/app/components/beambox/RightPanel/contexts/ObjectPanelController';
import alertConstants from '@core/app/constants/alert-constants';
import { openMachineSetup } from '@core/app/pages/InitializeMachine/EditorSetup/openMachineSetup';
import { discoverManager } from '@core/helpers/api/discover';
import i18n from '@core/helpers/i18n';
import isWeb from '@core/helpers/is-web';

const webNeedConnectionWrapper = <T>(callback: () => Promise<T> | T): Promise<T> | T => {
  if (isWeb() && !discoverManager.checkConnection()) {
    alertCaller.popUp({
      buttonLabels: [i18n.lang.topbar.menu.add_new_machine],
      buttonType: alertConstants.CUSTOM_CANCEL,
      // the action that asked for a machine ends here; setup opens over the drawing
      callbacks: () => {
        ObjectPanelController.updateActiveKey(null);
        openMachineSetup();
      },
      caption: i18n.lang.alert.oops,
      message: i18n.lang.device_selection.no_device_web,
    });

    return null as T;
  }

  return callback();
};

export default webNeedConnectionWrapper;
