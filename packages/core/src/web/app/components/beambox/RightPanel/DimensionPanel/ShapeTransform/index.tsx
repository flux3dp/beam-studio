import React, { useEffect, useMemo, useRef, useState } from 'react';

import { Button, InputNumber, Modal, Progress, Radio, Spin } from 'antd';

import ShapeIcon from '@core/app/icons/dimension-panel/shape-transform.svg';
import { useIsMobile } from '@core/app/stores/screenStore';
import ObjectPanelItem from '../../ObjectPanelItem';
import english from '@core/app/lang/en';
import undoManager from '@core/app/svgedit/history/undoManager';
import { commit } from '@core/app/svgedit/warp/commit';
import { bake, prepareScene } from '@core/app/svgedit/warp/scene';
import type { Scene } from '@core/app/svgedit/warp/scene';
import { createField, grid, shearGrid } from '@core/app/svgedit/warp/utils/field';
import type { Mode, Point } from '@core/app/svgedit/warp/utils/field';
import { mapPath } from '@core/app/svgedit/warp/utils/path';
import Mesh from './Mesh';
import useBitmapPreview from './useBitmapPreview';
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
  const [dragging,setDragging] = useState(false);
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
  const preview = useBitmapPreview(scene,geometry.points,Boolean(geometry.field) && changed && !dragging);
  const ready = Boolean(scene && changed && geometry.field && !dragging && (!preview || preview.images));
  const revision = useRef(undoManager.getRevision());
  const applied = useRef(false);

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
    return () => { active = false; };
  }, [elem,t.unsupported]);

  const apply = () => {
    if (!scene || !ready || !geometry.field || applied.current) return;
    applied.current = true;
    try {
      bake(scene,geometry.field,preview?.images ?? new Map());
      commit(scene,revision.current);
      close();
    } catch {
      setError(t.failed);
      applied.current = false;
    }
  };

  return <Modal open classNames={{mask:styles.mask}} title={t.title} width={600} onCancel={close} onOk={apply} okText={lang.global.apply} cancelText={lang.alert.cancel}
    modalRender={(modal)=><div onKeyDown={(e)=>{
      e.stopPropagation();
      if (e.key==='Escape') { e.preventDefault(); close(); }
      else if (e.key==='Enter' && !(e.target instanceof HTMLButtonElement) && !(e.target instanceof HTMLInputElement && e.target.type==='radio')) {
        e.preventDefault(); void apply();
      }
    }}>{modal}</div>}
    okButtonProps={{ disabled: !ready }}>
    <div className={styles.body}>
      <Radio.Group value={mode} disabled={!scene} onChange={(e)=>{setMode(e.target.value);setControls(undefined);setError('');}}
        options={[{value:'shear',label:t.shear},{value:'warp',label:t.warp},{value:'deform',label:t.deform}]} />
      {mode==='shear' && <div className={styles.controls}>
        <label>{t.horizontal} <InputNumber aria-label={t.horizontal} min={-80} max={80} value={horizontal} onChange={(v) => setHorizontal(v ?? 0)} /></label>
        <label>{t.vertical} <InputNumber aria-label={t.vertical} min={-80} max={80} value={vertical} onChange={(v) => setVertical(v ?? 0)} /></label>
      </div>}
      {scene && <Mesh key={mode} scene={scene} points={geometry.points} paths={geometry.paths??[]} field={geometry.field}
        handleLabel={t.handle} editable={mode!=='shear'} showOriginal={!changed && !dragging} images={preview?.images} onDrag={setDragging} onMove={(index,p)=>{
          setControls((previous)=>(previous??base).map((point,i)=>i===index?p:point));setError('');
        }}/>}
      {scene && mode!=='shear' && <span>{t.hint}</span>}
      {scene && !geometry.field && <span role="alert">{t.invalid}</span>}
      {error && <span role="alert">{error}</span>}
      {!scene && !error && <span role="status"><Spin size="small"/> {t.processing}</span>}
      {preview?.progress !== undefined && <Progress aria-label={t.processing} percent={Math.round(preview.progress)} />}
      {preview?.failed && <span role="alert">{t.failed}</span>}
    </div>
  </Modal>;
}

export default function ShapeTransform({ elem }: ShapeTransformProps) {
  const mobile = useIsMobile();
  const [open, setOpen] = useState(false);
  const t = useI18n().beambox.right_panel.object_panel.shape_transform ?? english.beambox.right_panel.object_panel.shape_transform!;

  return <>
    {mobile ? <ObjectPanelItem.Item id="shape-transform" label={t.title} ariaLabel={t.title} content={<ShapeIcon/>}
      disabled={!elem} onClick={()=>setOpen(true)} /> : <Button id="shape-transform" type="text" disabled={!elem}
      icon={<ShapeIcon aria-hidden />} onClick={() => setOpen(true)} title={t.title} aria-label={t.title} />}
    {open && elem && <Editor key={elem.id} elem={elem} close={() => setOpen(false)} />}
  </>;
}
