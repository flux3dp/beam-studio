import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import {
  AimOutlined,
  ApartmentOutlined,
  CheckOutlined,
  CompressOutlined,
  DisconnectOutlined,
  DragOutlined,
  LinkOutlined,
  RedoOutlined,
  SyncOutlined,
  UndoOutlined,
} from '@ant-design/icons';

import { usePreviewLabels } from '../usePreviewLabels';

import Inspector from './Inspector';
import { connect, detach, jointFor } from './kinematics';
import styles from './Lab.module.scss';
import { Library } from './Library';
import { applyLayerColors, originalColors } from './partColors';
import { dragKey } from './partLabels';
import { newId, place } from './project';
import type { Assembly, Instance, Part, Vec3 } from './types';
import useClashes from './useClashes';
import useProject from './useProject';
import { createView } from './view';
import type { LabView, Pick, Tool, ViewInput } from './viewTypes';

interface AssemblyLabProps {
  parts: Part[];
}

export default function AssemblyLab({ parts: sources }: AssemblyLabProps) {
  const labels = usePreviewLabels();
  const l = labels.assembly;
  const model = useProject(sources, l.assembly);
  const { project } = model;
  const parts = useMemo(() => applyLayerColors(sources, project.layerColors), [sources, project.layerColors]);
  const colors = useMemo(() => originalColors(project), [project]);
  const { assembly, update } = model;
  const { instances } = assembly;
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<LabView | null>(null);
  const [tool, setTool] = useState<Tool>('move');
  const [selected, setSelected] = useState('');
  const [snap, setSnap] = useState(true);
  const [picked, setFocus] = useState<null | Pick>(null);
  const focus =
    picked && instances.some((i) => i.id === picked.id && i.anchors.some((point) => point.id === picked.anchor))
      ? picked
      : null;
  const [invalid, setInvalid] = useState(false);
  const library = useMemo(() => new Map(parts.map((part) => [part.id, part])), [parts]);
  const [draft, setDraft] = useState<null | { base: Assembly; next: Assembly }>(null);
  const preview = draft?.base === assembly ? draft.next : assembly;
  const pairs = useClashes(preview, library);
  const onPreview = (next: Assembly | null) => setDraft(next ? { base: assembly, next } : null);
  const names = useMemo(() => {
    const roles: Record<string, string> = {
      Back: l.back,
      Bottom: l.bottom,
      Front: l.front,
      Left: l.left,
      Right: l.right,
      Top: l.top,
    };
    const counts = new Map<string, number>();

    return new Map(
      parts.map((part) => {
        const owner = part.parentId ?? part.canvasId;
        const n = (counts.get(owner) ?? 0) + 1;

        counts.set(owner, n);

        const role = roles[part.name] ?? part.name;
        const title = part.parentId
          ? l.part + ' ' + counts.get(part.canvasId) + '.' + n
          : part.kit
            ? part.kit.id.startsWith('template/')
              ? role
              : part.kit.id.includes('/recipe/')
                ? role + ' · ' + part.kit.name
                : part.kit.name + ' · ' + role
            : part.group
              ? l.group + ' ' + n
              : l.part + ' ' + n;

        return [part.id, title];
      }),
    );
  }, [parts, l]);
  const select = (id: string) => {
    setSelected(id);

    if ((tool !== 'join' && tool !== 'hinge') || !id) setFocus(null);

    setInvalid(false);
  };
  const activate = (next: Tool) => {
    const joint = focus && jointFor(assembly, focus.id, focus.anchor);

    setInvalid(false);

    if (next === 'detach' && joint) {
      update(detach(assembly, joint));
      setTool('move');
      setFocus(null);

      return;
    }

    if (next === 'hinge' && joint) {
      update({ ...assembly, joints: assembly.joints.map((j) => (j === joint ? { ...j, revolute: !j.revolute } : j)) });
      setTool('move');

      return;
    }

    if ((next !== 'join' && next !== 'hinge') || joint) setFocus(null);

    setTool(tool === next ? 'move' : next);
  };
  const pick = (target: Pick) => {
    const connected = jointFor(assembly, target.id, target.anchor);

    setSelected(target.id);
    setInvalid(false);

    if (tool === 'detach' || (tool === 'hinge' && connected && !focus)) {
      if (!connected) {
        setInvalid(true);

        return;
      }

      update(
        tool === 'detach'
          ? detach(assembly, connected)
          : {
              ...assembly,
              joints: assembly.joints.map((j) => (j === connected ? { ...j, revolute: !j.revolute } : j)),
            },
      );
      setTool('move');
      setFocus(target);

      return;
    }

    if (tool === 'join' || tool === 'hinge') {
      if (connected) {
        setInvalid(true);

        return;
      }

      if (focus && (target.anchor !== focus.anchor || focus.id !== target.id)) {
        const next = connect(assembly, {
          angle: 0,
          child: focus.id,
          childAnchor: focus.anchor,
          parent: target.id,
          parentAnchor: target.anchor,
          revolute: tool === 'hinge',
        });

        if (next === assembly) {
          setInvalid(true);

          return;
        }

        update(next);
        setTool('move');
        setSelected(focus.id);

        return;
      }
    }

    setFocus(target);
  };
  const add = (part: Part, position?: null | Vec3) => {
    const last = instances.at(-1);
    const previous = last && library.get(last.partId);
    const x = last && previous ? last.position[0] + (previous.width + part.width) / 2 + 10 : 0;
    const piece = place(part, position ?? [x, last?.position[1] ?? 0, part.depth / 2]);

    piece.color = colors.get(part.id);

    update({ ...assembly, instances: [...instances, piece] });
    setTool('move');
    setFocus(null);
    select(piece.id);

    if (!position) requestAnimationFrame(() => view.current?.fit());
  };
  const anchor: ViewInput['onAnchor'] = (id, point) => {
    const entry = { ...point, id: newId() };
    const addAnchor = (item: Instance) => (item.id === id ? { ...item, anchors: [...item.anchors, entry] } : item);

    update({ ...assembly, instances: instances.map(addAnchor) });
    setSelected(id);
    setFocus({ anchor: entry.id, id });
    setInvalid(false);
  };

  useLayoutEffect(() => {
    const stage = createView(canvas.current!);

    view.current = stage;

    return () => {
      stage.dispose();
      view.current = null;
    };
  }, []);
  useLayoutEffect(() => {
    view.current?.update({
      assembly: preview,
      conflicts: new Set(pairs?.flat()),
      focus,
      library,
      onAnchor: anchor,
      onCommit: update,
      onPick: pick,
      onSelect: select,
      selected,
      snap,
      tool,
    });
  });

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return;

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        event.stopImmediatePropagation();

        if (event.shiftKey) model.redo();
        else model.undo();
      } else if (event.key === 'Escape' && (tool !== 'move' || focus)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        setTool('move');
        setFocus(null);
        setInvalid(false);
      }
    };

    window.addEventListener('keydown', key, true);

    return () => window.removeEventListener('keydown', key, true);
  }, [model, tool, focus]);

  const modes: Array<[Tool, React.ReactNode, string]> = [
    ['move', <DragOutlined />, l.move],
    ['anchor', <AimOutlined />, l.add_anchor],
    ['join', <LinkOutlined />, l.join],
    ['detach', <DisconnectOutlined />, l.detach],
    ['hinge', <SyncOutlined />, l.hinge],
  ];
  const hint = {
    anchor: l.anchor_hint,
    detach: l.detach_hint,
    hinge: focus ? l.join_next : l.hinge_hint,
    join: focus ? l.join_next : l.join_first,
    move: l.move_hint,
  }[tool];

  return (
    <div className={styles.lab} id="assembly-lab">
      <Library colors={colors} names={names} onAdd={(part) => add(part)} parts={parts} />
      <div
        className={styles.stage}
        onDragOver={(event) => {
          if (event.dataTransfer.types.includes(dragKey)) {
            event.preventDefault();
            event.stopPropagation();
            event.dataTransfer.dropEffect = 'copy';
          }
        }}
        onDrop={(event) => {
          event.preventDefault();
          event.stopPropagation();

          const part = library.get(event.dataTransfer.getData(dragKey));

          if (part) add(part, view.current?.floorAt(event.clientX, event.clientY, part.depth / 2));
        }}
      >
        <canvas aria-label={l.view} id="assembly-stage" ref={canvas} />
        <div aria-label={l.lab} className={styles.toolbar} role="group">
          {modes.map(([mode, icon, label]) => (
            <button
              aria-label={label}
              aria-pressed={tool === mode}
              id={'assembly-' + mode}
              key={mode}
              onClick={() => activate(mode)}
              title={label}
              type="button"
            >
              {icon}
              <span>{label}</span>
            </button>
          ))}
        </div>
        {(tool === 'anchor' || tool === 'move') && (
          <button
            aria-pressed={snap}
            className={styles.snap}
            id="assembly-snap"
            onClick={() => setSnap(!snap)}
            type="button"
          >
            {snap ? <CheckOutlined /> : <AimOutlined />}
            {tool === 'move' ? l.snap_faces : l.snap}
          </button>
        )}
        {!instances.length && (
          <div className={styles.empty}>
            <ApartmentOutlined />
            <strong>{l.drop}</strong>
            <span>{l.drop_hint}</span>
          </div>
        )}
        <div className={styles.viewActions}>
          <button aria-label={l.fit} id="assembly-fit" onClick={() => view.current?.fit()} title={l.fit} type="button">
            <CompressOutlined />
          </button>
          <button aria-label={labels.front} onClick={() => view.current?.fit(true)} title={labels.front} type="button">
            <AimOutlined />
          </button>
          <button
            aria-label={l.undo}
            disabled={!model.canUndo}
            id="assembly-undo"
            onClick={model.undo}
            title={l.undo}
            type="button"
          >
            <UndoOutlined />
          </button>
          <button
            aria-label={l.redo}
            disabled={!model.canRedo}
            id="assembly-redo"
            onClick={model.redo}
            title={l.redo}
            type="button"
          >
            <RedoOutlined />
          </button>
        </div>
        {!!instances.length && (
          <div aria-live="polite" className={invalid ? styles.invalid : styles.hint}>
            {invalid ? l.invalid : hint}
          </div>
        )}
      </div>
      <Inspector
        draftAngle={focus && draft?.base === assembly ? jointFor(draft.next, focus.id, focus.anchor)?.angle : undefined}
        focus={focus}
        library={library}
        model={model}
        names={names}
        onPick={pick}
        onPreview={onPreview}
        onSelect={select}
        pairs={pairs}
        selected={selected}
      />
    </div>
  );
}
