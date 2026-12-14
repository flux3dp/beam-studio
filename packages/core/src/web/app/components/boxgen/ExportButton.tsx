import type { ReactNode } from 'react';
import React, { useMemo, useState } from 'react';

import { DownloadOutlined } from '@ant-design/icons';
import { Button, Form, InputNumber, Modal, Pagination, Switch } from 'antd';

import { getCutLayers, showCutSettingsNotice } from '@core/app/components/Generators/cutSettingsNotice';
import { useBoxgenStore } from '@core/app/stores/boxgenStore';
import { withCanvasLocked } from '@core/app/svgedit/canvases/canvasLock';
import HistoryCommandFactory from '@core/app/svgedit/history/HistoryCommandFactory';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import disassembleUse from '@core/app/svgedit/operations/disassembleUse';
import importSvgString from '@core/app/svgedit/operations/import/importSvgString';
import placeNewContent from '@core/app/svgedit/operations/placeNewContent';
import { recordBoxKit } from '@core/helpers/boxgen/boxKitPaths';
import { getLayouts } from '@core/helpers/boxgen/Layout';
import { prismWarning } from '@core/helpers/boxgen/prism';
import wrapSVG from '@core/helpers/boxgen/wrapSVG';
import { getObjectLayer } from '@core/helpers/layer/layer-helper';
import useI18n from '@core/helpers/useI18n';
import type { IExportOptions } from '@core/interfaces/IBoxgen';

import styles from './ExportButton.module.scss';
import useBoxgenWorkarea from './useBoxgenWorkarea';

interface ExportDialogProps {
  onClose: () => void;
  setVisible: (visible: boolean) => void;
  visible: boolean;
}

