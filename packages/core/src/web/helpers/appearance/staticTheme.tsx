import React from 'react';

import { ConfigProvider } from 'antd';

import { useAppearanceStore } from '@core/app/stores/appearanceStore';

import { getStaticAntdTheme } from './antdTheme';

/** Follows the appearance live, so an open notification changes with the app */
export const StaticAppearanceTheme = ({ children }: { children: React.ReactNode }): React.JSX.Element => {
  const effective = useAppearanceStore((state) => state.effective);

  return <ConfigProvider theme={getStaticAntdTheme(effective)}>{children}</ConfigProvider>;
};

/**
 * Popup roots outside the React tree: antd's static methods (notification.info in Generators) render in their
 * own root, which the router's ConfigProvider does not reach. Only called with the development setting on, so
 * those popups look as they do today otherwise.
 */
export const enableStaticAppearanceTheme = (): void => {
  ConfigProvider.config({ holderRender: (children) => <StaticAppearanceTheme>{children}</StaticAppearanceTheme> });
};
