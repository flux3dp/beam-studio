import React, { useEffect, useId, useMemo, useRef, useState } from 'react';

import { Button, Flex, Radio } from 'antd';
import classNames from 'classnames';

import constant, { promarkModels } from '@core/app/actions/beambox/constant';
import svgEditor from '@core/app/actions/beambox/svg-editor';
import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import { CraftEntry } from '@core/app/components/CraftTools/entry';
import { hasLaserModule } from '@core/app/components/CraftTools/sampleLimits';
import GeneratorFooter from '@core/app/components/Generators/GeneratorFooter';
import { LaserType } from '@core/app/constants/promark-constants';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { useStorageStore } from '@core/app/stores/storageStore';
import { acquireCanvasLock } from '@core/app/svgedit/canvases/canvasLock';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import createNewText from '@core/app/svgedit/text/createNewText';
import { setRotationAngle } from '@core/app/svgedit/transform/rotation';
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

/** Rendered width of each paramString title, in mm, to centre it over its axis. */
const paramWidth = {
  fillDwellTime: 87.3,
  fillInterleave: 141.62,
  fillInterval: 96.77,
  frequency: 97.31,
  pulseWidth: 97.79,
  qPulseWidth: 79.22,
  repeat: 42.63,
  speed: 81.61,
  strength: 60.66,
} as const;

