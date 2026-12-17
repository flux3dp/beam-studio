import React, { memo } from 'react';

import type { TabPaneProps } from 'antd';
import { Button, ConfigProvider, Flex, Tabs, Tooltip } from 'antd';

import ImageEditPanelIcons from '@core/app/icons/image-edit-panel/ImageEditPanelIcons';
import BackButton from '@core/app/widgets/FullWindowPanel/BackButton';
import Footer from '@core/app/widgets/FullWindowPanel/Footer';
import Header from '@core/app/widgets/FullWindowPanel/Header';
import FullWindowPanelSider from '@core/app/widgets/FullWindowPanel/Sider';
import useI18n from '@core/helpers/useI18n';

import ShapeMaskIcon from '../../shapeMask/ShapeMaskIcon';
import { useImageEditPanelStore } from '../../store';

import CornerRadius from './CornerRadius';
import Eraser from './Eraser';
import styles from './index.module.scss';
import MagicWand from './MagicWand';

export type Mode = 'cornerRadius' | 'eraser' | 'magicWand';

interface Props {
  handleComplete: () => void;
  image?: SVGElement;
  mode: Mode;
  onClose: () => void;
  setMode: (mode: Mode) => void;
}

interface Tab extends Omit<TabPaneProps, 'tab'> {
  key: string;
  label: React.ReactNode;
}

function Sider({ handleComplete, image, mode, onClose, setMode }: Props): React.JSX.Element {
  const { buttons: langButtons, global: langGlobal, image_edit_panel: lang } = useI18n();
  const previewing = useImageEditPanelStore((state) => Boolean(state.wandPreview));

  const handleModeChange = (next: string) => {
    if (previewing) useImageEditPanelStore.getState().setWandPreview(null);

    setMode(next as Mode);
  };

  const tabItems: Tab[] = [
    {
      children: <Eraser onClose={onClose} />,
      icon: (
        <Tooltip title={lang.eraser.title}>
          <span aria-label={lang.eraser.title}>
            <ImageEditPanelIcons.Eraser className={styles.icon} />
          </span>
        </Tooltip>
      ),
      key: 'eraser',
      label: '',
    },
    {
      children: <MagicWand />,
      icon: (
        <Tooltip title={lang.magic_wand.title}>
          <span aria-label={lang.magic_wand.title}>
            <ImageEditPanelIcons.MagicWand className={styles.icon} />
          </span>
        </Tooltip>
      ),
      key: 'magicWand',
      label: '',
    },
    {
      children: <CornerRadius image={image} />,
      icon: (
        <Tooltip title={lang.shape_mask.title}>
          <span aria-label={lang.shape_mask.title}>
            <ShapeMaskIcon className={styles.icon} />
          </span>
        </Tooltip>
      ),
      key: 'cornerRadius',
      label: '',
    },
  ];

  return (
    <ConfigProvider theme={{ components: { InputNumber: { controlWidth: 80 } } }}>
      <FullWindowPanelSider className={styles.sider}>
        <Flex className={styles['h-100']} justify="space-between" vertical>
          <div className={styles.tools}>
            <BackButton className={styles.back} onClose={onClose}>
              {langButtons.back_to_beam_studio}
            </BackButton>
            <Header className={styles.header} icon={<ImageEditPanelIcons.EditImage />} title={lang.title} />
            <Tabs activeKey={mode} centered items={tabItems} onChange={handleModeChange} size="large" />
          </div>
          <Footer className={styles.footer}>
            <Button disabled={previewing} key="ok" onClick={handleComplete} type="primary">
              {langGlobal.ok}
            </Button>
          </Footer>
        </Flex>
      </FullWindowPanelSider>
    </ConfigProvider>
  );
}

const MemorizedSider = memo(Sider);

export default MemorizedSider;
