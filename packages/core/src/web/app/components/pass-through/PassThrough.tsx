import React, { use, useState } from 'react';

import { Button } from 'antd';

import alertCaller from '@core/app/actions/alert-caller';
import LeftPanelIcons from '@core/app/icons/left-panel/LeftPanelIcons';
import { useIsMobile } from '@core/app/stores/screenStore';
import BackButton from '@core/app/widgets/FullWindowPanel/BackButton';
import Footer from '@core/app/widgets/FullWindowPanel/Footer';
import FullWindowPanel from '@core/app/widgets/FullWindowPanel/FullWindowPanel';
import Header from '@core/app/widgets/FullWindowPanel/Header';
import Sider from '@core/app/widgets/FullWindowPanel/Sider';
import useI18n from '@core/helpers/useI18n';

import Canvas from './Canvas';
import Controls from './Controls';
import styles from './PassThrough.module.scss';
import { PassThroughContext } from './PassThroughContext';

const PassThrough = ({ onClose }: { onClose: () => void }): React.JSX.Element => {
  const [splitting, setSplitting] = useState(false);
  const lang = useI18n();
  const isMobile = useIsMobile();
  const tPassThrough = useI18n().pass_through;
  const { handleExport } = use(PassThroughContext);

  const exportHintId = 'pass-through-export-hint';
  const button = (
    <Button
      aria-describedby={exportHintId}
      disabled={splitting}
      onClick={async () => {
        setSplitting(true);
        try {
          await handleExport();
        } catch (error) {
          console.error('Could not split the workarea', error);
          alertCaller.popUpError({ message: lang.beambox.popup.failed_to_load_svg });

          return;
        } finally {
          setSplitting(false);
        }

        onClose?.();
      }}
      type="primary"
    >
      {tPassThrough.export}
    </Button>
  );
  const footer = (
    <Footer>
      <div className={styles['footer-content']}>
        <div className={styles['export-hint']} id={exportHintId}>
          {tPassThrough.export_hint}
        </div>
        {button}
      </div>
    </Footer>
  );

  return (
    <FullWindowPanel
      mobileTitle={tPassThrough.title}
      onClose={onClose}
      renderContents={() => (
        <>
          <Sider>
            <BackButton onClose={onClose}>{lang.buttons.back_to_beam_studio}</BackButton>
            <Header icon={<LeftPanelIcons.PassThrough />} title={tPassThrough.title} />
            <Controls />
            {footer}
          </Sider>
          {!isMobile && <Canvas />}
        </>
      )}
      renderMobileContents={() => (
        <>
          <Controls />
          {footer}
        </>
      )}
      renderMobileFixedContent={() => <Canvas />}
    />
  );
};

export default PassThrough;
