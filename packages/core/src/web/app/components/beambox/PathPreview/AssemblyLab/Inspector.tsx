import React, { useMemo, useState } from 'react';

import {
  AimOutlined,
  CheckCircleOutlined,
  DeleteOutlined,
  EditOutlined,
  ExclamationCircleOutlined,
  LoadingOutlined,
  PlusOutlined,
} from '@ant-design/icons';
import { Popconfirm } from 'antd';

import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';

import PreviewColor from '../PreviewColor';
import { usePreviewLabels } from '../usePreviewLabels';

import type { CollisionPair } from './collision';
import { detach, jointFor, removeInstance, reposition, setAngle, turn } from './kinematics';
import styles from './Lab.module.scss';
import { Thumbnail } from './Library';
import { size } from './partLabels';
import { emptyAssembly, withoutAssembly } from './project';
import type { Assembly, Part, Vec3 } from './types';
import type useProject from './useProject';
import type { Pick } from './viewTypes';

interface InspectorProps {
  draftAngle?: number;
  focus: null | Pick;
  library: Map<string, Part>;
  model: ReturnType<typeof useProject>;
  names: Map<string, string>;
  onPick: (pick: Pick) => void;
  onPreview: (next: Assembly | null) => void;
  onSelect: (id: string) => void;
  pairs: CollisionPair[] | null | undefined;
  selected: string;
}

function Field({
  disabled,
  label,
  onChange,
  value,
}: {
  disabled?: boolean;
  label: string;
  onChange: (n: number) => void;
  value: number;
}) {
  const shown = Math.round(value * 1000) / 1000;

  return (
    <label className={styles.field}>
      {label}
      <input
        aria-label={label}
        defaultValue={shown}
        disabled={disabled}
        key={shown}
        onBlur={(event) => {
          const n = event.currentTarget.valueAsNumber;

          if (!Number.isFinite(n) || Math.abs(n) > 100000) event.currentTarget.value = String(shown);
          else if (n !== shown) onChange(n);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur();
        }}
        step="any"
        type="number"
      />
    </label>
  );
}

const axes: Vec3[] = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
];

