import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';

import { QuestionCircleOutlined } from '@ant-design/icons';
import { Stage } from '@react-three/drei';
import { Button, Modal } from 'antd';
import classNames from 'classnames';
import * as THREE from 'three';

import constant from '@core/app/actions/beambox/constant';
import previewModeBackgroundDrawer from '@core/app/actions/beambox/preview-mode-background-drawer';
import curveEngravingModeController from '@core/app/actions/canvas/curveEngravingModeController';
import Canvas from '@core/app/widgets/three/Canvas';
import translateErrorMessage from '@core/helpers/device/curve-measurer/translateError';
import { formatSupportMessage } from '@core/helpers/error/formatSupportMessage';
import { loadPreviewImage } from '@core/helpers/image/previewImage';
import isDev from '@core/helpers/is-dev';
import useI18n from '@core/helpers/useI18n';
import browser from '@core/implementations/browser';

import styles from './CurveEngraving.module.scss';
import getCanvasImage from './getCanvasImage';
import Plane from './Plane';

interface Props {
  onClose: () => void;
}

const CurveEngraving = ({ onClose }: Props): React.JSX.Element => {
  const lang = useI18n();
  const [data, setData] = useState(curveEngravingModeController.data!);
  const [displayData, setDisplayData] = useState(curveEngravingModeController.displayData!);
  const [image, setImage] = useState<string | undefined>();
  const [imageFailed, setImageFailed] = useState(false);
  const [displayCanvas, setDisplayCanvas] = useState(false);
  const [displayCamera, setDisplayCamera] = useState(false);
  const [selectedIndices, setSelectedIndices] = useState<Set<number>>(new Set());
  const [isAntdMotionCompleted, setIsAntdMotionCompleted] = useState(false);
  const [doSubdivision, setDoSubdivision] = useState(true);
  const isDevMode = useMemo(() => isDev(), []);

  useEffect(() => {
    // Wait for the antd modal transition before mounting WebGL.
    const timer = setTimeout(() => setIsAntdMotionCompleted(true), 500);

    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    setImage(undefined);
    setImageFailed(false);

    if (!displayCamera && !displayCanvas) return;

    let cancelled = false;

    const draw = async () => {
      const { dpmm } = constant;
      const { height, minX: x, minY: y, width } = displayData;
      const outCanvas = document.createElement('canvas');

      outCanvas.width = Math.round(width * dpmm);
      outCanvas.height = Math.round(height * dpmm);

      const ctx = outCanvas.getContext('2d');

      if (!ctx || !outCanvas.width || !outCanvas.height) throw new Error('Invalid texture size');

      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, outCanvas.width, outCanvas.height);

      if (displayCamera) {
        const url = await previewModeBackgroundDrawer.getCameraCanvasUrl();

        if (cancelled) return;

        const source = await loadPreviewImage(url);

        if (cancelled) return;

        ctx.drawImage(source, -x * dpmm, -y * dpmm);
      }

      if (displayCanvas) {
        const bitmap = await getCanvasImage(x * dpmm, y * dpmm, width * dpmm, height * dpmm);

        if (!bitmap) throw new Error('Empty artwork crop');

        try {
          if (cancelled) return;

          ctx.drawImage(bitmap, 0, 0);
        } finally {
          bitmap.close();
        }
      }

      const result = outCanvas.toDataURL('image/jpeg', 1);

      if (result === 'data:,') throw new Error('Failed to encode texture');

      setImage(result);
    };

    void draw().catch(() => {
      if (!cancelled) setImageFailed(true);
    });

    return () => {
      cancelled = true;
    };
  }, [displayData, displayCanvas, displayCamera]);

  const toggleSelectIdx = (idx: number) => {
    if (selectedIndices.has(idx)) {
      selectedIndices.delete(idx);
    } else {
      selectedIndices.add(idx);
    }

    setSelectedIndices(new Set(selectedIndices));
  };

  const handleRemeasure = useCallback(async () => {
    const indices = Array.from(selectedIndices).sort((a, b) => a - b);
    const res = await curveEngravingModeController.remeasurePoints(indices);

    if (res) {
      setData(curveEngravingModeController.data!);
      setDisplayData(curveEngravingModeController.displayData!);
      setSelectedIndices(new Set());
    }
  }, [selectedIndices]);

  const measureError = useMemo(() => {
    if (selectedIndices.size === 1) {
      const err = data.errors.flat()[Array.from(selectedIndices)[0]];

      if (err) return translateErrorMessage(err);
    }

    return null;
  }, [data, selectedIndices]);

  return (
    <Modal
      centered
      footer={[
        <Button disabled={selectedIndices.size === 0} key="remeasure" onClick={handleRemeasure}>
          {lang.curve_engraving.remeasure}
        </Button>,
        <Button key="close" onClick={onClose} type="primary">
          {lang.buttons.done}
        </Button>,
      ]}
      maskClosable={false}
      onCancel={onClose}
      open
      title={lang.curve_engraving.preview_3d_curve}
      width={540}
    >
      <div className={classNames(styles['err-container'], { [styles.gray]: isAntdMotionCompleted })}>
        {imageFailed && !measureError && (
          <div className={styles.err} role="alert">
            {lang.beambox.ai_generate.upload.read_failed}
          </div>
        )}
        {measureError && (
          <>
            <div className={styles.err}>{formatSupportMessage(measureError.message)}</div>
            {measureError.link && (
              <Button
                className={styles.info}
                color="default"
                onClick={() => browser.open(measureError.link!)}
                variant="link"
              >
                <QuestionCircleOutlined className={styles.link} />
              </Button>
            )}
          </>
        )}
      </div>
      <div className={styles.container}>
        {isAntdMotionCompleted && (
          <Canvas
            camera={{
              far: 1000,
              fov: 55,
              near: 0.1,
              position: [0, 0, Math.max(displayData.width, displayData.height)],
            }}
            gl={{ antialias: true, toneMapping: THREE.NoToneMapping }}
            linear
          >
            <Stage adjustCamera={1} environment={null} shadows={false}>
              <Suspense fallback={null}>
                <Plane
                  data={data}
                  displayData={displayData}
                  doSubdivision={doSubdivision}
                  selectedIndices={selectedIndices}
                  textureSource={image}
                  toggleSelectedIndex={toggleSelectIdx}
                />
              </Suspense>
            </Stage>
          </Canvas>
        )}
      </div>
      <div className={styles.buttons}>
        <Button
          ghost={displayCanvas}
          onClick={() => setDisplayCanvas((cur) => !cur)}
          shape="round"
          type={displayCanvas ? 'primary' : 'default'}
        >
          {lang.curve_engraving.apply_artwork}
        </Button>
        <Button
          ghost={displayCamera}
          onClick={() => setDisplayCamera((cur) => !cur)}
          shape="round"
          type={displayCamera ? 'primary' : 'default'}
        >
          {lang.curve_engraving.apply_camera}
        </Button>
        {isDevMode && (
          <Button
            ghost={doSubdivision}
            onClick={() => setDoSubdivision((cur) => !cur)}
            shape="round"
            type={doSubdivision ? 'primary' : 'default'}
          >
            subdivide
          </Button>
        )}
      </div>
      <div className={styles.hint}>{lang.curve_engraving.click_to_select_point}</div>
    </Modal>
  );
};

export default CurveEngraving;
