import type { RefObject } from 'react';
import React, { useMemo, useRef, useState } from 'react';

import { QuestionCircleOutlined } from '@ant-design/icons';
import { Alert, Button, Segmented, Switch } from 'antd';
import type { Options } from 'jsbarcode';

import { dpmm } from '@core/app/actions/beambox/constant';
import useBoxgenWorkarea from '@core/app/components/boxgen/useBoxgenWorkarea';
import GeneratorDialog from '@core/app/components/Generators/GeneratorDialog';
import GeneratorFooter from '@core/app/components/Generators/GeneratorFooter';
import {
  getRememberedSettings,
  isSameSettings,
  rememberSettings,
} from '@core/app/components/Generators/rememberedSettings';
import ResetToDefaultButton from '@core/app/components/Generators/ResetToDefaultButton';
import { withCanvasLocked } from '@core/app/svgedit/canvases/canvasLock';
import HistoryCommandFactory from '@core/app/svgedit/history/HistoryCommandFactory';
import undoManager from '@core/app/svgedit/history/undoManager';
import placeNewContent from '@core/app/svgedit/operations/placeNewContent';
import selectionManager from '@core/app/svgedit/selection';
import Select from '@core/app/widgets/AntdSelect';
import UnitInput from '@core/app/widgets/UnitInput';
import useWorkarea from '@core/helpers/hooks/useWorkarea';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import useI18n from '@core/helpers/useI18n';
import { isVariableTextSupported, setVariableCodeData } from '@core/helpers/variableText';
import browser from '@core/implementations/browser';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';
import { VariableTextType } from '@core/interfaces/ObjectPanel';

import BarcodeGenerator from './BarcodeGenerator';
import type { ArtworkSize, BarcodeRef } from './BarcodePreview';
import { defaultOptions as defaultBarcodeOptions } from './BarcodePreview';
import styles from './index.module.scss';
import QRCodeGenerator from './QRCodeGenerator';
import type { QRcodeRef } from './QRCodePreview';
import type { ErrorLevel } from './sizeUtils';
import { DEFAULT_ERROR_LEVEL, DEFAULT_QR_SIDE_LENGTH, isLengthInRange, MIN_QR_SIDE_LENGTH } from './sizeUtils';
import { importBarcodeSvgElement, importQrCodeSvgElement } from './svgOperation';

let svgCanvas: ISVGCanvas;

getSVGAsync(({ Canvas }) => {
  svgCanvas = Canvas;
});

interface Props {
  onClose: () => void;
}

type TabKey = 'barcode' | 'qrcode';

/** What the dialog reopens with after a successful import (see rememberedSettings) */
interface CodeSettings {
  barcodeOptions: Options;
  errorLevel: ErrorLevel;
  isInvert: boolean;
  sideLength: null | number;
  tabKey: TabKey;
  text: string;
  vtOffset: number;
  vtType: VariableTextType;
}

