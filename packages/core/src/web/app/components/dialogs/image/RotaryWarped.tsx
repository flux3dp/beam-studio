import React, { useEffect, useMemo, useState } from 'react';

import { Button, Modal, Segmented } from 'antd';

import AlertIcons from '@core/app/icons/alerts/AlertIcons';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { useStorageStore } from '@core/app/stores/storageStore';
import { getRotationAngle } from '@core/app/svgedit/transform/rotation';
import UnitInput from '@core/app/widgets/UnitInput';
import imageEdit from '@core/helpers/image-edit';
import { reportImageEditError, useImageEditTask } from '@core/helpers/image-edit-panel/useImageEditTask';
import { getSVGEditor } from '@core/helpers/svg-editor-helper';
import useI18n from '@core/helpers/useI18n';
import browser from '@core/implementations/browser';

import CompareButton from './CompareButton';
import styles from './RotaryWarped.module.scss';

const minDiameter = 0.01;

interface Props {
  elem: SVGImageElement;
  onClose: () => void;
}

const rotateImage = (w: number, h: number, rotation: number, source: CanvasImageSource): HTMLCanvasElement => {
  const canvas = document.createElement('canvas');
  const c = Math.abs(Math.cos(rotation));
  const s = Math.abs(Math.sin(rotation));
  const rotatedW = c * w + s * h;
  const rotatedH = s * w + c * h;

  canvas.width = Math.round(rotatedW);
  canvas.height = Math.round(rotatedH);

  const ctx = canvas.getContext('2d')!;

  ctx.save();
  ctx.translate(rotatedW / 2, rotatedH / 2);
  ctx.rotate(rotation);
  ctx.drawImage(source, -w / 2, -h / 2, w, h);
  ctx.restore();

  return canvas;
};

const rotateCorners = (w: number, h: number, rotation: number, points: number[][]) => {
  const c = Math.abs(Math.cos(rotation));
  const s = Math.abs(Math.sin(rotation));
  const rotatedW = c * w + s * h;
  const rotatedH = s * w + c * h;

  return points.map(([x, y]) => {
    const newX = x - w / 2;
    const newY = y - h / 2;
    const newX2 = newX * Math.cos(rotation) - newY * Math.sin(rotation);
    const newY2 = newX * Math.sin(rotation) + newY * Math.cos(rotation);

    return [newX2 + rotatedW / 2, newY2 + rotatedH / 2];
  });
};

interface WarpMetadata {
  a: number;
  b: number;
  heightRatio?: number;
  origImage: string;
  widthRatio?: number;
}

// The pixel operation always starts from the unwarped source. Adjust the
// current placement by the change in padding, keeping its centre and any
// manual resizing since the preceding application.
function resizePlacement(elem: SVGImageElement, sx: number, sy: number) {
  const read = (name: string) => Number.parseFloat(elem.getAttribute(name) ?? '0');
  const changes: Record<string, number> = {};

  if (sx !== 1) {
    changes.width = read('width') * sx;
    changes.x = read('x') + (read('width') - changes.width) / 2;
  }

  if (sy !== 1) {
    changes.height = read('height') * sy;
    changes.y = read('y') + (read('height') - changes.height) / 2;
  }

  return changes;
}

