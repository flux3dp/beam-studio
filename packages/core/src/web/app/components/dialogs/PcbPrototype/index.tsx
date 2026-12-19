import React, { useEffect, useMemo, useRef, useState } from 'react';

import {
  ArrowRightOutlined,
  CheckCircleFilled,
  DownloadOutlined,
  LeftOutlined,
  WarningFilled,
} from '@ant-design/icons';
import { Alert, Button, ConfigProvider, Input, Modal, Spin } from 'antd';

import DraggableModal from '@core/app/widgets/DraggableModal';
import { getActiveLang } from '@core/helpers/i18n';
import isWeb from '@core/helpers/is-web';
import dialog from '@core/implementations/dialog';

import { AlignmentPanel } from './alignment';
import { centerShift, clearMeasurements, solveRegistration } from './alignment/registration';
import { checkLabel } from './checkLabels';
import { outputFace } from './compile';
import { buildHandoff, holeCsv, removalSvg } from './handoff';
import { HolesPanel } from './HolesPanel';
import { groupChecks, inspection } from './inspection';
import { externalCount, sideLabels } from './labels';
import { BoardPanel, CopperPanel } from './Panels';
import styles from './PcbPrototype.module.scss';
import type { Issue, Project, Step, Translate } from './project';
import { identity as cryptoId, loadProject, newProject, revise, saveProject } from './project';
import { outerName, readSources } from './reader/archive';
import { HoleStats, Schedule } from './Schedule';
import sensor from './sensor.json';
import { Start } from './Start';
import { StockPanel } from './stock';
import { getTransferBlock, transferToCanvas } from './transfer';
import type { Point, Side } from './types';
import { useCompilation } from './useCompilation';
import Viewport from './viewport';
import { Rail, Title } from './Workspace';

interface Props {
  initialFiles: File[];
  onClose: () => void;
}

