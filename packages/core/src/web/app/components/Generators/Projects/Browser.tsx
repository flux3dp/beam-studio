import React, { use, useEffect, useRef, useState } from 'react';

import { AppstoreOutlined, LeftOutlined, SearchOutlined } from '@ant-design/icons';
import type { InputRef } from 'antd';
import { Button, Input, Segmented, Spin } from 'antd';

import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { DrawerExit } from '@core/app/widgets/drawerExit';
import { isInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';

import GeneratorArtwork from '../GeneratorArtwork';
import type { GeneratorConfig } from '../generators.config';

import styles from './Browser.module.scss';
import { families, inFamily, matches, searchProjects } from './catalog';
import type { Family } from './catalog';
import Drawing from './Drawing';
import { layerTools } from './layerTools';
import type { LayerTool } from './layerTools';
import { loadDialog, loadSamples } from './lazy';
import { loadLayerTool } from './openLayerTool';
import type { Plan, Project } from './types';
import useProjectLabels from './useProjectLabels';

function Sample({ project }: { project: Project }) {
  const [plan, setPlan] = useState<null | Plan | undefined>();

  useEffect(() => {
    let current = true;
    const load = async () => {
      try {
        const { getSample } = await loadSamples();

        if (!current) return;

        const result = await getSample(project);

        if (current) setPlan('build' in result ? result.build : null);
      } catch {
        if (current) setPlan(null);
      }
    };

    void load();

    return () => {
      current = false;
    };
  }, [project]);

  if (plan === undefined) return <Spin delay={200} size="small" />;

  return plan ? <Drawing plan={plan} /> : <AppstoreOutlined />;
}

interface BrowserProps {
  generators: GeneratorConfig[];
  listClass: string;
  onClose: () => void;
  onNavigate?: () => void;
  renderTool: (generator: GeneratorConfig) => React.ReactNode;
  restricted?: boolean;
}

export default function Browser({ generators, listClass, onClose, onNavigate, renderTool, restricted }: BrowserProps) {
  const waitForExit = use(DrawerExit);
  const { lang, locale, t } = useProjectLabels();
  const [section, setSection] = useState('tools');
  const [family, setFamily] = useState<Family>();
  const [filter, setFilter] = useState<Family>();
  const [query, setQuery] = useState('');
  const [failed, setFailed] = useState(false);
  const pending = useRef<symbol | undefined>(undefined);
  const input = useRef<InputRef>(null);
  const list = useRef<HTMLDivElement>(null);
  const focusReturn = useRef<null | string>(null);
  const search = query.trim();
  const { generators: labels } = lang;
  const tools = generators.filter(
    (g) => !search || matches(search, g.id, labels[g.titleKey], labels.descriptions[g.descriptionKey]),
  );
  const hits = search ? searchProjects(search) : family ? inFamily(family) : [];
  const designs = filter ? hits.filter((p) => filter.ids.includes(p.id)) : hits;
  const results = Boolean(search);
  const showTools = !filter && (results || section === 'tools');
  const groupResults = results && designs.length > 8;
  const showFamilies = groupResults || (!results && !showTools && !family);
  const current = results ? filter : family;
  const specials =
    current || (!results && showTools)
      ? []
      : layerTools.filter((tool) => !search || matches(search, ...tool.name, ...tool.description, tool.keywords));
  const changeQuery = (value: string) => {
    setFilter(undefined);
    setQuery(value);
  };

  useEffect(() => {
    const node = list.current;

    if (!node) return;

    node.scrollTop = 0;
    onNavigate?.();

    if (focusReturn.current) {
      node.querySelector<HTMLElement>(focusReturn.current)?.focus();
      focusReturn.current = null;
    }

    return () => {
      pending.current = undefined;
    };
  }, [section, family, filter, search, restricted, onNavigate]);

  const open = async (project: LayerTool | Project) => {
    if (pending.current) return;

    const token = Symbol(project.id);
    let closing = false;

    pending.current = token;

    const cancel = () => {
      if (pending.current === token) pending.current = undefined;
    };
    const unwatchDrawer = useCanvasStore.subscribe((s, previous) => {
      if (closing && previous.drawerMode === 'generator' && s.drawerMode === 'none' && s.mode === previous.mode) return;

      if (s.drawerMode !== previous.drawerMode || s.mode !== previous.mode) cancel();
    });
    const unwatchCanvas = useCanvasesStore.subscribe((s) => s.activeCanvasId, cancel);

    setFailed(false);
    try {
      let launch: () => void;

      if ('fields' in project) {
        const { showProject } = await loadDialog();

        launch = () => showProject(project);
      } else {
        launch = await loadLayerTool(project.id);
      }

      if (
        pending.current !== token ||
        !list.current ||
        isInnerEngravingActive() ||
        useCanvasStore.getState().drawerMode !== 'generator'
      ) {
        return;
      }

      if (waitForExit) {
        closing = true;

        const closed = waitForExit();

        onClose();

        if (!(await closed) || pending.current !== token || !list.current || isInnerEngravingActive()) return;

        launch();
      } else {
        launch();
        onClose();
      }
    } catch (error) {
      console.error('Could not open generator', error);

      if (pending.current === token) setFailed(true);
    } finally {
      unwatchCanvas();
      unwatchDrawer();
      cancel();
    }
  };
  const back = () => {
    focusReturn.current = `[data-family="${current?.id}"]`;

    if (filter) setFilter(undefined);
    else setFamily(undefined);
  };
  const handleEscape = (event: React.KeyboardEvent) => {
    if (event.key !== 'Escape' || event.nativeEvent.isComposing || (!query && !family)) return;

    event.stopPropagation();

    if (filter) {
      back();
    } else if (query) {
      changeQuery('');
      input.current?.focus();
    } else {
      back();
    }
  };

  if (restricted) return <div className={listClass}>{generators.map(renderTool)}</div>;

  return (
    <>
      <div className={styles.controls}>
        <Input
          allowClear
          aria-label={t.search}
          onChange={(event) => changeQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;

            handleEscape(event);

            if (
              event.key === 'Enter' &&
              results &&
              (showTools ? tools.length : 0) + designs.length + specials.length === 1
            ) {
              event.preventDefault();
              list.current
                ?.querySelector<HTMLElement>('[data-project], [data-special], [aria-labelledby][role="button"]')
                ?.click();
            }
          }}
          placeholder={t.search}
          prefix={<SearchOutlined />}
          ref={input}
          value={query}
        />
        {!results && (
          <Segmented
            block
            onChange={(value) => {
              setSection(String(value));
              setFamily(undefined);
            }}
            options={[
              { label: t.tools, value: 'tools' },
              { label: t.browse, value: 'projects' },
            ]}
            value={section}
          />
        )}
      </div>
      <div className={listClass} onKeyDown={handleEscape} ref={list}>
        {results && !tools.length && !designs.length && !specials.length && (
          <div className={styles.empty}>
            <span role="status">{t.empty}</span>
            <Button onClick={() => changeQuery('')} type="link">
              {t.clear}
            </Button>
          </div>
        )}
        {showTools && tools.map(renderTool)}
        {results && !current && designs.length + specials.length > 0 && (
          <span className={styles.results}>
            {t.browse} · {designs.length + specials.length}
          </span>
        )}
        {specials.length > 0 && (
          <div className={styles.grid}>
            {specials.map((tool) => (
              <button
                className={styles.family}
                data-special={tool.id}
                key={tool.id}
                onClick={() => void open(tool)}
                type="button"
              >
                <GeneratorArtwork id={tool.id} />
                <strong>{tool.name[locale]}</strong>
                <span className={styles.description}>{tool.description[locale]}</span>
              </button>
            ))}
          </div>
        )}
        {showFamilies && (
          <div className={styles.grid}>
            {families.map((group) => {
              const matched = groupResults ? hits.filter((p) => group.ids.includes(p.id)) : null;

              if (!matched?.length && groupResults) return null;

              const summary =
                matched && matched.length <= 2
                  ? matched.map((p) => p.name[locale]).join(locale ? '、' : ', ')
                  : group.summary[locale];

              return (
                <button
                  className={styles.family}
                  data-family={group.id}
                  key={group.id}
                  onClick={() => {
                    focusReturn.current = '[data-project]';

                    if (groupResults) setFilter(group);
                    else setFamily(group);
                  }}
                  type="button"
                >
                  <img alt="" draggable={false} src={`core-img/generators/projects/${group.id}.webp`} />
                  <strong>
                    {group.title[locale]}
                    {matched && ` · ${matched.length}`}
                  </strong>
                  <span className={styles.description}>{summary}</span>
                </button>
              );
            })}
          </div>
        )}
        {current && (
          <div className={styles.back}>
            <Button aria-label={t.back} icon={<LeftOutlined />} onClick={back} type="text" />
            <strong>{current.title[locale]}</strong>
          </div>
        )}
        {failed && <span role="alert">{lang.recipe_generator.errors.build_failed}</span>}
        {!groupResults && designs.length > 0 && (
          <div className={styles.grid}>
            {designs.map((project) => (
              <button
                className={styles.project}
                data-project={project.id}
                key={project.id}
                onClick={() => void open(project)}
                type="button"
              >
                <span aria-hidden className={styles.sample}>
                  <Sample project={project} />
                </span>
                <strong>{project.name[locale]}</strong>
                <span className={styles.description}>{project.description[locale]}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
