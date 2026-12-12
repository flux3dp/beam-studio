import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { UndoOutlined } from '@ant-design/icons';
import { Button, Progress, Spin } from 'antd';
import { createPortal } from 'react-dom';

import { CanvasMode } from '@core/app/constants/canvasMode';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useIsMobile } from '@core/app/stores/screenStore';
import undoManager from '@core/app/svgedit/history/undoManager';
import { commit } from '@core/app/svgedit/warp/commit';
import type { Draft } from '@core/app/svgedit/warp/draft';
import { cancelWarp, finishWarp, setWarpEditor, useWarpDraft } from '@core/app/svgedit/warp/draft';
import { bake, prepareScene } from '@core/app/svgedit/warp/scene';
import type { Scene } from '@core/app/svgedit/warp/scene';
import { createField, grid, shearGrid } from '@core/app/svgedit/warp/utils/field';
import type { Mode, Point } from '@core/app/svgedit/warp/utils/field';
import { mapPath } from '@core/app/svgedit/warp/utils/path';
import { mapAffine } from '@core/app/svgedit/warp/utils/shear';
import { useInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import useI18n from '@core/helpers/useI18n';

import Mesh from './Mesh';
import ModeGlyph from './ModeGlyph';
import styles from './ShapeTransform.module.scss';
import type { BitmapResults } from './useBitmapPreview';
import useBitmapPreview from './useBitmapPreview';

function Editor({ draft }: { draft: Draft }) {
  const matrix = useWarpDraft((s) => s.matrix);
  const released = useWarpDraft((s) => s.released);
  const elem = draft.element;
  const mobile = useIsMobile();
  const host = useWarpDraft((s) => s.host);
  const inner = useInnerEngravingActive();
  const lang = useI18n();
  const t = lang.beambox.right_panel.object_panel.shape_transform;
  const [scene, setScene] = useState<Scene>();
  const [error, setError] = useState('');
  const [horizontal, vertical] = draft.angles ?? [0, 0];
  const [dragging, setDragging] = useState(false);
  const [mode, setMode] = useState<Mode>(draft.mode);
  // The editor is keyed by draft generation. Keep just coordinates when comparing the two meshes.
  const [previews, setPreviews] = useState<Partial<Record<Mode, Point[]>>>({});
  const controls = previews[mode];
  const resetPreview = () => {
    setPreviews((current) => ({ ...current, [mode]: undefined }));
    setLastImages(undefined);
    setError('');
  };
  const base = useMemo(() => (scene ? grid(scene.box, mode === 'deform' ? 4 : 2) : []), [scene, mode]);
  const gripPaths = useMemo(() => {
    if (!draft.grip || !scene) return [];

    const field = createField(grid(scene.box, 2));

    return scene.leaves.map((leaf) => (leaf.segments ? mapPath(leaf.segments, field, 1.5) : ''));
  }, [draft.grip, scene]);
  const geometry = useMemo(() => {
    const points = controls ?? base;

    if (!scene) return { points };

    try {
      const mesh = draft.grip
        ? base.map((p) => mapAffine(matrix, p))
        : mode === 'shear'
          ? shearGrid(scene.box, horizontal, vertical)
          : points;
      const field = createField(mesh);

      return {
        field,
        paths: draft.grip
          ? gripPaths
          : scene.leaves.map((leaf) => (leaf.segments ? mapPath(leaf.segments, field, 1.5) : '')),
        points: mesh,
      };
    } catch {
      return { points };
    }
  }, [scene, controls, base, mode, horizontal, vertical, draft.grip, gripPaths, matrix]);
  // An invalid grid can be revisited after comparing modes. Keep the last valid outline for each.
  const [lastValid, setLastValid] = useState<Partial<Record<Mode, typeof geometry>>>({});
  const lastGeometry = lastValid[mode];

  if (geometry.field && geometry !== lastGeometry) setLastValid({ ...lastValid, [mode]: geometry });

  const visibleGeometry = geometry.field ? geometry : lastGeometry;
  const changed =
    mode === 'shear'
      ? Boolean(draft.grip || horizontal || vertical)
      : geometry.points.some((p, i) => Math.hypot(p.x - base[i].x, p.y - base[i].y) > 1e-8);
  const preview = useBitmapPreview(
    scene,
    geometry.points,
    Boolean(geometry.field) && changed && !dragging && (!draft.grip || released),
  );
  const [lastImages, setLastImages] = useState<BitmapResults>();

  if (preview?.images && preview.images !== lastImages) setLastImages(preview.images);

  if (!changed && lastImages) setLastImages(undefined);

  const invalid = !geometry.field;
  const images = invalid && !dragging ? lastImages : preview?.images;
  const ready = Boolean(
    scene && changed && geometry.field && !dragging && (!draft.grip || released) && (!preview || preview.images),
  );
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

  const apply = useCallback((): boolean => {
    if (useWarpDraft.getState().draft !== draft || !scene || !ready || !geometry.field || applied.current) return false;

    applied.current = true;
    try {
      bake(scene, geometry.field, preview?.images ?? new Map());
      commit(scene, revision.current, draft.grip);
      cancelWarp();

      return true;
    } catch {
      setError(t.failed);
      applied.current = false;

      return false;
    }
  }, [draft, scene, ready, geometry.field, preview?.images, t.failed]);

  useLayoutEffect(() => {
    setWarpEditor({ apply, changed });

    return () => setWarpEditor(null);
  }, [apply, changed]);

  useEffect(() => {
    if ((draft.angles || (draft.grip && released)) && ready) apply();
  }, [apply, ready, draft, released]);

  useEffect(() => {
    if (inner) cancelWarp();

    const off = useCanvasStore.subscribe((state) => {
      if (
        state.mode !== CanvasMode.Draw ||
        state.mouseMode !== (draft.grip ? 'shear' : draft.angles ? 'select' : 'warp')
      ) {
        cancelWarp();
      }
    });
    const leave = () => {
      cancelWarp();
    };

    window.addEventListener('pagehide', leave);

    return () => {
      off();
      window.removeEventListener('pagehide', leave);

      if (useWarpDraft.getState().draft === draft) cancelWarp();
    };
  }, [draft, inner]);

  useEffect(() => {
    // A clicked button (zoom, say) keeps the focus, and there Enter still means Apply. One reached with Tab
    // keeps its Enter. :focus-visible cannot tell them apart: the key press itself turns it on.
    let clicked: Element | null = null;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Element;

      clicked = target.closest?.('button') ?? null;

      // Picking another layer or object there clears the selection, and with it the draft. Settled on the press,
      // before the panel reads which elements it is about to work on.
      if (target.closest?.('#layerpanel, #layer-color-bar, [role="tree"]')) finishWarp();
    };
    const onKey = (event: KeyboardEvent) => {
      if (useWarpDraft.getState().draft !== draft || event.isComposing) return;

      const key = event.key.toLowerCase();
      const command = event.metaKey || event.ctrlKey;
      const target = event.target as Element;

      // typing somewhere else (a layer name, a parameter, the assistant) is not about the mesh
      if (target.closest?.('input:not([type="radio"]), textarea, [contenteditable="true"]')) return;

      if (key.startsWith('arrow') && target.closest?.('#warp-overlay [role="button"]')) return;

      if (key.startsWith('arrow') && target.closest?.('input[type="radio"]')) {
        event.stopPropagation();

        return;
      }

      if (key === 'tab') clicked = null;

      const button = target.closest?.('button');

      if (key === 'enter' && button && button !== clicked) return;

      if (key === 'escape' || (command && ['y', 'z'].includes(key))) {
        cancelWarp();
      } else if (key === 'enter') {
        apply();
      } else if (key === ' ' || key === 'tab' || (command && ['0', '+', '-', '='].includes(key))) {
        return;
      } else if (
        !(
          key.startsWith('arrow') ||
          ['backspace', 'delete'].includes(key) ||
          (command && ['a', 'c', 'v', 'x'].includes(key))
        )
      ) {
        if (key.length === 1) finishWarp();

        return;
      }

      event.preventDefault();
      event.stopImmediatePropagation();
    };

    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKey, true);

    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [apply, draft]);

  useLayoutEffect(() => {
    if (!scene || useWarpDraft.getState().draft !== draft) return;

    const style = document.createElement('style');

    style.id = 'warp-original-visibility';

    const target = elem.hasAttribute('data-tempgroup') ? 'g[data-tempgroup="true"]' : '#' + CSS.escape(elem.id);

    style.textContent = '#svgcontent ' + target + ', #selectorParentGroup { display:none !important }';
    document.head.append(style);

    return () => style.remove();
  }, [draft, scene, elem]);

  const root = document.getElementById('svgroot');
  const floating = mobile || !host;
  const panel = (
    <section
      aria-label={t.title}
      className={floating ? styles.mobile : styles.panel}
      id={floating ? 'warp-mobile-controls' : undefined}
    >
      {!mobile && <strong className={styles.title}>{t.title}</strong>}
      {mode !== 'shear' && (
        <>
          <div aria-label={t.title} className={styles.choices} role="radiogroup">
            {(['warp', 'deform'] as const).map((choice) => (
              <label className={styles.choice} key={choice}>
                <input
                  aria-label={t[choice]}
                  checked={mode === choice}
                  disabled={!scene || dragging}
                  name="shape-transform-mode"
                  onChange={() => {
                    setMode(choice);
                    setLastImages(undefined);
                    setError('');
                  }}
                  type="radio"
                  value={choice}
                />
                <ModeGlyph deform={choice === 'deform'} label={t[choice]} />
              </label>
            ))}
          </div>
          {scene && !mobile && (
            <>
              <span className={styles.compare}>{t.compare}</span>
              <div className={styles.guide}>{t.hint}</div>
            </>
          )}
        </>
      )}
      {scene && invalid && <span role="alert">{t.invalid}</span>}
      {error && <span role="alert">{error}</span>}
      {!scene && !error && (
        <span role="status">
          <Spin size="small" /> {t.processing}
        </span>
      )}
      {preview?.progress !== undefined && <Progress aria-label={t.processing} percent={Math.round(preview.progress)} />}
      {preview?.failed && <span role="alert">{t.failed}</span>}
      {scene && mode !== 'shear' && (
        <Button
          className={styles.reset}
          disabled={!changed || dragging}
          icon={<UndoOutlined aria-hidden />}
          onClick={resetPreview}
          type="text"
        >
          {t.reset_preview}
        </Button>
      )}
      <div className={styles.controls}>
        <Button aria-keyshortcuts="Escape" onClick={() => cancelWarp()}>
          {lang.alert.cancel}
        </Button>
        {mode !== 'shear' && (
          <Button aria-keyshortcuts="Enter" disabled={!ready} onClick={apply} type="primary">
            {lang.global.apply}
          </Button>
        )}
      </div>
      {!mobile && mode !== 'shear' && (
        <div aria-hidden className={styles.keys}>
          <kbd>Esc</kbd>
          <kbd>Enter ↵</kbd>
        </div>
      )}
    </section>
  );

  return (
    <>
      {createPortal(panel, floating ? document.body : host!)}
      {scene &&
        root &&
        createPortal(
          <Mesh
            affine={draft.grip ? matrix : undefined}
            editable={mode !== 'shear'}
            field={visibleGeometry?.field}
            handleLabel={t.handle}
            images={images}
            key={mode}
            onDrag={setDragging}
            onMove={(index, p) => {
              setPreviews((previous) => ({
                ...previous,
                [mode]: (previous[mode] ?? base).map((point, i) => (i === index ? p : point)),
              }));
              setError('');
            }}
            paths={visibleGeometry?.paths ?? []}
            points={geometry.points}
            scene={scene}
            showOriginal={draft.grip || (!dragging && (!changed || (invalid && !images)))}
          />,
          root,
        )}
    </>
  );
}

export default function CanvasWarpEditor() {
  const draft = useWarpDraft((s) => s.draft);
  const generation = useWarpDraft((s) => s.generation);

  return draft ? <Editor draft={draft} key={generation} /> : null;
}
