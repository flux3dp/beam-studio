import React, { useEffect, useState } from 'react';

import { Button } from 'antd';
import { sprintf } from 'sprintf-js';

import { CanvasMode } from '@core/app/constants/canvasMode';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { getCanvasLayerSelector } from '@core/app/svgedit/canvases/scope';
import selectionManager from '@core/app/svgedit/selection';
import zoomToSelection from '@core/app/svgedit/zoomToSelection';
import { useInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';

import { findCoincidentOutlines, type OutlineGroup } from './coincidentOutlines';
import styles from './SidePanel.module.scss';
import { usePreviewLabels } from './usePreviewLabels';

function scan() {
  const root = document.getElementById('svgcontent');

  return root ? findCoincidentOutlines(root, getCanvasLayerSelector()) : [];
}

function readScene() {
  return {
    canvas: useCanvasesStore.getState().activeCanvasId,
    groups: scan(),
    selection: [...selectionManager.getSelectedElements()],
  };
}

const same = (a: SVGElement[], b: SVGElement[]) => a.length === b.length && a.every((el, i) => el === b[i]);

export default function OutlineNotice() {
  const canvas = useCanvasesStore((state) => state.activeCanvasId);
  const rotary = useDocumentStore((state) => state.rotary_mode);
  const inner = useInnerEngravingActive();
  const labels = usePreviewLabels();
  const [expanded, setExpanded] = useState(false);
  const [scene, setScene] = useState<null | ReturnType<typeof readScene>>(null);

  useEffect(() => {
    if (inner || rotary) return;

    const frame = requestAnimationFrame(() => setScene(readScene()));

    return () => cancelAnimationFrame(frame);
  }, [canvas, inner, rotary]);

  if (!scene || inner || rotary || scene.canvas !== canvas || !scene.groups.length) return null;

  const count = scene.groups.reduce((total, g) => total + g.members.length, 0);
  const locate = (group: OutlineGroup, member: SVGElement) => {
    const { mode, togglePathPreview } = useCanvasStore.getState();

    if (
      mode !== CanvasMode.PathPreview ||
      useCanvasesStore.getState().activeCanvasId !== scene.canvas ||
      !same(scene.selection, selectionManager.getSelectedElements()) ||
      !scan().some((g) => g.layer === group.layer && g.key === group.key && same(g.members, group.members))
    ) {
      setScene(null);

      return;
    }

    togglePathPreview();
    requestAnimationFrame(() => {
      if (
        !member.isConnected ||
        member.parentElement !== group.layer ||
        useCanvasStore.getState().mode !== CanvasMode.Draw ||
        useCanvasesStore.getState().activeCanvasId !== scene.canvas ||
        !same(scene.selection, selectionManager.getSelectedElements())
      ) {
        return;
      }

      selectionManager.selectOnly([member], true);
      zoomToSelection();
    });
  };

  return (
    <details className={styles.outlines} onToggle={(event) => setExpanded(event.currentTarget.open)}>
      <summary>{sprintf(labels.duplicate_outlines, scene.groups.length, count)}</summary>
      <div>
        {expanded &&
          scene.groups.map((group, index) => (
            <div key={index}>
              {group.layer.querySelector('title')?.textContent} {scene.groups.length > 1 && `· ${index + 1}`}
              {group.members.map((member, i) => (
                <Button key={i} onClick={() => locate(group, member)} size="small" type="link">
                  {labels.duplicate_show} #{member.id?.replace(/^svg_/, '') || i + 1}{' '}
                  {member.getAttribute('data-object-name')}
                </Button>
              ))}
            </div>
          ))}
      </div>
    </details>
  );
}
