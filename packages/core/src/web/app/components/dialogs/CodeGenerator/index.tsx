import type { RefObject } from 'react';
import React, { useMemo, useRef, useState } from 'react';

import { QuestionCircleOutlined } from '@ant-design/icons';
import { Button, ConfigProvider, Flex, Segmented, Switch } from 'antd';

import { dpmm } from '@core/app/actions/beambox/constant';
import useBoxgenWorkarea from '@core/app/components/boxgen/useBoxgenWorkarea';
import HistoryCommandFactory from '@core/app/svgedit/history/HistoryCommandFactory';
import undoManager from '@core/app/svgedit/history/undoManager';
import placeNewContent from '@core/app/svgedit/operations/placeNewContent';
import selectionManager from '@core/app/svgedit/selection';
import Select from '@core/app/widgets/AntdSelect';
import DraggableModal from '@core/app/widgets/DraggableModal';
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
import styles from './index.module.scss';
import QRCodeGenerator from './QRCodeGenerator';
import type { QRcodeRef } from './QRCodePreview';
import { DEFAULT_QR_SIDE_LENGTH, isLengthInRange, MIN_QR_SIDE_LENGTH } from './sizeUtils';
import { importBarcodeSvgElement, importQrCodeSvgElement } from './svgOperation';

let svgCanvas: ISVGCanvas;

getSVGAsync(({ Canvas }) => {
  svgCanvas = Canvas;
});

interface Props {
  onClose: () => void;
}

type TabKey = 'barcode' | 'qrcode';

export default function CodeGenerator({ onClose }: Props): React.JSX.Element {
  const {
    alert: tAlert,
    beambox: {
      right_panel: {
        object_panel: { option_panel: tOptionPanel },
      },
    },
    code_generator: tCodeGenerator,
    generators: tGenerators,
  } = useI18n();
  const [tabKey, setTabKey] = useState<TabKey>('qrcode');
  const [isInvert, setIsInvert] = useState(false);
  const [text, setText] = useState('');
  const [vtType, setVtType] = useState(VariableTextType.NONE);
  const [vtOffset, setVtOffset] = useState(0);
  const workarea = useWorkarea();
  const showVariableBlock = useMemo(isVariableTextSupported, [workarea]);
  const isVTToggleOn = useMemo(() => vtType !== VariableTextType.NONE, [vtType]);
  const generatorRef = useRef<BarcodeRef | QRcodeRef>(null);
  const {
    lengthUnit: { unit },
    workarea: { canvasHeight, canvasWidth },
  } = useBoxgenWorkarea();
  const isInch = unit === 'inch';
  const maxSideLength = Math.min(canvasWidth, canvasHeight);
  const [sideLength, setSideLength] = useState<null | number>(() => Math.min(DEFAULT_QR_SIDE_LENGTH, maxSideLength));
  const isSideLengthValid = isLengthInRange(sideLength, MIN_QR_SIDE_LENGTH, maxSideLength, isInch);
  const [artworkSize, setArtworkSize] = useState<ArtworkSize | null>(null);
  const canImport = Boolean(text) && (tabKey === 'qrcode' ? isSideLengthValid : artworkSize !== null);

  const handleOk = async () => {
    const svgElement = generatorRef.current?.getElem();
    const props = generatorRef.current?.getProps();
    let elem: SVGElement;

    if (!svgElement || !props || !canImport) {
      return;
    }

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
      elem = await importBarcodeSvgElement(svgElement, isInvert, { batchCmd });
    }

    if (elem && isVTToggleOn) {
      setVariableCodeData(elem, vtType, vtOffset, isInvert, props, tabKey);
    }

    if (elem) placeNewContent([elem as SVGGraphicsElement], batchCmd);

    if (!batchCmd.isEmpty()) undoManager.addCommandToHistory(batchCmd);

    svgElement.remove();

    if (elem) selectionManager.selectOnly([elem], true);

    onClose();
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
      className={styles['accent-segmented']}
      onChange={(value) => {
        setTabKey(value);
        setIsInvert(false);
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

  const renderContent = () =>
    tabKey === 'qrcode' ? (
      <QRCodeGenerator
        isInch={isInch}
        isInvert={isInvert}
        isSideLengthValid={isSideLengthValid}
        maxSideLength={maxSideLength}
        onSideLengthChange={setSideLength}
        ref={generatorRef as RefObject<QRcodeRef>}
        setIsInvert={setIsInvert}
        setText={setText}
        sideLength={sideLength}
        tabSlot={tabSlot}
        text={text}
      />
    ) : (
      <BarcodeGenerator
        artworkSize={artworkSize}
        isInch={isInch}
        isInvert={isInvert}
        onArtworkSizeChange={setArtworkSize}
        ref={generatorRef as RefObject<BarcodeRef>}
        setIsInvert={setIsInvert}
        setText={setText}
        tabSlot={tabSlot}
        text={text}
      />
    );

  return (
    <DraggableModal
      disableMobileDrag
      footer={
        <Flex justify="space-between">
          <Button onClick={onClose}>{tAlert.cancel}</Button>
          <Button disabled={!canImport} onClick={handleOk} type="primary">
            {tCodeGenerator.import}
          </Button>
        </Flex>
      }
      maskClosable={false}
      onCancel={onClose}
      open
      title={tGenerators.code_generator}
      width={840}
    >
      <ConfigProvider theme={{ components: { Segmented: { itemSelectedColor: '#1677ff' } } }}>
        {renderContent()}
      </ConfigProvider>
      {showVariableBlock && (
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
                      if (val) setVtOffset(val);
                    }}
                    precision={0}
                    value={vtOffset}
                  />
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </DraggableModal>
  );
}
