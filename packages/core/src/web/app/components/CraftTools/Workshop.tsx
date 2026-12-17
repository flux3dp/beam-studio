import React, { useEffect, useState } from 'react';

import { ArrowLeftOutlined, AuditOutlined, ExperimentOutlined, PartitionOutlined } from '@ant-design/icons';
import { Alert, Button, Empty, Modal, Segmented } from 'antd';

import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import { CanvasMode } from '@core/app/constants/canvasMode';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { duplicateCanvas, switchCanvas, withCanvasLocked } from '@core/app/svgedit/canvases/canvasManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import disassembleUse from '@core/app/svgedit/operations/disassembleUse';
import selectionManager from '@core/app/svgedit/selection';
import { subscribeDocumentSignals } from '@core/helpers/browserCopies/signals';
import shortcuts from '@core/helpers/shortcuts';

import Inspect from './Inspect';
import { designCopy, designOriginal } from './output';
import Sample from './Sample';
import type { SampleRequest } from './Sample';
import { captureScene, importedDrawings } from './scene';
import Slots from './Slots';
import { craftLabel, isChinese } from './store';
import type { Tool } from './store';
import type { ToolProps } from './types';
import styles from './Workshop.module.scss';

const icons = {
  inspect: <AuditOutlined aria-hidden />,
  sample: <ExperimentOutlined aria-hidden />,
  slots: <PartitionOutlined aria-hidden />,
};
const tools: Tool[] = ['slots', 'inspect', 'sample'];

interface Props {
  hidden: boolean;
  initial: Tool;
  onClose: () => void;
  onHide: (value: boolean) => void;
}

function capture() {
  try {
    return captureScene();
  } catch {
    return null;
  }
}

