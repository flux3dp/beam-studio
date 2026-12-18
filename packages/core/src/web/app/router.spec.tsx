import React, { act } from 'react';

import router from './router';

jest.mock('@core/app/components/dialogs/AlertAndProgress', () => () => null);
jest.mock('@core/app/components/dialogs/Dialog', () => {
  const { Button: AntdButton } = jest.requireActual('antd');

  return () => <AntdButton>確定</AntdButton>;
});
jest.mock('@core/app/contexts/AlertProgressContext', () => ({
  AlertProgressContextProvider: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('@core/app/contexts/DialogContext', () => ({
  DialogContextProvider: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('@core/app/pages/Beambox', () => () => null);
jest.mock('@core/app/pages/Error', () => () => null);
jest.mock('@core/app/pages/FacebookOAuth', () => () => null);
jest.mock('@core/app/pages/FluxIdLogin', () => () => null);
jest.mock('@core/app/pages/GoogleOAuth', () => () => null);
jest.mock('@core/app/pages/Home', () => () => null);
jest.mock('@core/app/pages/InitializeMachine/ConnectBeamGo', () => () => null);
jest.mock('@core/app/pages/InitializeMachine/ConnectEthernet', () => () => null);
jest.mock('@core/app/pages/InitializeMachine/ConnectMachineIp', () => () => null);
jest.mock('@core/app/pages/InitializeMachine/ConnectUsb', () => () => null);
jest.mock('@core/app/pages/InitializeMachine/ConnectWiFi', () => () => null);
jest.mock('@core/app/pages/InitializeMachine/ConnectWired', () => () => null);
jest.mock('@core/app/pages/InitializeMachine/Promark/InitCameraCalibration', () => () => null);
jest.mock('@core/app/pages/InitializeMachine/Promark/PromarkSettings', () => () => null);
jest.mock('@core/app/pages/InitializeMachine/Promark/SelectPromarkLaserSource', () => () => null);
jest.mock('@core/app/pages/InitializeMachine/SelectConnectionType', () => () => null);
jest.mock('@core/app/pages/InitializeMachine/SelectMachineModel', () => () => null);
jest.mock('@core/app/pages/Machines', () => () => null);
jest.mock('@core/app/pages/Welcome', () => () => null);
jest.mock('@core/app/stores/screenStore', () => ({
  antdScreenTokens: {},
  initScreenStore: jest.fn(),
}));
jest.mock('@core/helpers/logger', () => () => ({ append: jest.fn() }));
jest.mock('@core/helpers/query', () => {
  const { QueryClient } = jest.requireActual('@tanstack/react-query');

  return { queryClient: new QueryClient() };
});
jest.mock('./components/settings/shared/hooks/useSettingStore', () => ({
  DEFAULT_CONFIG: {},
  useSettingStore: () => ({ getConfig: jest.fn() }),
}));
jest.mock('./hooks/useAutoConnect', () => jest.fn());

describe('test router', () => {
  it('should not insert a space between two CJK characters in buttons', async () => {
    const container = document.createElement('div');

    document.body.appendChild(container);
    await act(async () => router(container));

    const button = container.querySelector('button');

    expect(button).not.toBeNull();
    expect(button!.textContent).toBe('確定');
  });
});