export default function PcbPrototype({ initialFiles, onClose }: Props) {
  const zh = getActiveLang().startsWith('zh');
  const t: Translate = (en, tw) => (zh ? tw : en);
  const [modal, contextHolder] = Modal.useModal();
  const [project, setProject] = useState<null | Project>(null);
  const [step, setStep] = useState<Step>('files');
  const [side, setSide] = useState<Side>('top');
  const [history, setHistory] = useState<Project[]>([]);
  const [future, setFuture] = useState<Project[]>([]);
  const [reviewed, setReviewed] = useState('');
  const [reopened, setReopened] = useState(false);
  const [saved, setSaved] = useState('');
  const [message, setMessage] = useState('');
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<number>();
  const workspace = useRef<HTMLDivElement>(null);
  const [reviewHoles, setReviewHoles] = useState<Set<number>>();
  const [initialGroup, setInitialGroup] = useState<number>();
  const [issueCount, setIssueCount] = useState(10);
  const [highlight, setHighlight] = useState<Point[]>([]);
  const picker = useRef<HTMLInputElement>(null);
  const fields = useRef<HTMLDivElement>(null);
  const operation = useRef(0);
  const editingField = useRef<'lot' | 'material' | 'notes' | null>(null);
  const endTextEdit = () => {
    editingField.current = null;
  };
  const { busy, error, result } = useCompilation(project);
  const current = result?.sides.includes(side) ? side : (result?.sides[0] ?? 'top');
  const other = current === 'top' ? 'bottom' : 'top';
  const geometry = result?.faces[current];
  const bounds = geometry?.bounds;
  const issues = useMemo(() => (result ? groupChecks(result) : []), [result]);
  const ready = Boolean(
    project && result && project.snapshot === result.snapshot && !error && !busy && !loading && !issues.length,
  );
  const signed = ready && project?.snapshot === reviewed;
  const dirty = !!project && saved !== project.snapshot;
  const bottom = result?.sides.includes('bottom');
  const steps: Step[] = ['files', 'copper', 'holes'];

  if (bottom) steps.push('alignment');

  steps.push('review');

  const fit = project && bounds && bottom ? solveRegistration(project.alignment, bounds) : undefined;
  const block = project && signed ? getTransferBlock(project.machine, project.lens) : undefined;
  const labels = {
    alignment: t('Flip & align', '翻面與對位'),
    copper: t('Copper', '銅層加工'),
    files: t('Board setup', '板材與檔案'),
    holes: t('Holes', '鑽孔'),
    review: t('Review', '檢查與匯出'),
  };
  const holes = result?.holes ?? [];

  const rows = result?.drills.rows ?? [];
  const view = useMemo(
    () => (project && result ? inspection(project, result, current, step === 'review') : undefined),
    [project, result, current, step],
  );
  const selectHole = (index: number, group?: number[]) => {
    if (step !== 'holes') go('holes');

    setReviewHoles(undefined);
    setSelected(group ? undefined : index);
    setHighlight(
      (group ?? [index])
        .slice(0, 200)
        .map((i) => holes[i])
        .filter(Boolean),
    );
  };

  function go(next: Step, points: Point[] = []) {
    setSelected(undefined);
    setInitialGroup(undefined);
    setReviewHoles(undefined);

    if (next === 'alignment') setReopened(false);

    setIssueCount(10);

    if (next === 'alignment') setSide('bottom');

    setStep(next);
    setHighlight(points);

    if (fields.current) fields.current.scrollTop = 0;
  }
  function jump(layer?: string) {
    requestAnimationFrame(() => {
      const panel = fields.current;
      const target = layer
        ? Array.from(panel?.querySelectorAll<HTMLElement>('[data-pcb-layer]') ?? []).find(
            (el) => el.dataset.pcbLayer === layer,
          )
        : panel?.querySelector('[data-pcb-notes]');

      target?.scrollIntoView({ block: 'center' });
      target?.querySelector<HTMLElement>('input,textarea')?.focus({ preventScroll: true });
    });
  }
  function focus(q: Issue) {
    if (q.side) setSide(q.side);

    go(q.step, q.points?.slice(0, 200));

    if (q.layer) jump(q.layer);

    if (q.group && q.instruction) {
      const key = q.instruction.startsWith('Assign ')
        ? 'intent'
        : q.instruction.startsWith('Choose ')
          ? 'connection'
          : 'reason';

      requestAnimationFrame(() => {
        const target = fields.current?.querySelector<HTMLElement>('[data-drill-field="' + key + '"]');

        target?.scrollIntoView({ block: 'center' });
        target?.querySelector<HTMLElement>('input,textarea')?.focus({ preventScroll: true });
      });
    }

    if (q.group) {
      setInitialGroup(q.hole);

      if (q.holeIndices) setReviewHoles(new Set(q.holeIndices));
    } else {
      setSelected(q.hole);
    }
  }
  function update(patch: Partial<Project>) {
    if (!project) return;

    const field = (['notes', 'material', 'lot'] as const).find((key) => patch[key] !== undefined);
    const continuing = field && editingField.current === field;

    editingField.current = field ?? null;

    if (!continuing) setHistory([...history.slice(-29), project]);

    setFuture([]);
    setReviewed('');

    const revised = revise(project, patch);

    // One undo step per text edit, but every change still invalidates the reviewed snapshot.
    if (continuing) revised.revision = project.revision;

    setProject(revised);
    setMessage('');

    if (!patch.drilling || patch.drilling.offset !== project.drilling.offset) setHighlight([]);
  }
  function move(back: boolean) {
    const from = back ? history : future;
    const previous = from.at(-1);

    if (!project || !previous) return;

    endTextEdit();
    setHistory(back ? history.slice(0, -1) : [...history, project]);
    setFuture(back ? [...future, project] : future.slice(0, -1));

    // A nominal drawing has no physical readings. Never revive measurements after a history change.
    const align =
      project.alignment === previous.alignment || previous.alignment.nominal
        ? previous.alignment
        : clearMeasurements(previous.alignment);

    setProject(align === previous.alignment ? previous : { ...previous, alignment: align, snapshot: cryptoId() });
    setReviewed('');
    setHighlight([]);
  }
  useEffect(() => {
    if (result && !busy && !bottom && step === 'alignment') go('files');
  }, [step, result, busy, bottom]);
  async function confirmDiscard() {
    return (
      !dirty ||
      (await modal.confirm({
        content: t(
          'Save a project first to keep your edits. Your drawing will not change.',
          '請先儲存專案以保留修改。原本的圖稿不會變更。',
        ),
        okButtonProps: { danger: true },
        okText: t('Discard', '放棄'),
        title: t('Discard unsaved PCB changes?', '放棄尚未儲存的 PCB 變更？'),
      }))
    );
  }
  function replace(p: Project, restored = false) {
    endTextEdit();
    setReopened(restored);
    setProject(p);
    setMessage('');
    setSaved(p.snapshot);
    setHistory([]);
    setFuture([]);
    setSide('top');
    setReviewed('');
    go('files');
  }
  async function open(files: File[]) {
    if (!files.length || loading) return;

    const ticket = ++operation.current;

    setLoading(true);
    setMessage('');
    try {
      let p: Project;
      let restored = false;

      if (files.length === 1 && /\.beampcb$/i.test(files[0].name)) {
        if (files[0].size > 24 * 1024 * 1024) throw new Error(t('Project exceeds 24 MiB', '專案超過 24 MiB'));

        p = loadProject(await files[0].text());
        restored = true;
      } else {
        const sources = await readSources(files);

        if (!sources.length) throw new Error(t('No PCB files', '沒有 PCB 檔案'));

        const nested = sources.find((s) => s.name === 'project.beampcb');

        if (nested && sources.some((s) => s.name === 'manifest.json')) {
          p = loadProject(nested.text);
          restored = true;
        } else {
          p = newProject(sources, outerName(files[0]).replace(/\.[^.]+$/, ''));
        }
      }

      if (ticket === operation.current && (await confirmDiscard())) replace(p, restored);
    } catch (err) {
      setMessage(String(err));
    } finally {
      if (ticket === operation.current) setLoading(false);
    }
  }
  useEffect(() => {
    const token = operation;

    void open(initialFiles);

    return () => {
      token.current++;
    };
    // Initial files belong to this dialog instance only.
    // eslint-disable-next-line hooks/exhaustive-deps
  }, []);

  async function save(content: () => Blob | Promise<Blob | string> | string, extension: string, stem: string) {
    if (!project) return;

    try {
      const filename =
        [project.name.replace(/[^a-zA-Z0-9_-]/g, '_'), stem, 'r' + project.revision, project.snapshot.slice(0, 8)].join(
          '-',
        ) +
        '.' +
        extension;
      const target = await dialog.writeFileDialog(content, filename, filename, [
        { extensions: [extension], name: extension.toUpperCase() },
      ]);

      if (extension === 'beampcb' && (target || isWeb())) setSaved(project.snapshot);
    } catch (err) {
      setMessage(String(err));
    }
  }
  async function transfer(face: Side) {
    if (!project || !result || !signed) return;

    const yes = await modal.confirm({
      content: t(
        'This adds a filled removal layer at the field center. Check placement, visible layers and settings in Beam Studio.',
        '將在工作範圍中央新增填色去銅圖層。請核對位置、可見圖層及加工參數。',
      ),
      okText: t('Add layer', '新增圖層'),
      title: t('Add one operation to the current drawing?', '新增一道工序到目前圖稿？'),
    });

    if (!yes) return;

    try {
      const { bounds: frame, polygons } = outputFace(project, result, face);

      await transferToCanvas(polygons, frame, face, project.machine, project.lens);
      modal.success({
        content: t('Close PCB Prototype to inspect the drawing.', '關閉打樣視窗即可查看圖稿。'),
        title: t('Layer added', '已新增圖層'),
      });
    } catch (err) {
      setMessage(String(err));
    }
  }

  const choose = () => picker.current?.click();
  const title = (
    <Title
      canRedo={!!future.length}
      canUndo={!!history.length}
      dirty={dirty}
      loading={loading}
      onImport={choose}
      onMove={(back) => {
        // The last undo disables the focused toolbar button outside the keyboard handler.
        workspace.current?.focus({ preventScroll: true });
        move(back);
      }}
      onSave={() => {
        if (project) void save(() => saveProject(project), 'beampcb', 'project');
      }}
      project={project}
      t={t}
    />
  );
  const base = project && result ? { project, result, side: current, t, update } : undefined;
  const next = steps[steps.indexOf(step) + 1];

  return (
    <ConfigProvider
      theme={{
        components: { Button: { defaultShadow: 'none', primaryShadow: 'none' } },
        token: { borderRadius: 8, controlHeight: 32, fontSize: 13 },
      }}
    >
      <DraggableModal
        disableMobileDrag
        footer={null}
        keyboard={false}
        maskClosable={false}
        onCancel={async () => {
          if (await confirmDiscard()) onClose();
        }}
        open
        title={title}
        width={base ? 'min(1680px, calc(100vw - 40px))' : 'min(640px, calc(100vw - 32px))'}
        wrapClassName={styles.dialog}
      >
        {contextHolder}
        <input
          data-testid="pcb-input"
          hidden
          multiple
          onChange={(e) => {
            void open(Array.from(e.target.files ?? []));
            e.target.value = '';
          }}
          ref={picker}
          type="file"
        />
        <div
          className={styles.body}
          id="pcb-prototype"
          onDragEnter={(e) => {
            if (e.dataTransfer.types.includes('Files')) setDragging(true);
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
          }}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.stopPropagation();
            e.preventDefault();
            setDragging(false);
            void open(Array.from(e.dataTransfer.files));
          }}
          onKeyDown={(e) => {
            e.stopPropagation();

            if (!(e.metaKey || e.ctrlKey)) return;

            if (e.key.toLowerCase() === 's' && project) {
              e.preventDefault();
              void save(() => saveProject(project), 'beampcb', 'project');
            }

            if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

            if (e.key.toLowerCase() === 'z') {
              e.preventDefault();
              move(!e.shiftKey);
            }
          }}
          ref={workspace}
          tabIndex={-1}
        >
          {(message || error) && (
            <Alert
              className={styles.error}
              closable={!!message}
              message={checkLabel(message || error || '', zh)}
              onClose={() => setMessage('')}
              showIcon
              type="error"
            />
          )}
          {!project || !result || !base || !geometry || !view || !bounds ? (
            <Start
              busy={busy || loading}
              dragging={dragging}
              onImport={choose}
              onSample={async () => {
                if (await confirmDiscard()) replace(newProject(sensor, 'Sensor'));
              }}
              t={t}
            />
          ) : (
            <div className={styles.layout}>
              {dragging && <div className={styles.dropMask}>{t('Drop to open PCB files', '放開以開啟 PCB 檔案')}</div>}
              <Rail
                issues={issues}
                labels={labels}
                onGo={go}
                onLayer={(l) => {
                  if (l.role === 'top' || l.role === 'bottom') {
                    setSide(l.role);
                    go('copper');
                  } else if (l.role === 'drill') {
                    const row = rows.find(({ source }) => source === l.name);

                    go('holes');
                    setInitialGroup(row?.index);
                  } else {
                    go('files');
                    jump(l.name);
                  }
                }}
                onMachine={(machine) => update({ lens: machine === 'UV' ? 70 : 220, machine })}
                project={project}
                result={result}
                side={current}
                step={step}
                steps={steps}
                t={t}
              />
              <div className={styles.stage}>
                <Viewport
                  flip={view.output ? undefined : project.alignment.axis}
                  geometry={view.geometry}
                  highlight={[...geometry.bridges, ...highlight]}
                  holes={view.holes}
                  key={project.id + String(view.output)}
                  markers={
                    step === 'alignment'
                      ? fit?.markers.map((p) => ({ ...p, label: project.alignment.references.indexOf(p) + 1 }))
                      : undefined
                  }
                  onAddZone={(zone) => {
                    const face = project[current];

                    if (face.zones.length < 100) update({ [current]: { ...face, zones: [...face.zones, zone] } });
                  }}
                  onSelectHole={(index) => selectHole(view.rows[index].index)}
                  onSide={(v) => {
                    setSide(v);
                    setHighlight([]);
                  }}
                  opposite={!view.output && result.sides.includes(other) ? result.faces[other] : undefined}
                  output={view.output}
                  routes={view.rows.map((row) => row.route)}
                  side={current}
                  sides={result.sides}
                  zh={zh}
                  zones={view.zones}
                />
              </div>
              <aside className={styles.right}>
                <header className={styles.layoutHeading}>
                  <h2>{labels[step]}</h2>
                  <div aria-live="polite" className={styles.notice}>
                    {busy || loading ? (
                      <Spin size="small" />
                    ) : error ? (
                      <WarningFilled className={styles.status} />
                    ) : issues.length ? (
                      <button className={styles.checks} onClick={() => go('review')} type="button">
                        <WarningFilled />
                        {issues.length + t(issues.length === 1 ? ' check' : ' checks', ' 個待處理')}
                      </button>
                    ) : (
                      <span className={styles.valid}>
                        <CheckCircleFilled />
                        {signed ? t('Reviewed', '已審核') : t('Ready', '可審核')}
                      </span>
                    )}
                  </div>
                </header>
                <div className={styles.fields} ref={fields}>
                  {reopened && bottom && (
                    <Alert
                      action={
                        <Button onClick={() => go('alignment')} size="small">
                          {labels.alignment}
                        </Button>
                      }
                      message={t(
                        'Reopened for review. Verify the fixture again for this session.',
                        '重新開啟專案，請再次確認治具。',
                      )}
                      showIcon
                      type="info"
                    />
                  )}
                  {step !== 'review' &&
                    step !== 'alignment' &&
                    issues
                      .filter((q) => q.step === step && (!q.side || q.side === current))
                      .filter((q) => step !== 'holes' || !q.group)
                      .slice(0, step === 'holes' ? 1 : 3)
                      .map((q, i) => (
                        <Alert
                          action={
                            q.layer ? (
                              <Button onClick={() => jump(q.layer)} size="small">
                                {t('Locate', '定位')}
                              </Button>
                            ) : undefined
                          }
                          key={i}
                          message={checkLabel(q.message, zh)}
                          showIcon
                          type="warning"
                        />
                      ))}
                  {step === 'files' && (
                    <>
                      <BoardPanel {...base} onTextBlur={endTextEdit} />
                      <div className={styles.card}>
                        <StockPanel
                          faces={result.faces}
                          holes={holes}
                          onChange={(stock) => update({ stock })}
                          report={result.stock}
                          stock={project.stock}
                          zh={zh}
                        />
                      </div>
                    </>
                  )}
                  {step === 'holes' && (
                    <HolesPanel
                      {...base}
                      initialGroup={initialGroup}
                      key={initialGroup}
                      onSelect={selectHole}
                      reviewHoles={reviewHoles}
                      selected={selected}
                    />
                  )}
                  {step === 'alignment' && (
                    <AlignmentPanel
                      alignment={project.alignment}
                      bounds={bounds}
                      holes={rows.filter((row) => row.route !== 'exclude').map((row) => row.hole)}
                      onChange={(alignment) => update({ alignment })}
                      zh={zh}
                    />
                  )}
                  {step === 'copper' && <CopperPanel {...base} />}
                  {step === 'review' && (
                    <>
                      {issues.length > 0 && (
                        <div className={styles.issues}>
                          {issues.slice(0, issueCount).map((q, i) => (
                            <button key={i} onClick={() => (q.step === 'review' ? jump() : focus(q))} type="button">
                              <span>{checkLabel(q.message, zh)}</span>
                              <strong>
                                {q.step === 'review' ? t('Jump to notes', '查看備註') : labels[q.step]}
                                <ArrowRightOutlined />
                              </strong>
                            </button>
                          ))}
                        </div>
                      )}
                      {issues.length > issueCount && (
                        <Button onClick={() => setIssueCount(issueCount + 20)}>
                          {t('Show more checks', '顯示更多檢查')} ({issues.length - issueCount})
                        </Button>
                      )}
                      {signed && (
                        <div className={styles.group}>
                          <h3>{t('Handoff files', '交接檔案')}</h3>
                          <small>
                            {t(
                              'Project, SVGs, drill tables, setup and verification notes',
                              '包含專案、SVG、孔表、設定及驗證說明',
                            )}
                          </small>
                          {rows.some((row) => row.route === 'uv') && (
                            <small>
                              {t(
                                rows.filter((row) => row.route === 'external').length +
                                  ' external + ' +
                                  rows.filter((row) => row.route === 'uv').length +
                                  ' nominal fallbacks. Use one route per hole.',
                                rows.filter((row) => row.route === 'external').length +
                                  ' 外部孔 + ' +
                                  rows.filter((row) => row.route === 'uv').length +
                                  ' 備援孔（原始孔徑）。每個孔只選一種方式。',
                              )}
                            </small>
                          )}
                          {externalCount(rows) > 0 && (
                            <Button
                              onClick={() => void save(() => holeCsv(project, result, true), 'csv', 'external-only')}
                            >
                              {t('External schedule CSV', '外部孔表 CSV')} ({externalCount(rows)})
                            </Button>
                          )}
                          {rows.length > 0 && (
                            <Button onClick={() => void save(() => holeCsv(project, result), 'csv', 'holes')}>
                              {t('All holes CSV', '全部孔位 CSV')}
                            </Button>
                          )}
                        </div>
                      )}
                      <div className={signed || issues.length ? styles.card : styles.group}>
                        <h3>
                          {t('Board', '板材')} · Promark {project.machine}
                        </h3>
                        <dl className={styles.summary}>
                          <div>
                            <dt>{t('Lens field', '工作範圍')}</dt>
                            <dd>
                              {project.lens} × {project.lens} mm
                            </dd>
                          </div>
                          <div>
                            <dt>{t('Thickness / copper', '板厚 / 銅厚')}</dt>
                            <dd>
                              {project.thickness} mm / {project.foil} µm
                            </dd>
                          </div>
                          {view.output && ready && (
                            <div>
                              <dt>{t('Export frame', '匯出範圍')}</dt>
                              <dd>
                                {view.geometry.bounds.width.toFixed(2)} × {view.geometry.bounds.height.toFixed(2)} mm
                              </dd>
                            </div>
                          )}
                        </dl>
                      </div>
                      <div className={styles.card}>
                        <h3>
                          {t('Hole plan', '鑽孔規劃')} · {rows.length}
                        </h3>
                        <HoleStats
                          rows={rows}
                          showUv={project.machine === 'UV' || rows.some((row) => row.route === 'uv')}
                          t={t}
                        />
                        <Schedule rows={rows} t={t} />
                        {rows.some((row) => row.route === 'uv') && (
                          <Alert
                            message={t(
                              'UV proposals are drawings for evaluation. Use external drilling until the process is qualified.',
                              'UV 提案圖稿僅供評估。製程驗證前交由外部鑽孔。',
                            )}
                            type="warning"
                          />
                        )}
                        {rows.some((row) => row.hole.intent === 'PTH' && row.route !== 'exclude') && (
                          <small>
                            {t(
                              'Verify each plated connection and check for shorts after assembly.',
                              '組裝後逐孔檢查導通及短路。',
                            )}
                          </small>
                        )}
                      </div>
                      {fit && (
                        <div className={styles.card}>
                          <h3>
                            {project.alignment.axis === 'x'
                              ? t('Flip left to right', '左右翻面')
                              : t('Flip top to bottom', '上下翻面')}
                          </h3>
                          <small>
                            {project.alignment.nominal
                              ? t('Nominal fixture · drawings only', '名義治具 · 僅限圖稿')
                              : fit.valid
                                ? t('Measured · max error ', '實測 · 最大誤差 ') +
                                  fit.residual.toFixed(4) +
                                  ' mm · ' +
                                  (Math.abs(fit.angle) < 0.0005 ? 0 : fit.angle).toFixed(3) +
                                  '°'
                                : checkLabel(fit.error, zh)}
                          </small>
                          {fit.valid && !project.alignment.nominal && (
                            <small>
                              {t('Center shift', '中心偏移')} · ΔX {centerShift(fit, bounds).x.toFixed(4)} · ΔY{' '}
                              {centerShift(fit, bounds).y.toFixed(4)} mm
                            </small>
                          )}
                        </div>
                      )}
                      {result.stock && (
                        <b>
                          {project.stock?.id} · {result.stock.existing.length} {t('existing holes', '既有孔')}
                        </b>
                      )}
                      {result.sides.map((r) => (
                        <div className={styles.card} key={r}>
                          <h3 className={styles.faceHeading}>
                            <i className={styles.dot} data-role={r} />
                            {sideLabels(t)[r]} ·{' '}
                            {project[r].mode === 'clear'
                              ? t('Full clear', '完整清銅')
                              : t('Isolation', '隔離') + ' ' + project[r].gap + ' mm'}
                          </h3>
                          <small>
                            +{project[r].expansion} mm · {project[r].zones.length} {t('protected', '保護區')}
                          </small>
                          {signed && (
                            <>
                              <Button onClick={() => void save(() => removalSvg(project, result, r), 'svg', r)}>
                                {sideLabels(t)[r]} · {t('Removal SVG', '去銅 SVG')}
                              </Button>
                              {!block && !(r === 'bottom' && project.alignment.nominal) && (
                                <Button onClick={() => void transfer(r)}>{t('Add to canvas', '加入畫布')}</Button>
                              )}
                            </>
                          )}
                        </div>
                      ))}
                      {signed && block && <small>{t('Add to canvas · ', '加入畫布 · ') + block}</small>}
                      <label className={styles.field} data-pcb-notes="true">
                        {t('Handoff notes', '交接備註')}
                        <Input.TextArea
                          maxLength={2000}
                          onBlur={endTextEdit}
                          onChange={(e) => {
                            if (project.notes !== e.target.value) update({ notes: e.target.value });
                          }}
                          rows={3}
                          value={project.notes}
                        />
                      </label>
                      {project.recheckNotes && (
                        <Button onClick={() => update({ recheckNotes: false })}>
                          {t('Notes still apply', '確認備註仍適用')}
                        </Button>
                      )}
                      <Alert
                        message={t(
                          'Check materials and isolation on a test coupon. No electrical or hardware qualification.',
                          '請先用試片確認材料與隔離。此處不驗證電性或機台製程。',
                        )}
                        type="info"
                      />
                    </>
                  )}
                </div>
                <div className={styles.bar}>
                  {step !== 'files' && (
                    <Button icon={<LeftOutlined />} onClick={() => go(steps[steps.indexOf(step) - 1])} type="text">
                      {t('Back', '上一步')}
                    </Button>
                  )}
                  {next ? (
                    <Button onClick={() => go(next)} type="primary">
                      {labels[next]}
                      <ArrowRightOutlined />
                    </Button>
                  ) : signed ? (
                    <Button
                      icon={<DownloadOutlined />}
                      onClick={() => void save(() => buildHandoff(project, result), 'zip', 'handoff')}
                      type="primary"
                    >
                      {t('Export handoff ZIP', '匯出交接 ZIP')}
                    </Button>
                  ) : (
                    <Button
                      disabled={!ready}
                      onClick={() => {
                        setReviewed(project.snapshot);
                        go('review');
                      }}
                      type="primary"
                    >
                      {t('Confirm review', '確認審核')}
                    </Button>
                  )}
                </div>
              </aside>
            </div>
          )}
        </div>
      </DraggableModal>
    </ConfigProvider>
  );
}
