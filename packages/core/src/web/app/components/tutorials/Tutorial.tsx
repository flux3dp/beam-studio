import type { ReactNode } from 'react';
import React, { use, useMemo } from 'react';

import { Modal as AntdModal } from 'antd';

import Alert from '@core/app/actions/alert-caller';
import AlertConstants from '@core/app/constants/alert-constants';
import DialogBox from '@core/app/widgets/Dialog-Box';
import Modal from '@core/app/widgets/Modal';
import ModalWithHole from '@core/app/widgets/Modal-With-Hole';
import useI18n from '@core/helpers/useI18n';
import type { ITutorialDialog, TutorialOutcome } from '@core/interfaces/ITutorial';

// TODO: move all styles from web to modules.scss
import styles from './Tutorial.module.scss';
import { TutorialContext, TutorialContextProvider } from './TutorialContext';

interface ComponentProps {
  endTutorial: () => void;
}

type TPosition = { bottom: number; left: number; right: number; top: number };

const applyPosition = (obj: Partial<TPosition>, rect: TPosition) => {
  const positionedObj: typeof obj = { ...obj };
  const keys = ['top', 'bottom', 'left', 'right'] as const;

  keys.forEach((key) => {
    if (positionedObj[key] !== undefined) positionedObj[key] += rect[key];
  });

  return positionedObj;
};

const TutorialComponent = ({ endTutorial }: ComponentProps): ReactNode => {
  const { buttons: tButtons, tutorial: lang } = useI18n();
  const { currentStep, dialogStylesAndContents, handleNextStep, hasNextButton } = use(TutorialContext);
  const isLastStep = currentStep === dialogStylesAndContents.length - 1;
  const nextLabel = isLastStep ? tButtons.done : lang.next;
  const { dialogBoxStyles, hintCircle, holePosition, holeSize, refElementId, subElement, text } =
    dialogStylesAndContents[currentStep];
  const refElement = useMemo(() => (refElementId ? document.getElementById(refElementId) : null), [refElementId]);
  const refRect = useMemo(() => {
    const bbox = refElement?.getBoundingClientRect();

    return bbox
      ? ({
          bottom: window.innerHeight - bbox.bottom,
          left: bbox.left,
          right: window.innerWidth - bbox.right,
          top: bbox.top,
        } as TPosition)
      : null;
  }, [refElement]);

  const dialogPosition = useMemo(() => {
    if (!dialogBoxStyles?.position) return undefined;

    if (!refRect) return dialogBoxStyles.position;

    return applyPosition(dialogBoxStyles.position, refRect);
  }, [dialogBoxStyles?.position, refRect]);

  const actualHintCircle = useMemo(() => {
    if (!hintCircle) return undefined;

    if (!refRect) return hintCircle;

    return applyPosition(hintCircle, refRect);
  }, [hintCircle, refRect]);

  const actualHolePosition = useMemo(() => {
    if (!holePosition) return undefined;

    if (!refRect) return holePosition;

    return applyPosition(holePosition, refRect);
  }, [holePosition, refRect]);

  const renderTutorialDialog = (): ReactNode => {
    if (!dialogBoxStyles) {
      return (
        <AntdModal
          cancelButtonProps={{ hidden: true }}
          centered
          className={styles.modal}
          mask={false}
          okText={nextLabel}
          onCancel={endTutorial}
          onOk={handleNextStep}
          open
          title={`${text} (${currentStep + 1}/${dialogStylesAndContents.length})`}
          width="unset"
        >
          {subElement}
        </AntdModal>
      );
    }

    return (
      <DialogBox
        arrowColor={dialogBoxStyles.arrowColor}
        arrowDirection={dialogBoxStyles.arrowDirection}
        arrowHeight={dialogBoxStyles.arrowHeight}
        arrowPadding={dialogBoxStyles.arrowPadding}
        arrowWidth={dialogBoxStyles.arrowWidth}
        content={
          <div className="tutorial-dialog">
            {`${currentStep + 1}/${dialogStylesAndContents.length}\n`}
            {text}
            {subElement}
            {hasNextButton ? (
              <div className="next-button" onClick={handleNextStep}>
                {nextLabel}
              </div>
            ) : null}
          </div>
        }
        onClose={endTutorial}
        position={dialogPosition}
      />
    );
  };

  const renderHintCircle = () => {
    if (!hintCircle) return null;

    return <div className={styles.hint} style={actualHintCircle} />;
  };

  if (!actualHolePosition) {
    return (
      <Modal className={{ 'no-background': true, [styles.tutorial]: true }}>
        <div>
          {renderTutorialDialog()}
          {renderHintCircle()}
        </div>
      </Modal>
    );
  }

  return (
    <ModalWithHole className={styles.tutorial} holePosition={actualHolePosition} holeSize={holeSize}>
      <div>
        {renderTutorialDialog()}
        {renderHintCircle()}
      </div>
    </ModalWithHole>
  );
};

interface Props {
  dialogStylesAndContents: ITutorialDialog[];
  end_alert: string;
  hasNextButton: boolean;
  onClose: (outcome: TutorialOutcome) => void;
}

export default function Tutorial({
  dialogStylesAndContents,
  end_alert,
  hasNextButton,
  onClose,
}: Props): React.JSX.Element {
  const endTutorial = () => {
    Alert.popUp({
      buttonType: AlertConstants.YES_NO,
      id: 'end-tutorial',
      message: end_alert,
      // ending early is not finishing: no completion message
      onYes: () => onClose('skipped'),
    });
  };

  return (
    <TutorialContextProvider
      dialogStylesAndContents={dialogStylesAndContents}
      hasNextButton={hasNextButton}
      onClose={() => onClose('completed')}
    >
      <TutorialComponent endTutorial={endTutorial} />
    </TutorialContextProvider>
  );
}