export default function CodeGenerator({ onClose }: Props): React.JSX.Element {
  const {
    alert: tAlert,
    beambox: {
      popup,
      right_panel: {
        object_panel: { option_panel: tOptionPanel },
      },
    },
    code_generator: tCodeGenerator,
    generators: tGenerators,
    topbar,
  } = useI18n();
  const workarea = useWorkarea();
  const showVariableBlock = useMemo(isVariableTextSupported, [workarea]);
  const {
    lengthUnit: { unit },
    workarea: { canvasHeight, canvasWidth },
  } = useBoxgenWorkarea();
  const isInch = unit === 'inch';
  const maxSideLength = Math.min(canvasWidth, canvasHeight);
  const defaultSideLength = Math.min(DEFAULT_QR_SIDE_LENGTH, maxSideLength);
  // the settings of the last import in this tab; the side length is checked against this work area below
  const [initial] = useState<CodeSettings | undefined>(() => getRememberedSettings<CodeSettings>('code'));
  const [tabKey, setTabKey] = useState<TabKey>(initial?.tabKey ?? 'qrcode');
  const [isInvert, setIsInvert] = useState(initial?.isInvert ?? false);
  const [text, setText] = useState(initial?.text ?? '');
  const [vtType, setVtType] = useState(initial && showVariableBlock ? initial.vtType : VariableTextType.NONE);
  const [vtOffset, setVtOffset] = useState(initial?.vtOffset ?? 0);
  const [errorLevel, setErrorLevel] = useState<ErrorLevel>(initial?.errorLevel ?? DEFAULT_ERROR_LEVEL);
  const [barcodeOptions, setBarcodeOptions] = useState<Options>(initial?.barcodeOptions ?? defaultBarcodeOptions);
  // remounts the uncontrolled side length field when the settings are reset
  const [fieldsKey, setFieldsKey] = useState(0);
  const isVTToggleOn = useMemo(() => vtType !== VariableTextType.NONE, [vtType]);
  const generatorRef = useRef<BarcodeRef | QRcodeRef>(null);
  const [sideLength, setSideLength] = useState<null | number>(() => (initial ? initial.sideLength : defaultSideLength));
  const isSideLengthValid = isLengthInRange(sideLength, MIN_QR_SIDE_LENGTH, maxSideLength, isInch);
  const pending = useRef(false);
  const [importing, setImporting] = useState(false);
  const [failed, setFailed] = useState(false);
  const [artworkSize, setArtworkSize] = useState<ArtworkSize | null>(null);
  const canImport = Boolean(text) && (tabKey === 'qrcode' ? isSideLengthValid : artworkSize !== null);
  const outside =
    tabKey === 'barcode' && artworkSize && (artworkSize.width > canvasWidth || artworkSize.height > canvasHeight);
  const settings: CodeSettings = {
    barcodeOptions,
    errorLevel,
    isInvert,
    sideLength,
    tabKey,
    text,
    vtOffset,
    vtType,
  };
  // Reset keeps the tab and restores its factory values, with Content cleared and variable data off
  const defaultSettings: CodeSettings = {
    barcodeOptions: defaultBarcodeOptions,
    errorLevel: DEFAULT_ERROR_LEVEL,
    isInvert: false,
    sideLength: defaultSideLength,
    tabKey,
    text: '',
    vtOffset: 0,
    vtType: VariableTextType.NONE,
  };
  const isDefault = isSameSettings(settings, defaultSettings);

  const handleReset = () => {
    setIsInvert(false);
    setFailed(false);
    setText('');
    setVtType(VariableTextType.NONE);
    setVtOffset(0);
    setErrorLevel(DEFAULT_ERROR_LEVEL);
    setBarcodeOptions(defaultBarcodeOptions);
    setSideLength(defaultSideLength);
    setFieldsKey((key) => key + 1);
  };

  const importCode = async () => {
    const svgElement = generatorRef.current?.getElem();
    const props = generatorRef.current?.getProps();
    let elem: SVGElement;

    if (!svgElement || !props || !canImport) {
      return;
    }

    const editableCaption = tabKey === 'barcode' && !isInvert && !isVTToggleOn && !!svgElement.querySelector('text');
    const batchCmd = HistoryCommandFactory.createBatchCommand(
      tabKey === 'qrcode' ? 'Import QR code' : 'Import barcode',
    );

    if (tabKey === 'qrcode') {
      elem = await importQrCodeSvgElement(svgElement, isInvert, { batchCmd });

      if (elem) {
        // scale to the chosen side length, as one undo step with the import
        const side = sideLength! * dpmm;

        selectionManager.selectOnly([elem]);
        [svgCanvas.setSvgElemSize('width', side), svgCanvas.setSvgElemSize('height', side)].forEach((cmd) => {
          if (cmd && !cmd.isEmpty()) batchCmd.addSubCommand(cmd);
        });
      }
    } else {
      elem = await importBarcodeSvgElement(svgElement, isInvert, {
        batchCmd,
        ...(editableCaption && { editableCaption }),
      });
    }

    // Import can return an empty list if the document changed while the job
    // was preparing. Keep the form and regenerate the mutated preview on retry.
    if (!elem) {
      if (!batchCmd.isEmpty()) batchCmd.unapply(undefined);

      throw new Error('No generated artwork imported');
    }

    if (isVTToggleOn) {
      setVariableCodeData(elem, vtType, vtOffset, isInvert, props, tabKey);
    }

    placeNewContent([elem as SVGGraphicsElement], batchCmd);

    if (editableCaption) {
      const { default: disassembleUse } = await import('@core/app/svgedit/operations/disassembleUse');

      await disassembleUse([elem], { parentCmd: batchCmd, showProgress: false, skipConfirm: true });
    }

    if (!batchCmd.isEmpty()) undoManager.addCommandToHistory(batchCmd);

    rememberSettings('code', settings);

    svgElement.remove();

    if (!editableCaption) selectionManager.selectOnly([elem], true);

    onClose();
  };

  // the insert keeps the canvas it started on: no canvas can be shown until it is done
  const handleOk = async () => {
    if (pending.current || !canImport) return;

    pending.current = true;
    setImporting(true);
    setFailed(false);
    try {
      await withCanvasLocked(importCode);
    } catch (error) {
      console.error('Failed to import generated code', error);
      setFailed(true);
      setFieldsKey((key) => key + 1);
    } finally {
      pending.current = false;
      setImporting(false);
    }
  };

  const tabOptions = useMemo(
    () => [
      { label: tCodeGenerator.qr_code, value: 'qrcode' as const },
      { label: tCodeGenerator.barcode, value: 'barcode' as const },
    ],
    [tCodeGenerator],
  );

  const tabSlot = (
    <Segmented<TabKey>
      block
      onChange={(value) => {
        // each tab starts from its own factory options, as when it was a fresh form
        setArtworkSize(null);
        setFailed(false);
        setTabKey(value);
        setIsInvert(false);
        setErrorLevel(DEFAULT_ERROR_LEVEL);
        setBarcodeOptions(defaultBarcodeOptions);
      }}
      options={tabOptions}
      value={tabKey}
    />
  );

  const onToggleVTType = () => {
    setVtType(isVTToggleOn ? VariableTextType.NONE : VariableTextType.NUMBER);
  };

  const vtOptions = useMemo(
    () => [
      { label: tOptionPanel.number, value: VariableTextType.NUMBER },
      { label: tOptionPanel.current_time, value: VariableTextType.TIME },
      { label: 'CSV', value: VariableTextType.CSV },
    ],
    [tOptionPanel],
  );

  const variableSettings = showVariableBlock && (
    <div className={styles['variable-block']}>
      <div className={styles.row}>
        <div className={styles.label}>
          {tOptionPanel.variable_text}
          <QuestionCircleOutlined
            className={styles.icon}
            onClick={() => browser.open(tOptionPanel.variable_text_link)}
          />
        </div>
        <Switch checked={isVTToggleOn} onChange={onToggleVTType} />
      </div>
      {isVTToggleOn && (
        <div className={styles.row}>
          <Select
            className={styles.select}
            onChange={(val) => setVtType(val)}
            onKeyDown={(e) => e.stopPropagation()}
            options={vtOptions}
            popupMatchSelectWidth={false}
            value={vtType}
          />
          {vtType !== VariableTextType.TIME && (
            <div className={styles.offset}>
              <div>{tOptionPanel.offset}</div>
              <UnitInput
                min={0}
                onChange={(val) => {
                  if (val != null) setVtOffset(val);
                }}
                precision={0}
                value={vtOffset}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );

  const renderContent = () =>
    tabKey === 'qrcode' ? (
      <QRCodeGenerator
        errorLevel={errorLevel}
        isInch={isInch}
        isInvert={isInvert}
        isSideLengthValid={isSideLengthValid}
        isVariable={isVTToggleOn}
        key={fieldsKey}
        maxSideLength={maxSideLength}
        onErrorLevelChange={setErrorLevel}
        onSideLengthChange={setSideLength}
        ref={generatorRef as RefObject<QRcodeRef>}
        setIsInvert={setIsInvert}
        setText={setText}
        sideLength={sideLength}
        tabSlot={tabSlot}
        text={text}
        variableSettings={variableSettings}
      />
    ) : (
      <BarcodeGenerator
        artworkSize={artworkSize}
        isInch={isInch}
        isInvert={isInvert}
        key={fieldsKey}
        onArtworkSizeChange={setArtworkSize}
        onOptionsChange={setBarcodeOptions}
        options={barcodeOptions}
        ref={generatorRef as RefObject<BarcodeRef>}
        setIsInvert={setIsInvert}
        setText={setText}
        tabSlot={tabSlot}
        text={text}
        variableSettings={variableSettings}
      />
    );

  return (
    <GeneratorDialog
      closable={!importing}
      disableMobileDrag
      footer={
        <GeneratorFooter reset={<ResetToDefaultButton disabled={isDefault || importing} onReset={handleReset} />}>
          <Button disabled={importing} onClick={onClose}>
            {tAlert.cancel}
          </Button>
          <Button disabled={!canImport} loading={importing} onClick={handleOk} type="primary">
            {tCodeGenerator.import}
          </Button>
        </GeneratorFooter>
      }
      keyboard={!importing}
      maskClosable={false}
      onCancel={() => !pending.current && onClose()}
      open
      title={tGenerators.code_generator}
    >
      {outside && <Alert message={topbar.alerts.outside_work_area_message} showIcon type="warning" />}
      {failed && <Alert message={popup.failed_to_load_svg} showIcon type="error" />}
      <div inert={importing} style={{ display: 'contents' }}>
        {renderContent()}
      </div>
    </GeneratorDialog>
  );
}
