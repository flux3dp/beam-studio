import React, { useEffect, useRef, useState } from 'react';

import { sprintf } from 'sprintf-js';

import TopBarController from '@core/app/components/beambox/TopBar/contexts/TopBarController';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { getDerivedData, useSelectedElementStore } from '@core/app/stores/selectedElementStore';
import { toDisplayLayerName } from '@core/app/svgedit/layer/layerNames';
import { getObjectLayer } from '@core/helpers/layer/layer-helper';
import useI18n from '@core/helpers/useI18n';
import type { ILang } from '@core/interfaces/ILang';

import styles from './SelectionStatus.module.scss';

/** quiet time after the last change of the selected set before it is spoken */
export const SETTLE_MS = 400;

const NBSP = String.fromCharCode(0xa0);

/** the selected objects themselves: the members of a temporary multi-select group, not the group */
const getSelectedMembers = (): Element[] => {
  const { selectedElement, selectedElements } = useSelectedElementStore.getState();

  if (!selectedElement) return [];

  if (selectedElement.getAttribute('data-tempgroup') === 'true') {
    return Array.from(selectedElement.children).filter((elem) => elem.getAttribute('data-imageborder') !== 'true');
  }

  return selectedElements.length ? selectedElements : [selectedElement];
};

const isSameSet = (a: Element[], b: Element[]): boolean => {
  if (a.length !== b.length) return false;

  if (a.every((elem, index) => elem === b[index])) return true;

  const selected = new Set(b);

  return a.every((elem) => selected.has(elem));
};

const owner = (members: Element[]) => (members.length === 1 ? members[0].parentElement : null);

const getMessage = (lang: ILang, members: Element[]): string => {
  const t = lang.beambox.accessibility;

  if (members.length === 0) return lang.topbar.tag_names.no_selection;

  if (members.length > 1) return sprintf(t.selected_objects, members.length);

  const type = lang.topbar.tag_names[getDerivedData(members[0]).nodeType];
  const layerName = getObjectLayer(members[0] as SVGElement)?.title;

  return layerName
    ? sprintf(t.selected_in_layer, type, toDisplayLayerName(layerName))
    : sprintf(t.selected_object, type);
};

/**
 * A visually hidden polite status that says once what the selection has settled on: one object
 * with its layer, a number of objects, or No Selection. Moving, resizing or editing the same objects
 * says nothing; neither does the selection a document opens with.
 */
const SelectionStatus = (): React.JSX.Element => {
  const lang = useI18n();
  const langRef = useRef(lang);
  const [message, setMessage] = useState('');

  langRef.current = lang;

  useEffect(() => {
    // the set last spoken (or taken silently as the starting point)
    let baseline = getSelectedMembers();
    // the set last seen, to tell a change of membership from any other store update
    let current = baseline;
    let baselineOwner = owner(baseline);
    let currentOwner = baselineOwner;
    let timer: null | ReturnType<typeof setTimeout> = null;
    let isPointerDown = false;
    let isWaitingForPointer = false;
    let isSilent = false;

    const settle = () => {
      timer = null;

      if (isPointerDown) {
        isWaitingForPointer = true;

        return;
      }

      // read again: a gesture may have changed the set since the last notice
      const members = getSelectedMembers();

      current = members;
      currentOwner = owner(members);

      if (isSilent) {
        isSilent = false;
        baseline = members;
        baselineOwner = currentOwner;

        return;
      }

      if (baselineOwner === currentOwner && isSameSet(members, baseline)) return;

      baseline = members;
      baselineOwner = currentOwner;

      const text = getMessage(langRef.current, members);

      // a different object described by the same words must still be spoken: change the text
      setMessage((previous) => (previous === text ? text.concat(NBSP) : text));
    };

    const schedule = () => {
      if (timer) clearTimeout(timer);

      timer = setTimeout(settle, SETTLE_MS);
    };

    const onSelectionChange = () => {
      // node editing clears the selection for its own panel; the path is selected again on leaving
      if (useCanvasStore.getState().mouseMode === 'pathedit') return;

      const members = getSelectedMembers();

      if (currentOwner === owner(members) && isSameSet(members, current)) return;

      current = members;
      currentOwner = owner(members);
      schedule();
    };

    const onPointerDown = () => {
      isPointerDown = true;
    };

    const onPointerEnd = () => {
      isPointerDown = false;

      if (isWaitingForPointer || timer) {
        isWaitingForPointer = false;
        // measured from the release
        schedule();
      }
    };

    // a document was opened (or renamed or saved): its selection is the new starting point, unspoken
    const onDocumentChange = () => {
      isWaitingForPointer = false;
      isSilent = true;
      schedule();
    };

    const unsubscribe = useSelectedElementStore.subscribe(onSelectionChange);

    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('pointerup', onPointerEnd, true);
    window.addEventListener('pointercancel', onPointerEnd, true);
    TopBarController.onTitleChange(onDocumentChange);

    return () => {
      if (timer) clearTimeout(timer);

      unsubscribe();
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('pointerup', onPointerEnd, true);
      window.removeEventListener('pointercancel', onPointerEnd, true);
      TopBarController.offTitleChange(onDocumentChange);
    };
  }, []);

  return (
    <div aria-atomic="true" className={styles['visually-hidden']} role="status">
      {message}
    </div>
  );
};

export default SelectionStatus;
