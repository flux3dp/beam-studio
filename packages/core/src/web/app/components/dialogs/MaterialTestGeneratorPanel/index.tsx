import React, { useEffect, useId, useMemo, useRef, useState } from 'react';

import { AppstoreOutlined, WarningOutlined, ZoomInOutlined } from '@ant-design/icons';
import { Button, Flex, Radio } from 'antd';
import classNames from 'classnames';

import constant, { promarkModels } from '@core/app/actions/beambox/constant';
import svgEditor from '@core/app/actions/beambox/svg-editor';
import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import useBoxgenWorkarea from '@core/app/components/boxgen/useBoxgenWorkarea';
import { CraftEntry } from '@core/app/components/CraftTools/entry';
import { hasLaserModule } from '@core/app/components/CraftTools/sampleLimits';
import GeneratorFooter from '@core/app/components/Generators/GeneratorFooter';
import GeneratorTitle from '@core/app/components/Generators/GeneratorTitle';
import layoutConstants from '@core/app/constants/layout-constants';
import { LaserType } from '@core/app/constants/promark-constants';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { useStorageStore } from '@core/app/stores/storageStore';
import { acquireCanvasLock } from '@core/app/svgedit/canvases/canvasLock';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import createNewText from '@core/app/svgedit/text/createNewText';
import workareaManager from '@core/app/svgedit/workarea';
import DraggableModal from '@core/app/widgets/DraggableModal';
import updateElementColor from '@core/helpers/color/updateElementColor';
import { getPromarkInfo } from '@core/helpers/device/promark/promark-info';
import { writeDataLayer } from '@core/helpers/layer/layer-config-helper';
import { createLayer } from '@core/helpers/layer/layer-helper';
import { uvPowerToFrequency } from '@core/helpers/layer/uvPowerFrequency';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import useI18n from '@core/helpers/useI18n';
import type { IBatchCommand } from '@core/interfaces/IHistory';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import type { BlockInfo, BlockSetting } from './BlockSetting';
import { getBlockSetting } from './BlockSetting';
import BlockSettingForm from './BlockSettingForm';
import CanvasPreviewToggle from './CanvasPreviewToggle';
import { captureEditorState } from './editorState';
import type { SvgInfo } from './generateSvgInfo';
import generateSvgInfo from './generateSvgInfo';
import GridProof from './GridProof';
import styles from './index.module.scss';
import { paramString } from './paramString';
import type { Block, Preview } from './samples/session';
import { captureOrigin, publishGrid } from './samples/session';
import { getTableSetting } from './TableSetting';
import TableSettingForm from './TableSettingForm';
import { getTextSetting } from './TextSetting';
import TextSettingForm from './TextSettingForm';
import WorkAreaInfo from './WorkAreaInfo';

interface Props {
  onClose: () => void;
}

let svgCanvas: ISVGCanvas;

getSVGAsync(({ Canvas }) => {
  svgCanvas = Canvas;
});

const { dpmm } = constant;

const frameLength = (block: BlockInfo) =>
  50 + block.count.value * block.size.value + (block.count.value - 1) * block.spacing.value;

const pitch = (block: BlockInfo) => block.size.value + block.spacing.value;

// Fit the actual font bounds before rotation. Each axis has a 20 mm title
// band and a 20 mm band of values, followed by 10 mm beyond the last cell.
const drawLabel = (
  text: string,
  fontSize: number,
  x: number,
  y: number,
  width: number,
  height: number,
  angle: number,
) => {
  const label = createNewText(0, 0, { fill: '#000', fontSize, isDefaultFont: true, text }) as SVGTextElement;
  const bounds = label.getBBox();

  if (!bounds.width || !bounds.height) return;

  const scale = Math.min(1, (width * dpmm) / bounds.width, (height * dpmm) / bounds.height);
  const centerX = bounds.x + bounds.width / 2;
  const centerY = bounds.y + bounds.height / 2;

  label.setAttribute(
    'transform',
    `translate(${x * dpmm} ${y * dpmm}) rotate(${angle}) scale(${scale}) translate(${-centerX} ${-centerY})`,
  );
};