export default function Workshop({ hidden, initial, onClose, onHide }: Props) {
  const [scene, setScene] = useState<ReturnType<typeof capture>>();
  const [attempted, setAttempted] = useState(false);

  useEffect(() => {
    setScene(capture());
  }, []);

  const [tool, setTool] = useState(initial);
  const [request, setRequest] = useState<SampleRequest>();
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [busy, setBusy] = useState(false);
  const zh = isChinese();
  const t = (tw: string, en: string) => (zh ? tw : en);
  const active = request ? 'sample' : tool;
  const mode = useCanvasStore((s) => s.mode);
  const [ready, setReady] = useState(true);

  useEffect(
    () =>
      subscribeDocumentSignals(({ type }) => {
        if (type === 'replaced') onClose();
      }),
    [onClose],
  );

  // A completed SVG expansion removes its trigger from the dialog.
  // Keep canvas commands asleep even when focus falls back to the body.
  useEffect(() => (hidden ? undefined : shortcuts.enterScope()), [hidden]);
  useEffect(() => {
    if (hidden || busy) return;

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.target !== document.body || event.defaultPrevented) return;

      if (pending) onHide(true);
      else onClose();
    };

    window.addEventListener('keydown', closeOnEscape);

    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [busy, hidden, onClose, onHide, pending]);

  const stale = t('來源已變更，請關閉後重新讀取圖稿。', 'The source changed. Reopen the tool to read it again.');
  const unavailable = t(
    '無法新增畫布，請確認工作範圍、套印狀態與編輯模式。',
    'Cannot create a canvas. Check bed bounds, alignment and editor mode.',
  );
  const toDesign = async () => {
    if (useCanvasStore.getState().mode === CanvasMode.PathPreview) {
      useCanvasStore.getState().togglePathPreview();
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    }

    selectionManager.clearSelection();

    if (!scene?.current()) {
      setError(stale);

      return false;
    }

    if (!switchCanvas(scene.canvas)) {
      setError(unavailable);

      return false;
    }

    return true;
  };
  const unpack = async () => {
    if (!scene || busy) return;

    setBusy(true);
    setError('');
    try {
      if (!(await toDesign())) return;

      const id = duplicateCanvas(scene.canvas);

      if (!id) {
        setError(unavailable);

        return;
      }

      setAttempted(true);

      const items = importedDrawings(id);

      if (items.length) {
        await withCanvasLocked(() => disassembleUse(items, { showProgress: items.length > 10, skipConfirm: true }));
      }

      if (layerManager.getActiveCanvasId() !== id) {
        onClose();

        return;
      }

      setScene(capture());

      if (importedDrawings(id).length) {
        setError(t('仍有無法解散的 SVG，請先檢查遮罩或文字。', 'Check masks or text in the remaining SVG.'));
      }
    } catch {
      setError(unavailable);
    } finally {
      setBusy(false);
    }
  };
  const work = async (fn: () => null | string, after?: (id: string) => void, original = false) => {
    if (!scene || busy) return;

    const failure = original
      ? t(
          '無法套用到原畫布。請確認鎖定、連結物件和工作範圍。',
          'Could not edit the original. Check locks, linked objects and bed bounds.',
        )
      : unavailable;

    setBusy(true);
    setError('');
    try {
      if (!(await toDesign())) return;

      const id = fn();

      if (!id) {
        setError(failure);

        return;
      }

      if (after) {
        after(id);
        setPending(true);
        onHide(true);
      } else {
        MessageCaller.openMessage({
          content: original
            ? t(
                '已套用到原畫布，可按「復原」還原這次變更。',
                'Original canvas updated. Undo restores the previous design.',
              )
            : t('已建立副本，原稿保留在原畫布。', 'Created a copy. The source canvas is unchanged.'),
          level: MessageLevel.INFO,
        });
        onClose();
      }
    } catch {
      setError(failure);
    } finally {
      setBusy(false);
    }
  };
  const back = () => {
    setRequest(undefined);
    setError('');
  };
  const child: ToolProps | undefined = scene
    ? {
        bed: scene.bed,
        canMove: scene.canMove,
        onApply: (changes) => void work(() => designCopy(scene, changes)),
        onApplyOriginal: (changes) =>
          void work(() => (designOriginal(scene, changes) ? scene.canvas : null), undefined, true),
        onSample: (region) => setRequest({ region }),
        onTrial: (trial) => setRequest({ trial }),
        pieces: scene.cuts,
        zh,
      }
    : undefined;
  const canTest = scene?.sample || request?.trial;
  const View = tool === 'inspect' ? Inspect : Slots;
  const attemptReturn = () => {
    if (!scene) return false;

    selectionManager.clearSelection();

    if (!scene.current()) {
      setError(stale);

      return false;
    }

    if (!switchCanvas(scene.canvas)) {
      setError(unavailable);

      return false;
    }

    setPending(false);
    back();

    return true;
  };
  const showResults = () => {
    selectionManager.clearSelection();
    setReady(Boolean(scene?.current()));
    onHide(false);
  };
  const returnToEdit = scene && scene.canvas !== layerManager.getActiveCanvasId();

  if (scene === undefined) return null;

  return (
    <>
      {hidden && mode === CanvasMode.Draw && (
        <Button
          className={styles.resume}
          icon={<ExperimentOutlined aria-hidden />}
          id="craft-resume"
          onClick={showResults}
          type="primary"
        >
          {t('比對局部試片', 'Compare test pieces')}
        </Button>
      )}
      <Modal
        centered
        className={styles.modal}
        closable={!busy}
        footer={null}
        keyboard={!busy}
        maskClosable={false}
        onCancel={pending ? () => onHide(true) : onClose}
        open={!hidden}
        title={
          <div className={styles.heading}>
            {request ? (
              <Button
                disabled={busy}
                icon={<ArrowLeftOutlined aria-hidden />}
                onClick={() => {
                  if (pending) attemptReturn();
                  else back();
                }}
                type="text"
              >
                {craftLabel(tool, zh)}
              </Button>
            ) : (
              <span>{t('製作工具', 'Fabrication')}</span>
            )}
            {request ? (
              <span>{request.trial ? t('榫槽試插', 'Fit test') : craftLabel('sample', zh)}</span>
            ) : (
              <Segmented<Tool>
                aria-label={t('製作工具', 'Fabrication')}
                className={styles.tabs}
                disabled={pending || busy}
                onChange={(value) => {
                  setError('');
                  setTool(value);
                }}
                options={tools.map((value) => ({ icon: icons[value], label: craftLabel(value, zh), value }))}
                value={tool}
              />
            )}
          </div>
        }
        width={1100}
        zIndex={1080}
      >
        <div
          className={styles.shell}
          onKeyDown={(e) => {
            if (e.key !== 'Escape' && e.key !== 'Tab') e.stopPropagation();
          }}
        >
          {error && <Alert message={error} showIcon type="error" />}
          {pending && (
            <div className={styles.bar}>
              <span>
                {t(
                  '此工作階段保留草稿。關閉視窗可繼續試做。',
                  'Draft held for this session. Close to continue testing.',
                )}
              </span>
              <Button onClick={onClose} size="small" type="link">
                {t('結束比對', 'End comparison')}
              </Button>
            </div>
          )}
          {!scene || !scene.flat || !child ? (
            <Empty
              description={t('請使用平面雷射圖稿，或精簡路徑後再試。', 'Use flat artwork or simplify the paths first.')}
            />
          ) : (
            <>
              {scene.imports > 0 && !attempted && !pending && !request && (
                <Alert
                  action={
                    <Button loading={busy} onClick={unpack}>
                      {t('建立可編輯副本', 'Make editable copy')}
                    </Button>
                  }
                  message={t(
                    '匯入的 SVG 仍是整張圖檔。可在副本上解散圖檔，原稿會保留。',
                    'Imported SVGs are still linked. Expand them on a copy to work with individual paths.',
                  )}
                  showIcon
                  type="info"
                />
              )}
              {active !== 'sample' && (
                <div className={styles.bar}>
                  <span>
                    <strong>
                      {t('可編輯切線', 'Editable paths')} · {scene.cuts.length}
                    </strong>
                    {t('僅顯示可見、未鎖定的雷射線稿', 'Visible unlocked laser outlines only')}
                    {scene.skipped > 0 && ' · ' + t('已略過不支援的物件', 'Unsupported objects skipped')}
                  </span>
                  <span>
                    {tool === 'inspect'
                      ? t('預設套用到副本', 'Apply to a copy by default')
                      : t('變更會另建畫布', 'Changes go to a new canvas')}
                  </span>
                </div>
              )}
              {tool !== 'sample' && (
                <div className={styles.stage} hidden={Boolean(request)}>
                  {scene.imports > 0 && !attempted && !scene.cuts.length ? (
                    <Empty description={t('建立副本後即可讀取輪廓。', 'Create a copy to read the outlines.')} />
                  ) : !scene.cuts.length ? (
                    <Empty
                      description={t(
                        '找不到切線。請選擇沒有填色的向量輪廓。',
                        'No outlines. Use unfilled vector shapes.',
                      )}
                    />
                  ) : scene.kerf && tool !== 'inspect' ? (
                    <Alert
                      message={t(
                        '切線含圖層切縫補償。請先停用補償，避免重複調整。',
                        'Disable layer kerf compensation first to avoid applying it twice.',
                      )}
                      showIcon
                      type="warning"
                    />
                  ) : (
                    <View {...child} />
                  )}
                </div>
              )}
              {active === 'sample' && (
                <div className={styles.stage}>
                  {!canTest ? (
                    <Empty
                      description={t(
                        '請在平面雷射模式使用局部試片，並關閉旋轉軸與開蓋加工。',
                        'Use flat laser mode with rotary and open-bottom modes turned off.',
                      )}
                    />
                  ) : !scene.sources.length ? (
                    <Empty
                      description={
                        scene.imports
                          ? t('請先解散圖檔。', 'Expand the SVG first.')
                          : t('請先加入圖稿。', 'Add artwork first.')
                      }
                    />
                  ) : (
                    <Sample
                      busy={busy}
                      onContinue={() => onHide(true)}
                      onFinish={onClose}
                      onReset={() => {
                        if (!returnToEdit || switchCanvas(scene.canvas)) {
                          setPending(false);
                          setError('');
                        }
                      }}
                      onReturn={attemptReturn}
                      onRun={work}
                      pending={pending}
                      ready={ready && scene.current()}
                      request={request}
                      scene={scene}
                      zh={zh}
                    />
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </Modal>
    </>
  );
}