const ExportDialog = ({ onClose, setVisible, visible }: ExportDialogProps): ReactNode => {
  const { boxgen: lang, generators: tGenerators } = useI18n();
  const boxData = useBoxgenStore((state) => state.boxData);
  const rememberedOptions = useBoxgenStore((state) => state.exportOptions);
  const setExportOptions = useBoxgenStore((state) => state.setExportOptions);
  const { lengthUnit, workarea } = useBoxgenWorkarea();
  const { decimal, unit, unitRatio } = lengthUnit;
  const isInch = useMemo(() => unit === 'inch', [unit]);
  const [page, setPage] = useState(1);
  // the dialog is remounted on each opening: the choices of the last import (or the defaults after a reset), on page 1
  const [options, setOptions] = useState<IExportOptions>(rememberedOptions);
  const [confirmLoading, setConfirmLoading] = useState(false);

  if (!visible) {
    return null;
  }

  const { canvasHeight, canvasWidth } = workarea;
  const layouts = getLayouts(canvasWidth, canvasHeight, boxData, options);

  const invalid = !layouts.pages.length;

  const exportBoxes = async () => {
    if (invalid) return;

    setConfirmLoading(true);

    const boxLayers: string[] = [];

    // layer names are unique on a canvas: the boxes of the canvas being edited count
    layerManager.getCanvasDisplayNames().forEach((name) => {
      if (name.startsWith('Box ')) {
        boxLayers.push(name.split('-')[0]);
      }
    });

    let i = 0;
    let uniqBoxName = '';

    do {
      i += 1;
      uniqBoxName = `Box ${i}`;
    } while (boxLayers.includes(uniqBoxName));

    const batchCmd = HistoryCommandFactory.createBatchCommand('Import box layer');
    const promises: Array<Promise<SVGUseElement[]>> = [];

    layouts.pages.toReversed().forEach((pageContent, idx) => {
      const displayIdx = layouts.pages.length - idx;
      let content = wrapSVG(canvasWidth, canvasHeight, pageContent.shape);

      promises.push(
        importSvgString(content, {
          layerName: `${uniqBoxName}-${displayIdx}`,
          parentCmd: batchCmd,
          type: 'layer',
        }),
      );

      if (options.textLabel) {
        content = wrapSVG(canvasWidth, canvasHeight, pageContent.label);
        promises.push(
          importSvgString(content, {
            layerName: `${uniqBoxName}-${displayIdx} Label`,
            parentCmd: batchCmd,
            type: 'layer',
          }),
        );
      }
    });

    const imported = await Promise.allSettled(promises);
    const elems = imported
      .map((p) => (p.status === 'fulfilled' ? p.value : null))
      .filter(Boolean)
      .flat();
    const importedLayers = elems.map((elem) => getObjectLayer(elem));
    const newLayers = importedLayers.map((layer) => layer?.title).filter(Boolean);

    // Place every page and its labels in view by one offset while all pages are still visible and the
    // parts are still one <use> per layer; disassembling keeps their position.
    if (elems.length > 0) placeNewContent(elems, batchCmd);

    await disassembleUse(elems, { parentCmd: batchCmd, showProgress: false, skipConfirm: true });

    // Each import owns one use. Pair the cut layers with their original pages, skipping the interleaved labels.
    if (imported.every((result) => result.status === 'fulfilled' && result.value.length === 1)) {
      const pages = layouts.pages.map((layout, index) => {
        const slot = (layouts.pages.length - index - 1) * (options.textLabel ? 2 : 1);

        return { layer: importedLayers[slot]?.elem, layout };
      });

      recordBoxKit(pages, boxData, options.compRadius);
    }

    newLayers.reverse();
    newLayers.slice(options.textLabel ? 2 : 1).forEach((layerName) => {
      const layerObject = layerManager.getLayerByName(layerName);

      layerObject?.setVisible(false, { addToHistory: false });
    });
    layerManager.resync();
    undoManager.addCommandToHistory(batchCmd);
    setExportOptions(options);
    setConfirmLoading(false);
    setVisible(false);
    onClose();

    // the shape layers of every page, in page order; label layers are engraved, not cut
    if (elems.length > 0) {
      showCutSettingsNotice(
        getCutLayers(
          layouts.pages.map((_, idx) => {
            const name = `${uniqBoxName}-${idx + 1}`;

            return layerManager.getLayerByDisplayName(name)?.getName() ?? name;
          }),
        ),
      );
    }
  };

  // the insert keeps the canvas it started on: no canvas can be shown until it is done
  const handleOk = () => withCanvasLocked(exportBoxes);

  return (
    <Modal
      cancelText={lang.cancel}
      centered
      confirmLoading={confirmLoading}
      okButtonProps={{ disabled: invalid, icon: <DownloadOutlined /> }}
      okText={tGenerators.general.import_to_canvas}
      onCancel={() => setVisible(false)}
      onOk={handleOk}
      open={visible}
      title={lang.import}
    >
      <svg height={250} viewBox={`-0.5 -0.5 ${canvasWidth + 0.5} ${canvasHeight + 0.5}`} width="100%">
        <rect
          height={canvasHeight}
          style={{
            fill: 'none',
            stroke: '#CCC',
            strokeDasharray: 4,
            strokeWidth: 1,
          }}
          width={canvasWidth}
          x={0}
          y={0}
        />
        {layouts.pages[page - 1]?.shape}
        {layouts.pages[page - 1]?.label}
      </svg>
      {invalid && <div role="alert">{lang.polygon_fit_warning}</div>}
      <Pagination
        className={styles.pagination}
        current={page}
        defaultPageSize={1}
        onChange={(value) => setPage(value)}
        total={layouts.pages.length}
      />
      <div className={styles['form-title']}>{lang.customize}</div>
      <Form
        className={styles.form}
        initialValues={options}
        onValuesChange={(values) => {
          setOptions({ ...options, ...values });
          setPage(1);
        }}
      >
        <Form.Item className={styles['form-item']} label={lang.merge} name="joinOutput" valuePropName="checked">
          <Switch />
        </Form.Item>
        <Form.Item className={styles['form-item']} label={lang.text_label} name="textLabel" valuePropName="checked">
          <Switch />
        </Form.Item>
        <Form.Item
          className={styles['form-item']}
          label={lang.beam_radius}
          name="compRadius"
          tooltip={lang.beam_radius_warning}
        >
          <InputNumber<number>
            addonAfter={unit}
            formatter={(v, { input, userTyping }) =>
              userTyping ? input : ((v as number) / unitRatio).toFixed(decimal + 2)
            }
            max={isInch ? 0.3048 : 0.3}
            min={0}
            parser={(v) => Number(v) * unitRatio}
            size="small"
            step={isInch ? 0.001 * unitRatio : 0.1}
            type="number"
          />
        </Form.Item>
      </Form>
    </Modal>
  );
};

interface ExportButtonProps {
  onClose: () => void;
}

const ExportButton = ({ onClose }: ExportButtonProps): React.JSX.Element => {
  const lang = useI18n().boxgen;
  const boxData = useBoxgenStore((state) => state.boxData);
  const { workarea } = useBoxgenWorkarea();
  const [visible, setVisible] = useState(false);
  const [openCount, setOpenCount] = useState(0);

  return (
    <>
      <Button
        disabled={Boolean(prismWarning(boxData, workarea))}
        onClick={() => {
          setOpenCount((count) => count + 1);
          setVisible(true);
        }}
        type="primary"
      >
        {lang.continue_import}
      </Button>
      <ExportDialog key={openCount} onClose={onClose} setVisible={setVisible} visible={visible} />
    </>
  );
};

export default ExportButton;