const MaterialTestGeneratorPanel = ({ onClose }: Props): React.JSX.Element => {
  const t = useI18n();
  const isInch = useStorageStore((state) => state.isInch);
  const { laserType } = getPromarkInfo();
  const workarea = useDocumentStore((state) => state.workarea);
  const { isPromark, isPromarkUV } = useMemo(
    () => ({
      isPromark: promarkModels.has(workarea),
      // UV power has no effect on its own: each block gets the frequency its power stands for
      isPromarkUV: promarkModels.has(workarea) && laserType === LaserType.UV,
    }),
    [laserType, workarea],
  );
  const [blockOption, setBlockOption] = useState<'cut' | 'engrave'>('cut');
  const [tableSetting, setTableSetting] = useState(getTableSetting(workarea, { laserType }));
  const [blockSetting, setBlockSetting] = useState(getBlockSetting);
  const {
    workarea: { canvasHeight, canvasWidth },
  } = useBoxgenWorkarea();
  const frameWidth = frameLength(blockSetting.row);
  const frameHeight = frameLength(blockSetting.column);
  const length = (mm: number) => (isInch ? (mm / 25.4).toFixed(2) : Number(mm.toFixed(2)));
  const dimensions = `${length(frameWidth)} × ${length(frameHeight)}\u00A0${isInch ? 'in' : 'mm'}`;
  const outside = frameWidth > canvasWidth + 1e-6 || frameHeight > canvasHeight + 1e-6;
  const svgInfos = useMemo(
    () => generateSvgInfo({ blockSetting, tableSetting, withStaticParams: isPromarkUV }),
    [blockSetting, tableSetting, isPromarkUV],
  );
  const repeated = new Set(svgInfos.map(({ name }) => name)).size < svgInfos.length;
  const [textSetting, setTextSetting] = useState(getTextSetting(workarea));
  const blockOptions = [
    { label: t.material_test_generator.cut, value: 'cut' },
    { label: t.material_test_generator.engrave, value: 'engrave' },
  ];
  const batchCmd = useRef(new history.BatchCommand('Material Test Generator'));
  // what Cancel puts back: the selection, the layer selection and the view from before the dialog opened
  const [editorState] = useState(() => captureEditorState({ withView: true }));
  const [origin] = useState(captureOrigin);
  // Capture this before the preview adds its own temporary artwork to the active canvas.
  const [hasArtwork] = useState(() =>
    layerManager
      .getCanvasLayers(layerManager.getActiveCanvasId())
      .some(
        (layer) =>
          layer.isVisible() &&
          layer.getGroup().querySelector('path,polygon,polyline,rect,ellipse,circle,line,text,use[data-svg="true"]'),
      ),
  );
  const preview = useRef<null | Preview>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [inspect, setInspect] = useState(false);
  const setCounts = (count: number) => {
    const updated = (axis: BlockInfo) => ({ ...axis, count: { ...axis.count, value: count } });

    setBlockSetting((current) => ({ column: updated(current.column), row: updated(current.row) }));
  };
  const hintId = useId();

  const generateText = (svgInfos: SvgInfo[], blockSetting: BlockSetting, batchCmd: IBatchCommand) => {
    const { column, row } = blockSetting;
    const [colParam, rowParam] = Object.entries(tableSetting).sort(
      ([, { selected: a }], [, { selected: b }]) => a - b,
    ) as Array<[keyof typeof paramString, unknown]>;

    const { layer: frame } = createLayer('Material Test - Frame', {
      hexCode: '#000',
      initConfig: true,
      parentCmd: batchCmd,
    });

    svgCanvas.addSvgElementFromJson({
      attr: {
        fill: 'none',
        'fill-opacity': 0,
        height: frameHeight * dpmm,
        id: svgCanvas.getNextId(),
        opacity: 1,
        rx: 50,
        stroke: '#000',
        width: frameWidth * dpmm,
        x: 0,
        y: 0,
      },
      curStyles: false,
      element: 'rect',
    });

    const { layer: infoLayer } = createLayer('Material Test - Info', {
      hexCode: '#000',
      initConfig: true,
      parentCmd: batchCmd,
    });

    writeDataLayer(infoLayer, 'power', textSetting.power);
    writeDataLayer(infoLayer, 'speed', textSetting.speed);

    if (isPromarkUV) writeDataLayer(infoLayer, 'frequency', uvPowerToFrequency(textSetting.power));

    // Leave the top-left corner clear where the two titles would otherwise overlap.
    drawLabel(paramString[rowParam[0]], 94, (frameWidth + 20) / 2, 10, frameWidth - 28, 16, 0);
    drawLabel(paramString[colParam[0]], 94, 10, (frameHeight + 20) / 2, frameHeight - 28, 16, -90);

    for (let i = 0; i < row.count.value; i++) {
      const value = svgInfos[i][rowParam[0]];
      const x = 40 + row.size.value / 2 + pitch(row) * i;

      const room = pitch(row) * 0.85;
      const horizontal = room >= Math.max(8, String(value).length * 3.5);

      drawLabel(String(value), 54, x, 30, horizontal ? room : 17, horizontal ? 17 : room, horizontal ? 0 : 90);
    }

    for (let i = 0; i < column.count.value; i++) {
      const value = svgInfos[i * row.count.value][colParam[0]];
      const y = 40 + column.size.value / 2 + pitch(column) * i;

      drawLabel(String(value), 54, 30, y, 17, pitch(column) * 0.85, 0);
    }

    return { frame, info: infoLayer };
  };

  const generateBlocks = (svgInfos: SvgInfo[], blockSetting: BlockSetting, batchCmd: IBatchCommand) => {
    const { column, row } = blockSetting;
    const blocks: Block[] = [];
    const [width, height] = [row.size.value, column.size.value].map((value) => value * dpmm);
    const right = frameWidth - 10 - row.size.value;
    const bottom = frameHeight - 10 - column.size.value;
    let [x, y] = [right, bottom].map((value) => value * dpmm);

    [...svgInfos]
      .reverse()
      .forEach(
        (
          {
            fillDwellTime,
            fillInterleave,
            fillInterval,
            frequency,
            name,
            pulseWidth,
            qPulseWidth,
            repeat,
            speed,
            strength,
          },
          index,
        ) => {
          const { layer } = createLayer(name, { initConfig: true, parentCmd: batchCmd });

          writeDataLayer(layer, 'power', strength);
          writeDataLayer(layer, 'speed', speed);
          writeDataLayer(layer, 'repeat', repeat);

          if (isPromark) writeDataLayer(layer, 'fillInterval', fillInterval);

          // UV: the power stands in for the frequency, which is what the machine uses
          if (isPromarkUV) writeDataLayer(layer, 'frequency', uvPowerToFrequency(strength));
          else if (isPromark) writeDataLayer(layer, 'frequency', frequency);

          if (tableSetting.pulseWidth) {
            writeDataLayer(layer, 'pulseWidth', pulseWidth);
          }

          if (tableSetting.qPulseWidth) {
            writeDataLayer(layer, 'qPulseWidth', qPulseWidth);
          }

          // they spread the fill of an engraved block; a cut block has none
          if (blockOption === 'engrave') {
            if (tableSetting.fillInterleave) writeDataLayer(layer, 'fillInterleave', Boolean(fillInterleave));

            // 0 is off; the layer stores off as a negative duration
            if (tableSetting.fillDwellTime) writeDataLayer(layer, 'fillDwellTime', fillDwellTime || -50000);
          }

          const newRect = svgCanvas.addSvgElementFromJson({
            attr: {
              fill: blockOption === 'engrave' ? '#000' : 'none',
              'fill-opacity': blockOption === 'engrave' ? 1 : 0,
              height,
              id: svgCanvas.getNextId(),
              opacity: 1,
              stroke: '#000',
              width,
              x,
              y,
            },
            curStyles: false,
            element: 'rect',
          });

          if ((index + 1) % row.count.value === 0) {
            x = right * dpmm;
            y -= (column.size.value + column.spacing.value) * dpmm;
          } else {
            x -= (row.size.value + row.spacing.value) * dpmm;
          }

          updateElementColor(newRect);

          // Keep the row-major cell index. Layers are created from bottom right to top left.
          if (origin) blocks[svgInfos.length - 1 - index] = { layer, rect: newRect };
        },
      );

    return blocks;
  };

  const handlePreview = () => {
    batchCmd.current.unapply();
    // to prevent layer id conflict
    layerManager.identifyLayers();

    batchCmd.current = new history.BatchCommand('Material Test Generator');

    const blocks = generateBlocks(svgInfos, blockSetting, batchCmd.current);
    const labels = generateText(svgInfos, blockSetting, batchCmd.current);

    if (origin) preview.current = { ...labels, blocks, svgInfos };
  };

  const handleExport = () => {
    undoManager.addCommandToHistory(batchCmd.current);

    svgEditor.updateContextPanel();
    layerManager.resync();

    if (origin && preview.current) {
      // Comparing a sample is optional. An unreadable grid must never interrupt import.
      try {
        if (publishGrid(origin, preview.current, blockSetting.row.count.value, tableSetting, blockOption)) {
          MessageCaller.openMessage({ content: t.test_grid_reuse.ready, level: MessageLevel.INFO });
        }
      } catch (error) {
        console.warn('Could not capture the material test grid', error);
      }
    }

    onClose();
  };

  const handleCancel = () => {
    batchCmd.current.unapply();
    // to prevent layer id conflict
    layerManager.identifyLayers();
    editorState.restore();

    onClose();
  };

  // fit the work area once, so a panned view can find the test; regenerating never refits
  useEffect(() => {
    workareaManager.resetView();
  }, []);

  // the preview is drawn on the canvas being edited and replaced as the settings change: that canvas
  // stays shown until the panel closes
  useEffect(() => acquireCanvasLock(), []);

  useEffect(() => {
    handlePreview();
    // eslint-disable-next-line hooks/exhaustive-deps
  }, [tableSetting, blockSetting, textSetting, blockOption]);

  return (
    <DraggableModal
      defaultPosition={{ x: window.innerWidth <= 600 ? -8 : -16, y: 16 }}
      footer={
        collapsed ? null : (
          <GeneratorFooter>
            <Button onClick={handleCancel}>{t.global.cancel}</Button>
            <Button disabled={outside} onClick={handleExport} type="primary">
              {t.material_test_generator.export}
            </Button>
          </GeneratorFooter>
        )
      }
      maskClosable={false}
      onCancel={handleCancel}
      open
      scrollableContent
      // Leave 16px above and below the panel, including on desktop with a taller window bar.
      styles={{
        content: { maxHeight: `calc(100dvh - ${layoutConstants.topBarHeight + 32}px)` },
        mask: { backgroundColor: collapsed ? 'rgba(20,28,40,.04)' : 'rgba(20,28,40,.16)' },
      }}
      title={
        collapsed ? (
          <span className={styles['modal-title']}>{t.material_test_generator.title}</span>
        ) : (
          <GeneratorTitle id="material-test" />
        )
      }
      // reduced to its title and Back to settings while the canvas is inspected
      width={collapsed ? 0 : 520}
      wrapClassName={classNames(styles['modal-wrap'], { [styles.expanded]: !collapsed })}
      xRef="right"
      yRef="top"
    >
      <CanvasPreviewToggle collapsed={collapsed} hintId={hintId} onToggle={() => setCollapsed((value) => !value)}>
        {hasLaserModule(workarea) && (
          <span className={styles.sample}>
            <CraftEntry beforeOpen={handleCancel} disabled={!hasArtwork} tool="sample" />
            {!hasArtwork && <span className={styles['preview-subtext']}>{t.topbar.alerts.add_content_first}</span>}
          </span>
        )}
      </CanvasPreviewToggle>
      {/* hidden, not unmounted, so the settings survive the toggle */}
      <div hidden={collapsed}>
        {origin?.previous && <p>{t.test_grid_reuse.replace}</p>}
        <Flex className={styles.workareaRow}>
          <div className={styles.summary}>
            <div className={classNames(styles.footprint, { [styles.outside]: outside })} role="status">
              <AppstoreOutlined aria-hidden />
              <span>
                {t.generators.general.size} {dimensions}
              </span>
              <span>
                {t.material_test_generator.count} {svgInfos.length}
              </span>
            </div>
            <WorkAreaInfo isInch={isInch} />
          </div>
          <Radio.Group
            onChange={({ target: { value } }) => {
              setBlockOption(value);
            }}
            options={blockOptions}
            optionType="button"
            value={blockOption}
          />
        </Flex>

        <Flex align="center" gap={8} style={{ marginBottom: 16 }} wrap>
          {[3, 5, 10].map((n) => {
            const active = blockSetting.column.count.value === n && blockSetting.row.count.value === n;

            return (
              <Button
                aria-pressed={active}
                ghost={active}
                key={n}
                onClick={() => setCounts(n)}
                type={active ? 'primary' : 'default'}
              >
                {n} × {n}
              </Button>
            );
          })}
          <Button icon={<ZoomInOutlined />} onClick={() => setInspect(true)} style={{ marginInlineStart: 'auto' }}>
            {t.global.preview}
          </Button>
        </Flex>
        {inspect && (
          <GridProof
            cells={svgInfos}
            columns={blockSetting.row.count.value}
            dimensions={dimensions}
            engrave={blockOption === 'engrave'}
            onClose={() => setInspect(false)}
            settings={tableSetting}
          />
        )}
        {outside && (
          <div className={styles.warning} role="alert">
            <WarningOutlined aria-hidden />
            {t.topbar.alerts.outside_work_area_message}
          </div>
        )}
        {repeated && (
          <div className={styles.warning} role="alert">
            <WarningOutlined aria-hidden />
            {t.material_test_generator.repeated_values}
          </div>
        )}
        <TableSettingForm
          axisHeadings
          blockOption={blockOption}
          className={styles.section}
          handleChange={setTableSetting}
          isInch={isInch}
          laserType={laserType}
          tableSetting={tableSetting}
          workarea={workarea}
        />

        <BlockSettingForm
          axisHeadings
          blockSetting={blockSetting}
          className={styles.section}
          handleChange={setBlockSetting}
          isInch={isInch}
        />

        <TextSettingForm handleChange={setTextSetting} isInch={isInch} setting={textSetting} />
      </div>
    </DraggableModal>
  );
};

export default MaterialTestGeneratorPanel;
