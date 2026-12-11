import React, { useEffect, useMemo, useRef, useState } from 'react';

import { Button, InputNumber, Modal, Progress, Radio, Spin } from 'antd';

import { addDialogComponent, popDialogById } from '@core/app/actions/dialog-controller';
import ShapeIcon from '@core/app/icons/dimension-panel/shape-transform.svg';
import english from '@core/app/lang/en';
import { useIsMobile } from '@core/app/stores/screenStore';
import undoManager from '@core/app/svgedit/history/undoManager';
import { commit } from '@core/app/svgedit/warp/commit';
import { bake, prepareScene } from '@core/app/svgedit/warp/scene';
import type { Scene } from '@core/app/svgedit/warp/scene';
import { createField, grid, shearGrid } from '@core/app/svgedit/warp/utils/field';
import type { Mode, Point } from '@core/app/svgedit/warp/utils/field';
import { mapPath } from '@core/app/svgedit/warp/utils/path';
import useI18n from '@core/helpers/useI18n';

import ObjectPanelItem from '../../ObjectPanelItem';

import Mesh from './Mesh';
import styles from './ShapeTransform.module.scss';
import type { BitmapResults } from './useBitmapPreview';
import useBitmapPreview from './useBitmapPreview';

interface ShapeTransformProps {
  elem: null | SVGElement;
}

function Editor({ close, elem }: { close: () => void; elem: SVGElement }) {
  const lang = useI18n();
  const t =
    lang.beambox.right_panel.object_panel.shape_transform ?? english.beambox.right_panel.object_panel.shape_transform!;
  const [scene, setScene] = useState<Scene>();
  const [error, setError] = useState('');
  const [horizontal, setHorizontal] = useState(0);
  const [vertical, setVertical] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [mode, setMode] = useState<Mode>('shear');
  const [controls, setControls] = useState<Point[]>();
  const base = useMemo(() => (scene ? grid(scene.box, mode === 'deform' ? 4 : 2) : []), [scene, mode]);
  const geometry = useMemo(() => {
    const points = controls ?? base;

    if (!scene) return { points };

    try {
      const mesh = mode === 'shear' ? shearGrid(scene.box, horizontal, vertical) : points;
      const field = createField(mesh);

      return {
        field,
        paths: scene.leaves.map((leaf) => (leaf.segments ? mapPath(leaf.segments, field, 1.5) : '')),
        points: mesh,
      };
    } catch {
      return { points };
    }
  }, [scene, controls, base, mode, horizontal, vertical]);
  const [lastGeometry, setLastGeometry] = useState<typeof geometry>();

  if (geometry.field && geometry !== lastGeometry) setLastGeometry(geometry);

  const visibleGeometry = geometry.field ? geometry : lastGeometry;
  const changed =
    mode === 'shear'
      ? Boolean(horizontal || vertical)
      : geometry.points.some((p, i) => p.x !== base[i].x || p.y !== base[i].y);
  const preview = useBitmapPreview(scene, geometry.points, Boolean(geometry.field) && changed && !dragging);
  const [lastImages, setLastImages] = useState<BitmapResults>();

  if (preview?.images && preview.images !== lastImages) setLastImages(preview.images);

  if (!changed && lastImages) setLastImages(undefined);

  const invalid = !geometry.field;
  const images = invalid && !dragging ? lastImages : preview?.images;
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

    return () => {
      active = false;
    };
  }, [elem, t.unsupported]);

  const apply = () => {
    if (!scene || !ready || !geometry.field || applied.current) return;

    applied.current = true;
    try {
      bake(scene, geometry.field, preview?.images ?? new Map());
      commit(scene, revision.current);
      close();
    } catch {
      setError(t.failed);
      applied.current = false;
    }
  };

  return (
    <Modal
      cancelText={lang.alert.cancel}
      classNames={{ mask: styles.mask }}
      modalRender={(modal) => (
        <div
          onKeyDown={(e) => {
            if (e.key === 'Tab') return; // Let the dialog wrap focus at its first and last controls.

            e.stopPropagation();

            if (e.key === 'Escape') {
              e.preventDefault();
              close();
            } else if (
              e.key === 'Enter' &&
              !(e.target instanceof HTMLButtonElement) &&
              !(e.target instanceof HTMLInputElement && e.target.type === 'radio')
            ) {
              e.preventDefault();
              void apply();
            }
          }}
        >
          {modal}
        </div>
      )}
      okButtonProps={{ disabled: !ready }}
      okText={lang.global.apply}
      onCancel={close}
      onOk={apply}
      open
      title={t.title}
      width={600}
    >
      <div className={styles.body}>
        <Radio.Group
          disabled={!scene}
          onChange={(e) => {
            setMode(e.target.value);
            setControls(undefined);
            setLastImages(undefined);
            setError('');
          }}
          options={[
            { label: t.shear, value: 'shear' },
            { label: t.warp, value: 'warp' },
            { label: t.deform, value: 'deform' },
          ]}
          value={mode}
        />
        {mode === 'shear' && (
          <div className={styles.controls}>
            <label>
              {t.horizontal}{' '}
              <InputNumber
                aria-label={t.horizontal}
                max={80}
                min={-80}
                onChange={(v) => setHorizontal(v ?? 0)}
                value={horizontal}
              />
            </label>
            <label>
              {t.vertical}{' '}
              <InputNumber
                aria-label={t.vertical}
                max={80}
                min={-80}
                onChange={(v) => setVertical(v ?? 0)}
                value={vertical}
              />
            </label>
          </div>
        )}
        {scene && (
          <Mesh
            editable={mode !== 'shear'}
            field={visibleGeometry?.field}
            handleLabel={t.handle}
            images={images}
            key={mode}
            onDrag={setDragging}
            onMove={(index, p) => {
              setControls((previous) => (previous ?? base).map((point, i) => (i === index ? p : point)));
              setError('');
            }}
            paths={visibleGeometry?.paths ?? []}
            points={geometry.points}
            scene={scene}
            showOriginal={!dragging && (!changed || (invalid && !images))}
          />
        )}
        {scene && mode !== 'shear' && <span>{t.hint}</span>}
        {scene && !geometry.field && <span role="alert">{t.invalid}</span>}
        {error && <span role="alert">{error}</span>}
        {!scene && !error && (
          <span role="status">
            <Spin size="small" /> {t.processing}
          </span>
        )}
        {preview?.progress !== undefined && (
          <Progress aria-label={t.processing} percent={Math.round(preview.progress)} />
        )}
        {preview?.failed && <span role="alert">{t.failed}</span>}
      </div>
    </Modal>
  );
}

export default function ShapeTransform({ elem }: ShapeTransformProps) {
  const mobile = useIsMobile();
  const open = () => {
    if (elem) {
      addDialogComponent('shape-transform', <Editor close={() => popDialogById('shape-transform')} elem={elem} />);
    }
  };
  const t =
    useI18n().beambox.right_panel.object_panel.shape_transform ??
    english.beambox.right_panel.object_panel.shape_transform!;

  return mobile ? (
    <ObjectPanelItem.Item
      ariaLabel={t.title}
      content={<ShapeIcon />}
      disabled={!elem}
      id="shape-transform"
      label={t.title}
      onClick={open}
    />
  ) : (
    <Button
      aria-label={t.title}
      disabled={!elem}
      icon={<ShapeIcon aria-hidden />}
      id="shape-transform"
      onClick={open}
      title={t.title}
      type="text"
    />
  );
}