const getTextAdjustment = (rawText: number | string) => (rawText.toString().length * 2.7) / 2;
const getEnd = (start: number, block: BlockInfo) =>
  start + (block.count.value - 1) * (block.spacing.value + block.size.value);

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
  const [textSetting, setTextSetting] = useState(getTextSetting(workarea));
  const blockOptions = [
    { label: t.material_test_generator.cut, value: 'cut' },
    { label: t.material_test_generator.engrave, value: 'engrave' },
  ];
  const batchCmd = useRef(new history.BatchCommand('Material Test Generator'));
  // what Cancel puts back: the selection, the layer selection and the view from before the dialog opened
  const [editorState] = useState(() => captureEditorState({ withView: true }));
  const [origin] = useState(captureOrigin);
  const preview = useRef<null | Preview>(null);
  const [collapsed, setCollapsed] = useState(false);
  const hintId = useId();

  const generateText = (svgInfos: SvgInfo[], blockSetting: BlockSetting, batchCmd: IBatchCommand) => {
    const { column, row } = blockSetting;
    const [startPadding, endPadding] = [30, 10];
    const [right, bottom] = [row, column].map((block) => getEnd(startPadding, block));
    const [width, height] = [
      (right + row.size.value + endPadding * 2) * dpmm,
      (bottom + column.size.value + endPadding * 2) * dpmm,
    ];
    const [colParam, rowParam] = Object.entries(tableSetting).sort(
      ([, { selected: a }], [, { selected: b }]) => a - b,
    ) as unknown as [[keyof typeof paramWidth, { selected: number }], [keyof typeof paramWidth, { selected: number }]];

    const { layer: frame } = createLayer('Material Test - Frame', {
      hexCode: '#000',
      initConfig: true,
      parentCmd: batchCmd,
    });

    svgCanvas.addSvgElementFromJson({
      attr: {
        fill: 'none',
        'fill-opacity': 0,
        height,
        id: svgCanvas.getNextId(),
        opacity: 1,
        rx: 50,
        stroke: '#000',
        width,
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

    // rowText
    createNewText(
      (startPadding + (right - startPadding) / 2 - paramWidth[rowParam[0]] / 2) * dpmm,
      (startPadding / 2) * dpmm,
      {
        fill: '#000',
        fontSize: 130,
        isDefaultFont: true,
        text: paramString[rowParam[0]],
      },
    );

    const colText = createNewText(
      // magic number to align the text
      (-(paramWidth[colParam[0]] * 0.55) + 13.19) * dpmm,
      (startPadding + (bottom - startPadding) / 2 + paramWidth[colParam[0]] / 10) * dpmm,
      {
        fill: '#000',
        fontSize: 130,
        isDefaultFont: true,
        text: paramString[colParam[0]],
      },
    );

    setRotationAngle(colText, -90, { addToHistory: false });

    Array.from({ length: row.count.value }).forEach((_, index) => {
      const rowText = createNewText(
        (startPadding +
          (row.size.value + row.spacing.value) * index +
          row.size.value / 2 -
          getTextAdjustment(svgInfos[index][rowParam[0]]!) +
          10) *
          dpmm,
        startPadding * dpmm,
        {
          fill: '#000',
          fontSize: 48,
          isDefaultFont: true,
          text: svgInfos[index][rowParam[0]]!.toString(),
        },
      );

      setRotationAngle(rowText, 90, { addToHistory: false });
    });

    Array.from({ length: column.count.value }).forEach((_, index) => {
      createNewText(
        (startPadding - 10) * dpmm,
        (startPadding + (column.size.value + column.spacing.value) * index + column.size.value / 2 + 4 / 2 + 10) * dpmm,
        {
          fill: '#000',
          fontSize: 48,
          isDefaultFont: true,
          text: svgInfos[index * row.count.value][colParam[0]]!.toString(),
        },
      );
    });

    return { frame, info: infoLayer };
  };

  const generateBlocks = (svgInfos: SvgInfo[], blockSetting: BlockSetting, batchCmd: IBatchCommand) => {
    const { column, row } = blockSetting;
    const blocks: Block[] = [];
    const startPadding = 30;
    const [width, height] = [row.size.value, column.size.value].map((value) => value * dpmm);
    const [right, bottom] = [row, column].map((block) => getEnd(startPadding, block) + 10);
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
    const svgInfos = generateSvgInfo({ blockSetting, tableSetting, withStaticParams: isPromarkUV });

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
            <Button onClick={handleExport} type="primary">
              {t.material_test_generator.export}
            </Button>
          </GeneratorFooter>
        )
      }
      maskClosable={false}
      onCancel={handleCancel}
      open
      scrollableContent
      // one line even when the dialog shrinks to its content, see width below
      title={<span className={styles['modal-title']}>{t.material_test_generator.title}</span>}
      // reduced to its title and Back to settings while the canvas is inspected
      width={collapsed ? 0 : 520}
      wrapClassName={classNames(styles['modal-wrap'], { [styles.expanded]: !collapsed })}
      xRef="right"
      yRef="top"
    >
      <CanvasPreviewToggle collapsed={collapsed} hintId={hintId} onToggle={() => setCollapsed((value) => !value)} />
      {/* hidden, not unmounted, so the settings survive the toggle */}
      <div hidden={collapsed}>
        {hasLaserModule(workarea) && <CraftEntry beforeOpen={handleCancel} tool="sample" />}
        {origin?.previous && <p>{t.test_grid_reuse.replace}</p>}
        <Flex className={styles.workareaRow}>
          <WorkAreaInfo isInch={isInch} />
          <Radio.Group
            onChange={({ target: { value } }) => {
              setBlockOption(value);
            }}
            options={blockOptions}
            optionType="button"
            value={blockOption}
          />
        </Flex>

        <TableSettingForm
          axisHeadings
          blockOption={blockOption}
          className={styles['mb-28']}
          handleChange={setTableSetting}
          isInch={isInch}
          laserType={laserType}
          tableSetting={tableSetting}
          workarea={workarea}
        />

        <BlockSettingForm
          axisHeadings
          blockSetting={blockSetting}
          className={styles['mb-28']}
          handleChange={setBlockSetting}
          isInch={isInch}
        />

        <TextSettingForm handleChange={setTextSetting} isInch={isInch} setting={textSetting} />
      </div>
    </DraggableModal>
  );
};

export default MaterialTestGeneratorPanel;
