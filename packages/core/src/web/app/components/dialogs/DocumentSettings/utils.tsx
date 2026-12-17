import { addDialogComponent, isIdExist, popDialogById } from '@core/app/actions/dialog-controller';

import { ModuleSettings4C } from './ModuleSettings4C';
import { type Props as PassthroughProps, PassthroughSettings } from './PassthroughSettings';

export const showPassthroughSettings = (props: Omit<PassthroughProps, 'onClose'>) => {
  if (isIdExist('passthrough-settings')) return;

  addDialogComponent(
    'passthrough-settings',
    <PassthroughSettings {...props} onClose={() => popDialogById('passthrough-settings')} />,
  );
};

export const showModuleSettings4C = () => {
  if (isIdExist('module-settings-4c')) return;

  addDialogComponent('module-settings-4c', <ModuleSettings4C onClose={() => popDialogById('module-settings-4c')} />);
};
