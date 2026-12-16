import React, { useState } from 'react';

import { DownOutlined, FolderOpenOutlined, InfoCircleOutlined, SaveOutlined } from '@ant-design/icons';
import { Button, Select, Tooltip } from 'antd';

import { roleLabels } from './labels';
import styles from './PcbPrototype.module.scss';
import type { Issue, Machine, Project, Result, Step, Translate } from './project';
import type { Layer, Side } from './types';

export function HistoryArrow({ redo = false }: { redo?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      fill="none"
      height="16"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.5"
      viewBox="0 0 16 16"
      width="16"
    >
      <path d="m6 2-4 4 4 4M2 6h8a4 4 0 0 1 0 8H7" transform={redo ? 'translate(16 0) scale(-1 1)' : undefined} />
    </svg>
  );
}

function FileName({ name }: { name: string }) {
  const dot = name.lastIndexOf('.');

  if (dot < 1 || name.length - dot > 9) return <span>{name}</span>;

  return (
    <span className={styles.fileName}>
      <span>{name.slice(0, dot)}</span>
      {name.slice(dot)}
    </span>
  );
}

interface TitleProps {
  canRedo: boolean;
  canUndo: boolean;
  dirty: boolean;
  loading: boolean;
  onImport: () => void;
  onMove: (back: boolean) => void;
  onSave: () => void;
  project: null | Project;
  t: Translate;
}

export function Title({ canRedo, canUndo, dirty, loading, onImport, onMove, onSave, project, t }: TitleProps) {
  const undo = t('Undo', '復原'),
    redo = t('Redo', '重做');
  const save = t('Save project', '儲存專案'),
    open = t('Import files', '匯入檔案');

  return (
    <div className={styles.title}>
      <svg
        aria-hidden="true"
        className={styles.logo}
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.6"
        viewBox="0 0 28 28"
      >
        <path d="M6 3h14l5 5v14a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3Z" />
        <path d="M3 15h5l5-5h2m-2 15v-5l5-5h7" />
        <circle cx="17.5" cy="10" r="2.2" />
        <circle cx="8" cy="20" r="1.2" />
        <circle cx="8" cy="8" r="1.2" />
        <circle cx="20" cy="20" r="1.2" />
      </svg>
      <span className={styles.appName}>{t('PCB Prototype', 'PCB 打樣')}</span>
      {project && (
        <>
          <span className={styles.titleDivider} />
          <span className={styles.titleName} title={project.name}>
            {project.name}
          </span>
          <Tooltip title={t('Revision ', '修訂版 ') + project.revision + ' · ' + project.snapshot.slice(0, 8)}>
            <span className={styles.revision}>R{project.revision}</span>
          </Tooltip>
          {dirty && (
            <span className={styles.edited} title={t('Unsaved changes', '尚未儲存的變更')}>
              {t('Edited', '已編輯')}
            </span>
          )}
          <div
            className={styles.tools}
            onMouseDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
          >
            <Tooltip title={undo}>
              <Button
                aria-label={undo}
                disabled={!canUndo}
                icon={<HistoryArrow />}
                onClick={() => onMove(true)}
                type="text"
              />
            </Tooltip>
            <Tooltip title={redo}>
              <Button
                aria-label={redo}
                disabled={!canRedo}
                icon={<HistoryArrow redo />}
                onClick={() => onMove(false)}
                type="text"
              />
            </Tooltip>
            <span className={styles.titleDivider} />
            <Button
              aria-label={open}
              disabled={loading}
              icon={<FolderOpenOutlined />}
              onClick={onImport}
              title={open}
              type="text"
            >
              <span className={styles.toolLabel}>{open}</span>
            </Button>
            <Button aria-label={save} icon={<SaveOutlined />} onClick={onSave} title={save}>
              <span className={styles.toolLabel}>{save}</span>
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

interface RailProps {
  issues: Issue[];
  labels: Record<Step, string>;
  onGo: (key: Step) => void;
  onLayer: (layer: Layer) => void;
  onMachine: (machine: Machine) => void;
  project: Project;
  result: Result;
  side: Side;
  step: Step;
  steps: Step[];
  t: Translate;
}
export function Rail({ issues, labels, onGo, onLayer, onMachine, project, result, side, step, steps, t }: RailProps) {
  const [expanded, setExpanded] = useState(true);
  const { bounds } = result.faces[side];
  const dims = +bounds.width.toFixed(3) + ' × ' + +bounds.height.toFixed(3) + ' mm';
  const roleNames = roleLabels(t);
  const sources = t('Source files', '來源檔案');
  const both = result.sides.length === 2;

  return (
    <aside aria-label={t('PCB workflow', 'PCB 打樣流程')} className={styles.nav}>
      <div className={styles.layoutHeading}>
        <h3>{t('Workflow', '操作流程')}</h3>
        <span>
          {steps.indexOf(step) + 1} / {steps.length}
        </span>
      </div>
      <nav className={styles.steps}>
        {steps.map((key, i) => {
          const pending = issues.filter((q) => q.step === key).length;

          return (
            <button
              aria-current={step === key ? 'step' : undefined}
              aria-label={labels[key]}
              className={styles.step}
              data-step={key}
              key={key}
              onClick={() => onGo(key)}
              title={labels[key]}
              type="button"
            >
              <span className={styles.stepIndex}>{i + 1}</span>
              <span className={styles.stepName}>{labels[key]}</span>
              {pending > 0 && (
                <span aria-label={pending + t(' open checks', ' 個待處理項目')} className={styles.count}>
                  {pending > 99 ? '99+' : pending}
                </span>
              )}
            </button>
          );
        })}
      </nav>
      <section className={styles.sourceList}>
        <button aria-expanded={expanded} className={styles.toggle} onClick={() => setExpanded((v) => !v)} type="button">
          {sources}
          <span>{result.board.layers.length}</span>
          <DownOutlined />
        </button>
        {expanded && (
          <div className={styles.files}>
            {result.board.layers.map((layer, i) => (
              <Tooltip
                key={i}
                mouseEnterDelay={0.45}
                placement="right"
                title={layer.name + ' · ' + roleNames[layer.role]}
              >
                <button
                  aria-label={layer.name}
                  className={styles.file}
                  data-active={step === 'copper' && layer.role === side}
                  onClick={() => onLayer(layer)}
                  type="button"
                >
                  <i className={styles.dot} data-role={layer.role} />
                  <FileName name={layer.name} />
                </button>
              </Tooltip>
            ))}
          </div>
        )}
      </section>
      <div className={styles.navBottom}>
        <div className={styles.specs}>
          <b>{dims}</b>
          <span>
            {both ? t('Double-sided', '雙面板') : t('Single-sided', '單面板')} · {result.holes.length}{' '}
            {t('holes', '孔')}
          </span>
        </div>
        <label className={styles.field}>
          {t('Laser source', '雷射光源')}
          <Select
            aria-label="Laser source"
            onChange={onMachine}
            options={['UV', 'MOPA'].map((value) => ({ label: 'Promark ' + value, value }))}
            value={project.machine}
          />
        </label>
        <small className={styles.disclaimer}>
          <InfoCircleOutlined />
          {t('Geometry only. No machine commands.', '僅產生圖形，不傳送機器指令。')}
        </small>
      </div>
    </aside>
  );
}
