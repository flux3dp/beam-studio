import React, { memo, useMemo } from 'react';

import { Button, Flex } from 'antd';
import { pick } from 'remeda';
import { useShallow } from 'zustand/react/shallow';

import ZoomableTopBar, { type UndoRedoConfig } from '@core/app/components/common/ZoomableTopBar';
import TopBarIcons from '@core/app/icons/top-bar/TopBarIcons';
import useI18n from '@core/helpers/useI18n';

import styles from '../../index.module.scss';
import { useStampMakerPanelStore } from '../../store';

interface Props {
  handleReset: () => void;
  handleZoomByScale: (scale: number) => void;
  preview?: { heading: string; size: string };
  zoomScale: number;
}

function UnmemorizedTopBar({ handleReset, handleZoomByScale, preview, zoomScale }: Props): React.JSX.Element {
  const lang = useI18n().global.editing;
  const {
    history: { index, operations },
    redo,
    undo,
  } = useStampMakerPanelStore(useShallow(pick(['history', 'redo', 'undo'])));

  const undoRedoConfig: UndoRedoConfig = useMemo(
    () => ({ onRedo: redo, onUndo: undo, redoable: index < operations.length, undoable: index > 0 }),
    [index, operations.length, redo, undo],
  );

  if (preview) {
    return (
      <Flex align="center" className={styles['top-bar']} gap={8}>
        <Button
          aria-label={lang.undo}
          disabled={!undoRedoConfig.undoable}
          icon={<TopBarIcons.Undo />}
          onClick={undo}
          shape="round"
          title={lang.undo}
        />
        <Button
          aria-label={lang.redo}
          disabled={!undoRedoConfig.redoable}
          icon={<TopBarIcons.Redo />}
          onClick={redo}
          shape="round"
          title={lang.redo}
        />
        <span className={styles.heading}>{preview.heading}</span>
        <span className={styles.dimensions}>{preview.size}</span>
      </Flex>
    );
  }

  return (
    <ZoomableTopBar
      className={styles.editor}
      handleReset={handleReset}
      handleZoomByScale={handleZoomByScale}
      undoRedo={undoRedoConfig}
      zoomScale={zoomScale}
    />
  );
}

const TopBar = memo(UnmemorizedTopBar);

export default TopBar;
