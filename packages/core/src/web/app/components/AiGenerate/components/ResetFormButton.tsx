import React, { useRef } from 'react';

import { Button, Modal } from 'antd';

import useI18n from '@core/helpers/useI18n';

import { useAiConfigQuery } from '../hooks/useAiConfigQuery';
import { isFormDirty, useAiGenerateStore } from '../useAiGenerateStore';
import { getDefaultStyle } from '../utils/categories';

interface ResetFormButtonProps {
  className?: string;
}

/** "Reset form": enabled only when there is something to reset, and asks first */
const ResetFormButton = ({ className }: ResetFormButtonProps): React.JSX.Element => {
  const lang = useI18n();
  const t = lang.beambox.ai_generate;
  const [modal, contextHolder] = Modal.useModal();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const {
    data: { categories, styles },
    isError,
    isFetching,
  } = useAiConfigQuery();
  const state = useAiGenerateStore();
  // the style a fresh form ends up with: the auto-selected server default (see useAiGenerateEffects)
  const initialStyleId = styles.length === 1 ? 'customize' : (getDefaultStyle(styles, categories)?.id ?? 'customize');
  const isDisabled =
    isFetching ||
    isError ||
    state.generationStatus === 'generating' ||
    state.showHistory ||
    !isFormDirty(state, initialStyleId);

  const handleClick = () => {
    modal.confirm({
      autoFocusButton: 'cancel',
      cancelText: lang.global.cancel,
      content: t.header.reset_confirm_description,
      okText: lang.global.editing.reset,
      onCancel: () => {
        // the modal hands focus back on its own only when it is still connected; make sure
        setTimeout(() => buttonRef.current?.focus(), 0);
      },
      onOk: () => {
        const { requestStyleFocus, resetForm } = useAiGenerateStore.getState();

        resetForm();
        requestStyleFocus();
      },
      title: t.header.reset_confirm_title,
    });
  };

  return (
    <>
      <Button className={className} disabled={isDisabled} onClick={handleClick} ref={buttonRef} type="text">
        {t.header.reset_tooltip}
      </Button>
      {contextHolder}
    </>
  );
};

export default ResetFormButton;
