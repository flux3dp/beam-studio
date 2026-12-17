import '@ant-design/v5-patch-for-react-19';

import React, { useEffect } from 'react';

import { StyleProvider } from '@ant-design/cssinjs';
import { QueryClientProvider } from '@tanstack/react-query';
import { ConfigProvider, message } from 'antd';
import daDK from 'antd/locale/da_DK';
import deDE from 'antd/locale/de_DE';
import elGR from 'antd/locale/el_GR';
import enUS from 'antd/locale/en_US';
import fiFI from 'antd/locale/fi_FI';
import frFR from 'antd/locale/fr_FR';
import idID from 'antd/locale/id_ID';
import itIT from 'antd/locale/it_IT';
import jaJP from 'antd/locale/ja_JP';
import koKR from 'antd/locale/ko_KR';
import msMY from 'antd/locale/ms_MY';
import nbNO from 'antd/locale/nb_NO';
import nlBE from 'antd/locale/nl_BE';
import nlNL from 'antd/locale/nl_NL';
import plPL from 'antd/locale/pl_PL';
import svSE from 'antd/locale/sv_SE';
import thTH from 'antd/locale/th_TH';
import viVN from 'antd/locale/vi_VN';
import zhTW from 'antd/locale/zh_TW';
import { createRoot } from 'react-dom/client';
import { ErrorBoundary } from 'react-error-boundary';
import { HashRouter, Route, Routes } from 'react-router';

import AlertsAndProgress from '@core/app/components/dialogs/AlertAndProgress';
import Dialog from '@core/app/components/dialogs/Dialog';
import { TabConstants } from '@core/app/constants/ipcEvents';
import { AlertProgressContextProvider } from '@core/app/contexts/AlertProgressContext';
import { DialogContextProvider } from '@core/app/contexts/DialogContext';
import Beambox from '@core/app/pages/Beambox';
import Error from '@core/app/pages/Error';
import FacebookOAuth from '@core/app/pages/FacebookOAuth';
import FluxIdLogin from '@core/app/pages/FluxIdLogin';
import GoogleOAuth from '@core/app/pages/GoogleOAuth';
import Home from '@core/app/pages/Home';
import ConnectBeamGo from '@core/app/pages/InitializeMachine/ConnectBeamGo';
import ConnectEthernet from '@core/app/pages/InitializeMachine/ConnectEthernet';
import ConnectMachineIp from '@core/app/pages/InitializeMachine/ConnectMachineIp';
import ConnectUsb from '@core/app/pages/InitializeMachine/ConnectUsb';
import ConnectWiFi from '@core/app/pages/InitializeMachine/ConnectWiFi';
import ConnectWired from '@core/app/pages/InitializeMachine/ConnectWired';
import InitCameraCalibration from '@core/app/pages/InitializeMachine/Promark/InitCameraCalibration';
import PromarkSettings from '@core/app/pages/InitializeMachine/Promark/PromarkSettings';
import SelectPromarkLaserSource from '@core/app/pages/InitializeMachine/Promark/SelectPromarkLaserSource';
import SelectConnectionType from '@core/app/pages/InitializeMachine/SelectConnectionType';
import SelectMachineModel from '@core/app/pages/InitializeMachine/SelectMachineModel';
import Machines from '@core/app/pages/Machines';
import Welcome from '@core/app/pages/Welcome';
import { useAppearanceStore } from '@core/app/stores/appearanceStore';
import { initScreenStore } from '@core/app/stores/screenStore';
import { useStorageStore } from '@core/app/stores/storageStore';
import { getRootAntdTheme } from '@core/helpers/appearance/antdTheme';
import initAppearance from '@core/helpers/appearance/initAppearance';
import { getActiveLang } from '@core/helpers/i18n';
import isWeb from '@core/helpers/is-web';
import Logger from '@core/helpers/logger';
import { queryClient } from '@core/helpers/query';
import toHtmlLang from '@core/helpers/toHtmlLang';
import type { StorageKey } from '@core/interfaces/IStorage';

import ErrorBoundaryFallback from './components/ErrorBoundaryFallback';
import { DEFAULT_CONFIG, useSettingStore } from './components/settings/shared/hooks/useSettingStore';
import useAutoConnect from './hooks/useAutoConnect';

