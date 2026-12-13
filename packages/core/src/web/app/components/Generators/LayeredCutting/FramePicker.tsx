import React, { useEffect, useMemo, useRef, useState } from 'react';

import { AppstoreOutlined, FileAddOutlined, PartitionOutlined, SearchOutlined } from '@ant-design/icons';
import { Button, Input } from 'antd';

import { getBuiltinKeyName } from '@core/app/components/dialogs/ElementPanel/Element/elementName';
import ElementPanelContent from '@core/app/components/dialogs/ElementPanel/ElementPanelContent';
import { builtInElements } from '@core/app/constants/element-panel-constants';
import { ElementPanelProvider } from '@core/app/contexts/ElementPanelContext';
import layerManager from '@core/app/svgedit/layer/layerManager';
import selectionManager from '@core/app/svgedit/selection';
import { loadShape, NP_SHAPE_PREFIX } from '@core/helpers/generator/loadShape';
import useI18n from '@core/helpers/useI18n';

import GeneratorField from '../GeneratorField';

import { type Frame, framePath } from './frames';
import type { Labels } from './labels';
import styles from './Layered.module.scss';
import type { Outline } from './outline';
import { canvasObjects, maxFileSize, outlineFromElement, outlineFromSvg } from './outlineSource';

interface FramePickerProps {
  color: string;
  disabled: boolean;
  frame: Frame;
  loading: boolean;
  name: string;
  onLoading: (busy: boolean) => void;
  onSelect: (frame: Frame, outline?: Outline, name?: string) => void;
  outline: null | Outline;
  t: Labels;
}

function Thumbnail({ color, outline }: { color: string; outline: Outline }) {
  return (
    <svg aria-hidden viewBox={`0 0 ${outline.width} ${outline.height}`}>
      <path d={outline.d} fill={color} />
    </svg>
  );
}

type Choice = (value: null | Outline, name: string) => void;
function CanvasList({
  color,
  disabled,
  onChoose,
  t,
}: {
  color: string;
  disabled: boolean;
  onChoose: Choice;
  t: Labels;
}) {
  const [items] = useState(() => canvasObjects(layerManager.getAllLayers(), selectionManager.getSelectedElements()));
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(12);
  const filtered = useMemo(
    () =>
      items.filter(({ layer, name }) =>
        (layer + ' ' + name).toLocaleLowerCase().includes(query.toLocaleLowerCase().trim()),
      ),
    [items, query],
  );
  const visible = useMemo(
    () => filtered.slice(0, limit).map((item) => ({ ...item, outline: item.read() })),
    [filtered, limit],
  );

  if (!items.length) {
    return (
      <span className={styles.hint} role="status">
        {t.frameEmpty}
      </span>
    );
  }

  return (
    <div className={styles.canvasList}>
      <span className={styles.hint}>{t.frameHint}</span>
      {items.length > 6 && (
        <Input
          allowClear
          aria-label={t.frameFilter}
          onChange={(e) => {
            setQuery(e.target.value);
            setLimit(12);
          }}
          placeholder={t.frameFilter}
          prefix={<SearchOutlined />}
          value={query}
        />
      )}
      <div className={styles.objects}>
        {visible.map(({ layer, name, outline, selected }, i) => (
          <button
            disabled={disabled || !outline}
            key={i}
            onClick={() => onChoose(outline, name)}
            title={outline ? layer + ' · ' + name : t.frameError}
            type="button"
          >
            {outline ? <Thumbnail color={color} outline={outline} /> : <span>—</span>}
            <span>
              {name}
              <small>
                {selected ? t.selected + ' · ' : ''}
                {layer}
              </small>
            </span>
          </button>
        ))}
      </div>
      {!visible.length && (
        <span className={styles.hint} role="status">
          {t.noResults}
        </span>
      )}
      {visible.some((row) => !row.outline) && <span className={styles.hint}>{t.frameError}</span>}
      {filtered.length > limit && (
        <Button onClick={() => setLimit((n) => n + 12)} size="small" type="link">
          {t.more}
        </Button>
      )}
    </div>
  );
}

async function elementOutline(key: string) {
  const native = builtInElements[key.split('/').at(-1)!];

  if (native) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', native.element);

    for (const [k, v] of Object.entries(native.attr)) node.setAttribute(k, Array.isArray(v) ? v.join(' ') : String(v));

    return outlineFromElement(node);
  }

  return outlineFromSvg((await loadShape(key)) ?? '');
}

