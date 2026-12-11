import React, { useEffect, useMemo, useRef, useState } from 'react';

import { Button, InputNumber, Modal, Progress, Radio } from 'antd';

import english from '@core/app/lang/en';
import undoManager from '@core/app/svgedit/history/undoManager';
import { commit } from '@core/app/svgedit/warp/commit';
import { bake, prepareScene, renderImages } from '@core/app/svgedit/warp/scene';
import type { Scene } from '@core/app/svgedit/warp/scene';
import { createField, grid, shearGrid } from '@core/app/svgedit/warp/utils/field';
import type { Mode, Point } from '@core/app/svgedit/warp/utils/field';
import { mapPath } from '@core/app/svgedit/warp/utils/path';
import Mesh from './Mesh';
import styles from './ShapeTransform.module.scss';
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
  const [mode,setMode] = useState<Mode>('shear');
  const [controls,setControls] = useState<Point[]>();
  const base = useMemo(() => scene ? grid(scene.box,mode === 'deform' ? 4 : 2) : [],[scene,mode]);
  const geometry = useMemo(() => {
    const points = controls ?? base;
    if (!scene) return { points };
    try {
      const mesh = mode === 'shear' ? shearGrid(scene.box,horizontal,vertical) : points;
      const field = createField(mesh);
      return { points:mesh, field, paths:scene.leaves.map((leaf) => leaf.segments ? mapPath(leaf.segments,field,1.5) : '') };
    } catch {
      return { points };
    }
  },[scene,controls,base,mode,horizontal,vertical]);
  const changed = mode === 'shear' ? Boolean(horizontal || vertical) : geometry.points.some((p,i)=>p.x!==base[i].x || p.y!==base[i].y);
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
    if (!scene || controller.current || !geometry.field || !changed) return;
    const work = new AbortController();

    controller.current = work;
    setProgress(0);
    setError('');
    try {
      const points = geometry.points;
      const images = await renderImages(scene,points,work.signal,setProgress);

      if (work.signal.aborted) return;
      bake(scene,geometry.field,images);
      commit(scene,revision.current);
      close();
    } catch {
      if (!work.signal.aborted) setError(t.failed);
    } finally {
      controller.current = null;
      if (!work.signal.aborted) setProgress(undefined);
    }
  };

  return <Modal open title={t.title} width={600} onCancel={close} onOk={apply} okText={lang.global.apply} cancelText={lang.alert.cancel}
    modalRender={(modal)=><div onKeyDown={(e)=>{
      e.stopPropagation();
      if (e.key==='Escape') { e.preventDefault(); close(); }
      else if (e.key==='Enter' && !(e.target instanceof HTMLButtonElement) && !(e.target instanceof HTMLInputElement && e.target.type==='radio')) {
        e.preventDefault(); void apply();
      }
    }}>{modal}</div>}
    okButtonProps={{ disabled: !scene || !geometry.field || !changed || progress !== undefined }}>
    <div className={styles.body}>
      <Radio.Group value={mode} disabled={!scene || progress!==undefined} onChange={(e)=>{setMode(e.target.value);setControls(undefined);setError('');}}
        options={[{value:'shear',label:t.shear},{value:'warp',label:t.warp,disabled:scene?.leaves.some((l)=>l.image)},{value:'deform',label:t.deform,disabled:scene?.leaves.some((l)=>l.image)}]} />
      {mode==='shear' && <div className={styles.controls}>
        <label>{t.horizontal} <InputNumber disabled={progress!==undefined} aria-label={t.horizontal} min={-80} max={80} value={horizontal} onChange={(v) => setHorizontal(v ?? 0)} /></label>
        <label>{t.vertical} <InputNumber disabled={progress!==undefined} aria-label={t.vertical} min={-80} max={80} value={vertical} onChange={(v) => setVertical(v ?? 0)} /></label>
      </div>}
      {scene && <Mesh key={mode} scene={scene} points={geometry.points} paths={geometry.paths??[]} field={geometry.field}
        handleLabel={t.handle} editable={mode!=='shear'} onDrag={()=>{}} onMove={(index,p)=>{
          setControls((previous)=>(previous??base).map((point,i)=>i===index?p:point));setError('');
        }}/>}
      {scene && mode!=='shear' && <span>{t.hint}</span>}
      {scene && !geometry.field && <span role="alert">{t.invalid}</span>}
      {error && <span role="alert">{error}</span>}
      {!scene && !error && <span role="status">{t.processing}</span>}
      {progress !== undefined && <Progress percent={Math.round(progress)} />}
    </div>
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
