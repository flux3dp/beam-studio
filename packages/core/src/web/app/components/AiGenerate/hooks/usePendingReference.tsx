import type React from 'react';
import { useEffect } from 'react';

import { Modal } from 'antd';
import { sprintf } from 'sprintf-js';

import useI18n from '@core/helpers/useI18n';

import { useAiGenerateStore } from '../useAiGenerateStore';
import { DEFAULT_MAX_IMAGES } from '../utils/fileValidation';
import { acceptsReferenceImages } from '../utils/inputFields';

import { useAiConfigQuery } from './useAiConfigQuery';

const focusReference = (id: string) => {
  let tries = 0;
  const attempt = () => {
    const thumbnail = document.querySelector<HTMLElement>(`[data-reference-id="${id}"]`);

    if (thumbnail) {
      thumbnail.scrollIntoView?.({ block: 'nearest' });
      thumbnail.focus({ preventScroll: true });
    } else if (tries++ < 30) {
      requestAnimationFrame(attempt);
    }
  };

  requestAnimationFrame(attempt);
};

/**
 * Adds an image sent from the canvas ("Use in AI Create") as a reference once the style configuration is
 * loaded: to the current style if it takes images, after asking to switch to one that does otherwise.
 * @param isOpen whether AI Create is open; closing it drops a pending image
 * @returns the confirmation's context holder, to render inside the drawer
 */
export const usePendingReference = (isOpen: boolean): React.ReactElement => {
  const lang = useI18n();
  const t = lang.beambox.ai_generate.upload;
  const [modal, contextHolder] = Modal.useModal();
  const pendingReference = useAiGenerateStore((state) => state.pendingReference);
  const {
    data: { styles },
    isError,
    isFetching,
  } = useAiConfigQuery();

  // Closing AI Create abandons an image that is still waiting
  useEffect(() => {
    if (!isOpen) useAiGenerateStore.getState().setState({ pendingReference: null, referenceNotice: null });
  }, [isOpen]);

  useEffect(() => () => useAiGenerateStore.getState().setState({ pendingReference: null, referenceNotice: null }), []);

  useEffect(() => {
    if (!isOpen || !pendingReference || isFetching || isError) return;

    const { addImageInput, imageInputs, setState, setStyle, styleId } = useAiGenerateStore.getState();
    const file = pendingReference;

    setState({ pendingReference: null, referenceNotice: null });

    if (imageInputs.length >= DEFAULT_MAX_IMAGES) {
      setState({ referenceNotice: sprintf(t.reference_limit, DEFAULT_MAX_IMAGES) });

      return;
    }

    const append = () => {
      const id = `canvas-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

      addImageInput({ file, id, type: 'file' });
      focusReference(id);
    };

    if (acceptsReferenceImages(styleId, styles)) {
      append();

      return;
    }

    const target = acceptsReferenceImages('customize', styles)
      ? styles.find((style) => style.id === 'customize')
      : styles.find((style) => acceptsReferenceImages(style.id, styles));

    if (!target) {
      setState({ referenceNotice: t.no_reference_style });

      return;
    }

    modal.confirm({
      autoFocusButton: 'cancel',
      cancelText: lang.global.cancel,
      content: t.switch_style_description,
      okText: t.switch_and_add,
      onOk: () => {
        setStyle(target.id, styles);
        append();
      },
      title: sprintf(t.switch_style_title, target.displayName),
    });
    // eslint-disable-next-line hooks/exhaustive-deps
  }, [isOpen, pendingReference, isFetching, isError]);

  return contextHolder;
};