export default function FramePicker({
  color,
  disabled,
  frame,
  loading,
  name,
  onLoading,
  onSelect,
  outline,
  t,
}: FramePickerProps) {
  const lang = useI18n();
  const [panel, setPanel] = useState<'canvas' | 'elements' | null>(null);
  const [error, setError] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const request = useRef(0);

  useEffect(
    () => () => {
      request.current++;
      onLoading(false);
    },
    [onLoading],
  );

  const select = (value: Frame, shape?: Outline, label?: string) => {
    setPanel(null);
    setError(false);
    onSelect(value, shape, label);
  };
  const choose: Choice = (shape, label) => {
    if (!shape) {
      setError(true);

      return;
    }

    select('custom', shape, label);
  };
  const load = async (read: () => Promise<null | Outline>, label: string) => {
    const id = ++request.current;

    onLoading(true);
    setError(false);
    try {
      const result = await read();

      if (request.current === id) choose(result, label);
    } catch {
      if (request.current === id) setError(true);
    } finally {
      if (request.current === id) onLoading(false);
    }
  };
  const blocked = disabled || loading;

  return (
    <GeneratorField group id="layered-form" label={t.form}>
      {(control) => (
        <div {...control} className={styles.framePicker} role="group">
          <div className={styles.frames}>
            {(['rectangle', 'rounded', 'eagle', 'bear'] as const).map((value) => (
              <button
                aria-pressed={frame === value}
                disabled={blocked}
                key={value}
                onClick={() => select(value)}
                type="button"
              >
                <svg aria-hidden viewBox="0 0 240 160">
                  <path d={framePath(value)} fill={color} />
                </svg>
                {t[value]}
              </button>
            ))}
          </div>
          {outline && (
            <button
              aria-pressed={frame === 'custom'}
              className={styles.chosen}
              disabled={blocked}
              onClick={() => select('custom')}
              type="button"
            >
              <Thumbnail color={color} outline={outline} />
              <span>
                {name}
                <small>{t.outline}</small>
              </span>
            </button>
          )}
          <div className={styles.sources}>
            <Button
              aria-expanded={panel === 'canvas'}
              disabled={blocked}
              icon={<PartitionOutlined />}
              onClick={() => {
                setError(false);
                setPanel(panel === 'canvas' ? null : 'canvas');
              }}
            >
              {t.canvas}
            </Button>
            <Button
              disabled={blocked}
              icon={<AppstoreOutlined />}
              onClick={() => {
                setError(false);
                setPanel('elements');
              }}
              ref={opener}
            >
              {t.elements}
            </Button>
            <Button disabled={blocked} icon={<FileAddOutlined />} onClick={() => file.current?.click()}>
              {t.openSvg}
            </Button>
          </div>
          <input
            accept=".svg,image/svg+xml"
            aria-label={t.openSvg}
            hidden
            onChange={(event) => {
              const svg = event.target.files?.[0];

              event.target.value = '';

              if (svg) {
                void load(async () => (svg.size <= maxFileSize ? outlineFromSvg(await svg.text()) : null), svg.name);
              }
            }}
            ref={file}
            type="file"
          />
          {loading && (
            <span className={styles.hint} role="status">
              {t.pending}
            </span>
          )}
          {error && (
            <span className={styles.error} role="alert">
              {t.frameError}
            </span>
          )}
          {panel === 'canvas' ? (
            <CanvasList color={color} disabled={blocked} onChoose={choose} t={t} />
          ) : (
            frame === 'custom' && outline?.omitted && <span className={styles.hint}>{t.frameOmitted}</span>
          )}
          {panel === 'elements' && (
            <ElementPanelProvider
              closeOnSelect
              onClose={() => {
                request.current++;
                onLoading(false);
                setPanel(null);
                opener.current?.focus();
              }}
              onElementSelect={(key) =>
                load(
                  () => elementOutline(key),
                  key.startsWith(NP_SHAPE_PREFIX) ? t.elements : getBuiltinKeyName(key, lang),
                )
              }
              open
            >
              <ElementPanelContent drawerPlacement="right" />
            </ElementPanelProvider>
          )}
        </div>
      )}
    </GeneratorField>
  );
}