export default function Inspector({
  draftAngle,
  focus,
  library,
  model,
  names,
  onPick,
  onPreview,
  onSelect,
  pairs,
  selected,
}: InspectorProps) {
  const { assembly: lang, paint } = usePreviewLabels();
  const { assembly, project, save, select, tooLarge, update } = model;
  const [editing, setEditing] = useState(false);
  const [degrees, setDegrees] = useState(90);

  const { instances, joints } = assembly;
  const item = instances.find((i) => i.id === selected);
  const part = item && library.get(item.partId);
  const locked = joints.some((j) => j.child === selected);
  const link = focus && jointFor(assembly, focus.id, focus.anchor);
  const missing = instances.some((i) => !library.has(i.partId));
  const status = missing
    ? lang.missing
    : pairs === null
      ? lang.unavailable
      : pairs === undefined
        ? lang.checking
        : pairs.length
          ? lang.conflict + ' · ' + pairs.length
          : lang.clear;
  const choose = (id: string) => {
    select(id);
    onSelect('');
    setEditing(false);
  };
  const create = () => {
    let index = project.assemblies.length + 1;
    const existing = new Set(project.assemblies.map((a) => a.name));

    while (existing.has(lang.assembly + ' ' + index)) index++;

    const next = emptyAssembly(lang.assembly + ' ' + index);

    save({ ...project, active: next.id, assemblies: [...project.assemblies, next] });
    onSelect('');
    setEditing(true);
  };
  // Imported kits and user-created assemblies can share a name. Reserve
  // explicit names before assigning suffixes to the repeated entries.
  const labels = useMemo(() => {
    const taken = new Set(project.assemblies.map((a) => a.name));
    const copies = new Map<string, number>();

    return project.assemblies.map(({ name }) => {
      let index = copies.get(name) ?? 0;
      let label = name;

      if (index) {
        do {
          label = name + ' (' + ++index + ')';
        } while (taken.has(label));
        taken.add(label);
      } else {
        index = 1;
      }

      copies.set(name, index);

      return label;
    });
  }, [project.assemblies]);
  const canvases = useCanvasesStore((state) => state.canvases);
  const titles = useMemo(() => {
    const byCanvas = new Map(canvases.map(({ id, name }) => [id, name]));
    const totals = new Map<string, number>();
    const copies = new Map<string, number>();

    for (const { partId } of instances) totals.set(partId, (totals.get(partId) ?? 0) + 1);

    return new Map(
      instances.map(({ id, partId }) => {
        const source = library.get(partId);
        const name = names.get(partId) ?? lang.missing;
        const index = (copies.get(partId) ?? 0) + 1;
        const prefix = source && canvases.length > 1 ? byCanvas.get(source.canvasId) + ' · ' : '';
        const suffix = totals.get(partId)! > 1 ? ' (' + index + ')' : '';

        copies.set(partId, index);

        return [id, prefix + name + suffix];
      }),
    );
  }, [canvases, instances, lang.missing, library, names]);
  const title = (id: string) => titles.get(id);
  const commitAngle = (angle: number) => {
    onPreview(null);

    if (link && angle !== link.angle) update(setAngle(assembly, link, angle));
  };
  // A keyup (for example Tab) can arrive on the slider without a change.
  // Commit only a preview produced by its own input event.
  const commitPreview = () => {
    if (draftAngle !== undefined) commitAngle(draftAngle);
  };
  const changeItem = (next: Assembly) => {
    update(next);
    onSelect('');
  };
  const warning = missing || pairs === null || Boolean(pairs?.length);
  const clashing = new Set(pairs?.flat());

  return (
    <aside aria-label={lang.assembly} className={styles.inspector}>
      <section>
        <div className={styles.heading}>
          <h2>{lang.assembly}</h2>
          <button aria-label={lang.create} id="assembly-new" onClick={create} title={lang.create} type="button">
            <PlusOutlined />
          </button>
        </div>
        <div className={styles.choose}>
          {editing ? (
            <input
              aria-label={lang.rename}
              autoFocus
              defaultValue={assembly.name}
              maxLength={64}
              onBlur={(e) => {
                const name = e.target.value.trim();

                setEditing(false);

                if (name && name !== assembly.name) update({ ...assembly, name });
              }}
              onFocus={(e) => e.target.select()}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur();
              }}
            />
          ) : (
            <select
              aria-label={lang.assembly}
              id="assembly-select"
              onChange={(e) => choose(e.target.value)}
              value={assembly.id}
            >
              {project.assemblies.map((a, i) => (
                <option key={a.id} value={a.id}>
                  {labels[i]}
                </option>
              ))}
            </select>
          )}
          <button aria-label={lang.rename} onClick={() => setEditing(true)} title={lang.rename} type="button">
            <EditOutlined />
          </button>
          {project.assemblies.length > 1 && (
            <Popconfirm
              onConfirm={() => {
                save(withoutAssembly(project, assembly.id));
                onSelect('');
              }}
              title={lang.delete_confirm}
            >
              <button aria-label={lang.delete} title={lang.delete} type="button">
                <DeleteOutlined />
              </button>
            </Popconfirm>
          )}
        </div>
        {tooLarge && <p role="alert">{lang.limit}</p>}
        {!!instances.length && (
          <div
            className={warning ? styles.warning : pairs ? styles.check : styles.checking}
            id="assembly-fit-status"
            role="status"
          >
            {warning ? <ExclamationCircleOutlined /> : pairs ? <CheckCircleOutlined /> : <LoadingOutlined />}
            {status}
          </div>
        )}
        {pairs && pairs.length > 0 && (
          <div className={styles.pairs}>
            {pairs.slice(0, 12).map(([a, b]) => (
              <button key={a + '-' + b} onClick={() => onSelect(selected === a ? b : a)} type="button">
                {title(a)} ↔ {title(b)}
              </button>
            ))}
          </div>
        )}
      </section>
      <section>
        <h3>
          {lang.instances}
          <small>{instances.length}</small>
        </h3>
        {!instances.length && <p>{lang.insert_hint}</p>}
        <div className={styles.instances}>
          {instances.map((i) => {
            const shape = library.get(i.partId);

            return (
              <button
                aria-pressed={i.id === selected}
                data-instance={i.id}
                key={i.id}
                onClick={() => onSelect(i.id)}
                title={title(i.id)}
                type="button"
              >
                {shape && <Thumbnail color={i.color} part={shape} />}
                <span>{title(i.id)}</span>
                {clashing.has(i.id) && <ExclamationCircleOutlined className={styles.red} />}
              </button>
            );
          })}
        </div>
      </section>
      {item && (
        <section>
          <div className={styles.heading}>
            <h3>{title(item.id)}</h3>
            <button
              aria-label={lang.remove}
              onClick={() => changeItem(removeInstance(assembly, item.id))}
              title={lang.remove}
              type="button"
            >
              <DeleteOutlined />
            </button>
          </div>
          {part && (
            <>
              <small>{size(part)}</small>
              <div className={styles.heading}>
                <h4>{paint.color}</h4>
                <PreviewColor
                  base={part.sheets.at(-1)!.color}
                  color={item.color}
                  key={item.id}
                  label={paint.color}
                  onChange={(color) => {
                    if (color !== item.color) {
                      update({ ...assembly, instances: instances.map((i) => (i === item ? { ...i, color } : i)) });
                    }
                  }}
                />
              </div>
            </>
          )}
          {locked && <p>{lang.locked}</p>}
          <h4>{lang.position}</h4>
          <div className={styles.coordinates}>
            {axes.map((_, i) => (
              <Field
                disabled={locked}
                key={i}
                label={'XYZ'[i]}
                onChange={(n) => {
                  const p: Vec3 = [...item.position];

                  p[i] = n;
                  update(reposition(assembly, item.id, p));
                }}
                value={item.position[i]}
              />
            ))}
          </div>
          <div className={styles.rotate}>
            <Field disabled={locked} label="°" onChange={setDegrees} value={degrees} />
            {axes.map((axis, i) => (
              <button
                disabled={locked}
                key={i}
                onClick={() => update(turn(assembly, item, axis, degrees))}
                title={lang.rotate + ' ' + 'XYZ'[i]}
                type="button"
              >
                ↻ {'XYZ'[i]}
              </button>
            ))}
          </div>
        </section>
      )}
      {item && (
        <section>
          <h3>
            {lang.anchors}
            <small>{item.anchors.length}</small>
          </h3>
          {!item.anchors.length && <p>{lang.no_anchors}</p>}
          <div className={styles.anchors}>
            {item.anchors.map((a, i) => {
              const connected = jointFor(assembly, item.id, a.id);

              return (
                <div className={styles.row} key={a.id}>
                  <button
                    aria-pressed={focus?.id === item.id && focus.anchor === a.id}
                    data-anchor={a.id}
                    onClick={() => onPick({ anchor: a.id, id: item.id })}
                    type="button"
                  >
                    <AimOutlined />
                    {lang.anchor} {i + 1} {connected ? ' · ' + (connected.revolute ? lang.hinge : lang.fixed) : ''}
                  </button>
                  {!connected && (
                    <button
                      aria-label={lang.remove + ' ' + lang.anchor}
                      onClick={() =>
                        update({
                          ...assembly,
                          instances: instances.map((ins) =>
                            ins === item ? { ...ins, anchors: ins.anchors.filter((anchor) => anchor !== a) } : ins,
                          ),
                        })
                      }
                      type="button"
                    >
                      <DeleteOutlined />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
      {link && (
        <section key={link.childAnchor}>
          <h3>{lang.joints}</h3>
          <p>
            {title(link.child)} → {title(link.parent)}
          </p>
          <div className={styles.row}>
            <button
              aria-pressed={!link.revolute}
              onClick={() =>
                update({ ...assembly, joints: joints.map((j) => (j === link ? { ...j, revolute: false } : j)) })
              }
              type="button"
            >
              {lang.fixed}
            </button>
            <button
              aria-pressed={link.revolute}
              onClick={() =>
                update({ ...assembly, joints: joints.map((j) => (j === link ? { ...j, revolute: true } : j)) })
              }
              type="button"
            >
              {lang.hinge}
            </button>
          </div>
          {link.revolute && (
            <>
              <Field label={lang.joint_angle + ' °'} onChange={commitAngle} value={draftAngle ?? link.angle} />
              <input
                aria-label={lang.joint_angle}
                id="assembly-angle"
                max={180}
                min={-180}
                onChange={(e) => onPreview(setAngle(assembly, link, e.currentTarget.valueAsNumber))}
                onKeyUp={commitPreview}
                onPointerCancel={(e) => {
                  e.currentTarget.value = String(link.angle);
                  onPreview(null);
                }}
                onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
                onPointerUp={commitPreview}
                step={1}
                type="range"
                value={draftAngle ?? link.angle}
              />
            </>
          )}
          <button onClick={() => update(detach(assembly, link))} type="button">
            {lang.detach}
          </button>
        </section>
      )}
    </aside>
  );
}