const localeMap = {
  da_DK: daDK,
  'de-DE': deDE,
  el_GR: elGR,
  'en-US': enUS,
  fi_FI: fiFI,
  'fr-FR': frFR,
  id_ID: idID,
  'it-IT': itIT,
  'ja-JP': jaJP,
  'ko-KR': koKR,
  ms_MY: msMY,
  nb_NO: nbNO,
  'nl-BE': nlBE,
  'nl-NL': nlNL,
  'pl-PL': plPL,
  sv_SE: svSE,
  th_TH: thTH,
  vi_VN: viVN,
  'zh-TW': zhTW,
};

console.log('Loading language', navigator.language);

const App = (): React.JSX.Element => {
  const [messageApi, contextHolder] = message.useMessage();
  const { getConfig } = useSettingStore();
  const activeLang = useStorageStore((state) => state['active-lang']);
  const effectiveAppearance = useAppearanceStore((state) => state.effective);

  useAutoConnect();

  Object.keys(DEFAULT_CONFIG).forEach((key) => {
    if (key === 'enable-sentry') return;

    getConfig(key as StorageKey);
  });

  // Screen readers and the browser's translate prompt both rely on <html lang>
  useEffect(() => {
    document.documentElement.lang = toHtmlLang(activeLang ?? getActiveLang());
  }, [activeLang]);

  useEffect(() => {
    initScreenStore();
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <ErrorBoundary
        FallbackComponent={ErrorBoundaryFallback}
        onError={(error, info) => {
          // Log errors to Logger utility for debugging
          const logger = Logger('error-boundary', 100);

          logger.append({
            componentStack: info.componentStack,
            message: error.message,
            stack: error.stack,
            timestamp: new Date().toISOString(),
          });

          // Log React 19 context errors specifically for development
          if (error.message.includes('use() called outside provider')) {
            console.error('[Context Error]', error.message, info.componentStack);
          }
        }}
      >
        <AlertProgressContextProvider messageApi={messageApi}>
          <DialogContextProvider>
            <ConfigProvider
              // antd puts a space between two CJK characters in a button (確 定) unless told not to
              button={{ autoInsertSpace: false }}
              locale={(localeMap as any)[navigator.language]}
              // light is the theme of today; the algorithm and colours follow the appearance (helpers/appearance)
              theme={getRootAntdTheme(effectiveAppearance)}
            >
              <StyleProvider hashPriority="low">
                <Dialog />
                <AlertsAndProgress />
                {contextHolder}
                <HashRouter>
                  <Routes>
                    <Route element={<GoogleOAuth />} path="/google-auth" />
                    <Route element={<FacebookOAuth />} path="/fb-auth" />
                    <Route element={<SelectConnectionType />} path="/initialize/connect/select-connection-type" />
                    <Route element={<SelectMachineModel />} path="/initialize/connect/select-machine-model" />
                    <Route element={<ConnectMachineIp />} path="/initialize/connect/connect-machine-ip" />
                    <Route element={<ConnectUsb />} path="/initialize/connect/connect-usb" />
                    <Route element={<ConnectBeamGo />} path="/initialize/connect/beamgo" />
                    <Route element={<ConnectWiFi />} path="/initialize/connect/connect-wi-fi" />
                    <Route element={<ConnectWired />} path="/initialize/connect/connect-wired" />
                    <Route element={<ConnectEthernet />} path="/initialize/connect/connect-ethernet" />
                    <Route element={<FluxIdLogin />} path="/initialize/connect/flux-id-login" />
                    <Route
                      element={<SelectPromarkLaserSource />}
                      path="/initialize/connect/promark/select-laser-source"
                    />
                    <Route element={<PromarkSettings />} path="/initialize/connect/promark-settings" />
                    <Route element={<InitCameraCalibration />} path="/initialize/connect/promark/camera-calibration" />
                    <Route element={<Beambox />} path="/studio/beambox" />
                    {!isWeb() && <Route element={<Machines />} path={TabConstants.machinesPath} />}
                    <Route element={<Welcome />} path="/studio/welcome" />
                    <Route element={<Error />} path="/error/*" />
                    <Route element={<Home />} path="*" />
                  </Routes>
                </HashRouter>
              </StyleProvider>
            </ConfigProvider>
          </DialogContextProvider>
        </AlertProgressContextProvider>
      </ErrorBoundary>
      {/* Useful when debugging React Query */}
      {/* {process.env.NODE_ENV === 'development' && <ReactQueryDevtools initialIsOpen={false} />} */}
    </QueryClientProvider>
  );
};

const router = (container: DocumentFragment | Element): void => {
  // before the first render, so the first frame already has the saved appearance
  initAppearance();
  createRoot(container).render(<App />);
};

export default router;
