import React from 'react';

import { renderHook } from '@testing-library/react';

import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import { DialogContext } from '@core/app/contexts/DialogContext';
import { useDocumentStore } from '@core/app/stores/documentStore';

jest.mock('@core/helpers/layer/layer-config-helper', () => ({}));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({}));
jest.mock('@core/helpers/presets/preset-helper', () => ({}));
jest.mock('@core/helpers/layer-module/layer-module-helper', () => ({}));

import useMaterialPickerShown from './useMaterialPickerShown';

const renderShown = (module: number | undefined, dialogIds: string[] = []) => {
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <DialogContext value={{ dialogComponents: dialogIds.map((id) => ({ component: <div />, id })) }}>
      {children}
    </DialogContext>
  );

  return renderHook(() => useMaterialPickerShown(module as any), { wrapper }).result.current;
};

describe('useMaterialPickerShown', () => {
  test('a laser layer of a supported 2D document gets the material picker', () => {
    useDocumentStore.setState({ workarea: 'fbm1' });
    expect(renderShown(LayerModule.LASER_UNIVERSAL)).toBe(true);
    useDocumentStore.setState({ workarea: 'ado1' });
    expect(renderShown(LayerModule.LASER_10W_DIODE)).toBe(true);
  });

  test('printing, Promark and unsupported documents keep their preset list', () => {
    useDocumentStore.setState({ workarea: 'ado1' });
    expect(renderShown(LayerModule.PRINTER)).toBe(false);
    useDocumentStore.setState({ workarea: 'fpm1' });
    expect(renderShown(LayerModule.LASER_UNIVERSAL)).toBe(false);
    useDocumentStore.setState({ workarea: 'flv1' });
    expect(renderShown(LayerModule.LASER_UNIVERSAL)).toBe(false);
  });

  test('the new-user tutorial keeps the list it points at', () => {
    useDocumentStore.setState({ workarea: 'fbm1' });
    expect(renderShown(LayerModule.LASER_UNIVERSAL, ['NEW_USER_TUTORIAL'])).toBe(false);
    expect(renderShown(LayerModule.LASER_UNIVERSAL, ['some-dialog'])).toBe(true);
  });
});