const RotaryWarped = ({ elem, onClose }: Props): React.JSX.Element => {
  const lang = useI18n();
  const {
    beambox: { photo_edit_panel: t },
    global: tGlobal,
  } = lang;
  const isInch = useStorageStore((state) => state.isInch);
  const [inputType, setInputType] = useState<number>(0);
  const [previewImgUrl, setPreviewImgUrl] = useState<string>('');
  const [originalImgUrl, setOriginalImgUrl] = useState<string>('');
  const [showOriginal, setShowOriginal] = useState<boolean>(false);
  const {
    imgUrl: currentUrl,
    isFullColor,
    shading,
    threshold,
  } = useMemo(() => imageEdit.getImageAttributes(elem), [elem]);
  const rotation = useMemo(() => getRotationAngle(elem, true), [elem]);
  const previous = useMemo(() => {
    const data = elem.getAttribute('data-trapezoid');

    if (!data) return null;

    try {
      return JSON.parse(data) as WarpMetadata;
    } catch (err) {
      console.error('Failed to parse data-trapezoid', err);

      return null;
    }
  }, [elem]);
  const imgUrl = previous?.origImage || currentUrl;
  const [diameterA, setDiaMeterA] = useState(
    Math.max(minDiameter, previous?.a ?? useDocumentStore.getState()['rotary-chuck-obj-d']),
  );
  const [diameterB, setDiaMeterB] = useState(
    Math.max(minDiameter, previous?.b ?? useDocumentStore.getState()['rotary-chuck-obj-d']),
  );
  const { run } = useImageEditTask(elem, currentUrl);
  const [loaded, setLoaded] = useState<null | {
    image: HTMLImageElement;
    preview: HTMLCanvasElement | HTMLImageElement;
  }>(null);
  const segmentOptions = useMemo(
    () => [
      { label: t.diameter, value: 0 },
      { label: t.circumference, value: 1 },
    ],
    [t],
  );

  useEffect(() => {
    const image = new Image();

    setLoaded(null);
    image.onload = () => {
      try {
        const longSide = Math.max(image.width, image.height);
        const ratio = Math.min(600 / longSide, 1);
        const preview =
          ratio < 1 || rotation !== 0 ? rotateImage(image.width * ratio, image.height * ratio, rotation, image) : image;

        setOriginalImgUrl(preview instanceof HTMLCanvasElement ? preview.toDataURL() : imgUrl);
        setLoaded({ image, preview });
      } catch (error) {
        reportImageEditError(error);
      }
    };
    image.onerror = () => reportImageEditError(new Error('Cannot load the original rotary image'));
    image.src = imgUrl;

    return () => {
      image.onload = null;
      image.onerror = null;
    };
  }, [imgUrl, rotation]);

  useEffect(() => {
    if (!loaded) return;

    const max = Math.max(diameterA, diameterB);
    const min = Math.min(diameterA, diameterB);

    if (max === min || min <= 0) {
      setPreviewImgUrl(originalImgUrl);

      return;
    }

    try {
      const url = imageEdit.trapezoid(loaded.preview, {
        dir: diameterA < diameterB ? 3 : 1,
        factor: min / max,
        fixSize: true,
        returnType: 'base64',
      }) as string;

      setPreviewImgUrl(url);
    } catch (error) {
      setLoaded(null);
      reportImageEditError(error);
    }
  }, [diameterA, diameterB, loaded, originalImgUrl]);

  const apply = async (isCurrent: () => boolean) => {
    if (!loaded || !isCurrent()) return;

    const { image } = loaded;
    const resize = (widthRatio: number, heightRatio: number) =>
      resizePlacement(elem, widthRatio / (previous?.widthRatio || 1), heightRatio / (previous?.heightRatio || 1));
    const max = Math.max(diameterA, diameterB);
    const min = Math.min(diameterA, diameterB);

    if (max === min) {
      if (elem.getAttribute('data-trapezoid')) {
        const base64Img = await imageEdit.generateBase64Image(imgUrl, shading, threshold, isFullColor);

        if (!isCurrent()) return;

        imageEdit.addBatchCommand('Image Edit: Rotary Warp', elem, {
          ...resize(1, 1),
          origImage: imgUrl,
          'xlink:href': base64Img,
        });
      }

      onClose();

      return;
    }

    if (max <= 0 || min <= 0) {
      onClose();

      return;
    }

    const { height: origH, width: origW } = image;
    const source = rotation ? rotateImage(origW, origH, rotation, image) : image;
    let corners = [
      [0, 0],
      [origW, 0],
      [origW, origH],
      [0, origH],
    ];

    if (rotation) {
      corners = rotateCorners(origW, origH, rotation, corners);
    }

    const factor = min / max;
    const dir = diameterA < diameterB ? 3 : 1;
    let result = imageEdit.trapezoid(source, {
      dir,
      factor,
      fixSize: true,
      returnType: 'canvas',
    }) as HTMLCanvasElement;

    corners = imageEdit.calculateTrapezoidPoints(corners, source.width, source.height, {
      dir,
      factor,
      fixSize: true,
    });

    if (rotation) {
      corners = rotateCorners(result.width, result.height, -rotation, corners);
      result = rotateImage(result.width, result.height, -rotation, result);

      const [maxX, maxY, minX, minY] = corners.reduce(
        (acc, [x, y]) => {
          acc[0] = Math.max(acc[0], x);
          acc[1] = Math.max(acc[1], y);
          acc[2] = Math.min(acc[2], x);
          acc[3] = Math.min(acc[3], y);

          return acc;
        },
        [0, 0, Infinity, Infinity],
      );
      const dw = Math.floor(Math.min(minX, result.width - maxX));
      const dh = Math.floor(Math.min(minY, result.height - maxY));
      const newCanvas = document.createElement('canvas');
      const newW = result.width - dw * 2;
      const newH = result.height - dh * 2;

      newCanvas.width = newW;
      newCanvas.height = newH;

      const ctx = newCanvas.getContext('2d')!;

      ctx.drawImage(result, dw, dh, newW, newH, 0, 0, newW, newH);
      result = newCanvas;
    }

    const blob = await new Promise<Blob | null>((resolve) => result.toBlob(resolve));

    if (!isCurrent()) return;

    if (!blob) throw new Error('Cannot encode rotary image');

    const url = URL.createObjectURL(blob);
    let committed = false;

    try {
      const base64Img = await imageEdit.generateBase64Image(url, shading, threshold, isFullColor);

      if (!isCurrent()) return;

      const widthRatio = result.width / origW;
      const heightRatio = result.height / origH;
      const metadata: WarpMetadata = { a: diameterA, b: diameterB, heightRatio, origImage: imgUrl, widthRatio };

      imageEdit.addBatchCommand('Image Edit: Rotary Warp', elem, {
        ...resize(widthRatio, heightRatio),
        'data-trapezoid': JSON.stringify(metadata),
        origImage: url,
        'xlink:href': base64Img,
      });
      committed = true;
    } finally {
      if (!committed) URL.revokeObjectURL(url);
    }

    getSVGEditor().updateContextPanel();
    onClose();
  };

  const handleApply = () => run(apply, { id: 'rotary-warped' });

  const renderSVG = () => {
    if (!loaded) return null;

    let { height, width } = loaded.preview;
    const longSide = Math.max(width, height);

    width /= longSide;
    height /= longSide;

    const l = (0.5 - width / 2) * 100;
    const r = (0.5 + width / 2) * 100;
    let aRatio = 1;
    let bRatio = 1;

    if (diameterA > diameterB) {
      aRatio = diameterB / diameterA;
    } else {
      bRatio = diameterA / diameterB;
    }

    const aTop = (0.5 - (height / 2) * aRatio) * 100;
    const aBottom = (0.5 + (height / 2) * aRatio) * 100;
    const bTop = (0.5 - (height / 2) * bRatio) * 100;
    const bBottom = (0.5 + (height / 2) * bRatio) * 100;

    return (
      <svg>
        <line className={styles.gray} x1={`${l}%`} x2={`${r}%`} y1={`${aTop}%`} y2={`${bTop}%`} />
        <line className={styles.gray} x1={`${l}%`} x2={`${r}%`} y1={`${aBottom}%`} y2={`${bBottom}%`} />
        {[
          { bottom: aBottom, color: styles.blue, top: aTop, x: l },
          { bottom: bBottom, color: styles.orange, top: bTop, x: r },
        ].map(({ bottom, color, top, x }) => (
          <g key={color}>
            <line className={styles.underlay} x1={`${x}%`} x2={`${x}%`} y1={`${top}%`} y2={`${bottom}%`} />
            <line className={color} x1={`${x}%`} x2={`${x}%`} y1={`${top}%`} y2={`${bottom}%`} />
            {[top, bottom].map((y, index) => (
              <g key={index}>
                <circle className={styles.halo} cx={`${x}%`} cy={`${y}%`} r="4" />
                <circle className={color} cx={`${x}%`} cy={`${y}%`} r="4" />
              </g>
            ))}
          </g>
        ))}
      </svg>
    );
  };

  return (
    <Modal
      centered
      className={styles.modal}
      footer={
        <div className={styles.footer}>
          <div>
            <CompareButton onChange={setShowOriginal} pressed={showOriginal} />
          </div>
          <div>
            <Button onClick={onClose}>{tGlobal.cancel}</Button>
            <Button disabled={!loaded} onClick={handleApply} type="primary">
              {t.warp}
            </Button>
          </div>
        </div>
      }
      maskClosable={false}
      onCancel={onClose}
      open
      title={t.rotary_warped}
      width={630}
    >
      <div className={styles.container}>
        <div className={styles.thumbnail}>
          <div className={styles['img-container']}>
            <img src={originalImgUrl || imgUrl} style={{ opacity: showOriginal ? 1 : 0 }} />
            <img src={previewImgUrl || imgUrl} style={{ opacity: showOriginal ? 0 : 1 }} />
            {renderSVG()}
          </div>
        </div>
        <div className={styles.controls}>
          <img className={styles.diagram} src="core-img/image-edit/rotary-warped-example.png" />
          <Segmented
            id="input_type"
            onChange={(val: number) => setInputType(val)}
            options={segmentOptions}
            value={inputType}
          />
          <div className={styles.inputs}>
            <div className={styles.control}>
              <div className={styles.title}>
                <label htmlFor="input_a">{`${segmentOptions[inputType].label} A`}</label>
              </div>
              <UnitInput
                addonAfter={isInch ? 'in' : 'mm'}
                className={styles.input}
                id="input_a"
                isInch={isInch}
                min={inputType === 0 ? minDiameter : minDiameter * Math.PI}
                onChange={(val) => {
                  if (val === null) return;

                  setDiaMeterA(Math.max(minDiameter, inputType === 0 ? val : val / Math.PI));
                }}
                precision={isInch ? 4 : 2}
                value={inputType === 0 ? diameterA : diameterA * Math.PI}
              />
            </div>
            <div className={styles.control}>
              <div className={styles.title}>
                <label htmlFor="input_b">{`${segmentOptions[inputType].label} B`}</label>
              </div>
              <UnitInput
                addonAfter={isInch ? 'in' : 'mm'}
                className={styles.input}
                id="input_b"
                isInch={isInch}
                min={inputType === 0 ? minDiameter : minDiameter * Math.PI}
                onChange={(val) => {
                  if (val === null) return;

                  setDiaMeterB(Math.max(minDiameter, inputType === 0 ? val : val / Math.PI));
                }}
                precision={isInch ? 4 : 2}
                value={inputType === 0 ? diameterB : diameterB * Math.PI}
              />
            </div>
            <div>
              <Button className={styles.link} onClick={() => browser.open(t.rotary_warped_link)} type="link">
                {lang.alert.learn_more}
                <AlertIcons.ExtLink className={styles.icon} />
              </Button>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
};

export default RotaryWarped;
