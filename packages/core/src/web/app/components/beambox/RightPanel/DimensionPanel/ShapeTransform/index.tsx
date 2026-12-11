import React, { useEffect, useRef, useState } from 'react';

import { Button, InputNumber, Modal, Progress } from 'antd';

import english from '@core/app/lang/en';
import undoManager from '@core/app/svgedit/history/undoManager';
import { commit } from '@core/app/svgedit/warp/commit';
import { bake, prepareScene, renderImages } from '@core/app/svgedit/warp/scene';
import type { Scene } from '@core/app/svgedit/warp/scene';
import { createField, shearGrid } from '@core/app/svgedit/warp/utils/field';
import useI18n from '@core/helpers/useI18n';

interface ShapeTransformProps {
  elem: SVGElement | null;
}

function Editor({ elem, close }: { elem: SVGElement; close: () => void }) {
  const lang = useI18n();
  const t = lang.beambox.right_panel.object_panel.shape_transform ?? english.beambox.right_panel.object_panel.shape_transform!;
  const [scene, setScene] = useState<Scene>();
  const [error, setError] = useState('');
  const [horizontal,setHorizontal] = useState(0);
  const [vertical,setVertical] = useState(0);
  const [progress,setProgress] = useState<number>();
  const revision = useRef(undoManager.getRevision());
  const controller = useRef<AbortController | null>(null);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const prepared = await prepareScene(elem);
        if (active) setScene(prepared);
      } catch {
        if (active) setError(t.unsupported);
      }
    }
    void load();
    return () => { active = false; controller.current?.abort(); };
  }, [elem,t.unsupported]);

  const apply = async () => {
    if (!scene || controller.current || (!horizontal && !vertical)) return;
    const work = new AbortController();

    controller.current = work;
    setProgress(0);
    setError('');
    try {
      const points = shearGrid(scene.box,horizontal,vertical);
      const images = await renderImages(scene,points,work.signal,setProgress);

      work.signal.throwIfAborted();
      bake(scene,createField(points),images);
      commit(scene,revision.current);
      close();
    } catch {
      if (!work.signal.aborted) setError(t.failed);
    } finally {
      controller.current = null;
      if (!work.signal.aborted) setProgress(undefined);
    }
  };

  return <Modal open title={t.title} onCancel={close} onOk={apply} okText={lang.global.apply} cancelText={lang.alert.cancel}
    okButtonProps={{ disabled: !scene || (!horizontal && !vertical) || progress !== undefined }}>
    <label>{t.horizontal} <InputNumber aria-label={t.horizontal} min={-80} max={80} value={horizontal} onChange={(v) => setHorizontal(v ?? 0)} /></label>
    <label>{t.vertical} <InputNumber aria-label={t.vertical} min={-80} max={80} value={vertical} onChange={(v) => setVertical(v ?? 0)} /></label>
    {error && <p role="alert">{error}</p>}
    {progress !== undefined && <Progress percent={Math.round(progress)} />}
  </Modal>;
}

export default function ShapeTransform({ elem }: ShapeTransformProps) {
  const [open, setOpen] = useState(false);
  const t = useI18n().beambox.right_panel.object_panel.shape_transform ?? english.beambox.right_panel.object_panel.shape_transform!;

  return <>
    <Button id="shape-transform" type="text" disabled={!elem} onClick={() => setOpen(true)} aria-label={t.title}>{t.shear}</Button>
    {open && elem && <Editor key={elem.id} elem={elem} close={() => setOpen(false)} />}
  </>;
}
