import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';

import { CodeSandboxOutlined } from '@ant-design/icons';
import { Spin } from 'antd';

import { PreviewHeading } from '@core/app/components/Generators/GeneratorDialog';
import { DesignModes } from '@core/app/components/Generators/PreviewModes';
import { useStorageStore } from '@core/app/stores/storageStore';
import useI18n from '@core/helpers/useI18n';

import { KEYCHAIN_COLORS, PX_TO_MM_RATIO } from '../constants';
import { exportSize } from '../exportSize';
import useKeychainShapeStore from '../useKeychainShapeStore';

import type { Finish } from './keychainModel';
import styles from './Preview.module.scss';

const ProductView = lazy(() => import('./ProductView'));

const Preview = (): React.JSX.Element => {
  const { keychain_generator: t, recipe_generator } = useI18n();
  const isInch = useStorageStore((s) => s.isInch);
  const setViewMode = useKeychainShapeStore((s) => s.setViewMode);
  const [finish, setFinish] = useState<Finish>('blue');
  const [product, setProduct] = useState(true);
  const ratio = useKeychainShapeStore((s) => s.state.ratio);
  const category = useKeychainShapeStore((s) => s.category);
  const shape = useKeychainShapeStore((s) => s.shape);
  const viewMode = useKeychainShapeStore((s) => s.viewMode);
  const sizeRatio = useKeychainShapeStore((s) => s.sizeRatio);
  const bounds = shape?.bounds;

  useEffect(() => {
    const { applyOptions, buildBaseShape } = useKeychainShapeStore.getState();

    buildBaseShape(category).then((isFresh) => {
      if (isFresh) applyOptions();
    });
  }, [category]);

  const svgElement = useMemo(() => {
    if (!shape || product) return null;

    return viewMode === 'design' ? shape.designSvg : shape.explodedSvg;
  }, [shape, viewMode, product]);

  const svgContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = svgContainerRef.current;

    if (!container) return;

    while (container.firstChild) container.removeChild(container.firstChild);

    if (svgElement) {
      const clone = svgElement.cloneNode(true) as SVGSVGElement;

      clone.setAttribute('width', '100%');
      clone.setAttribute('height', '100%');
      container.appendChild(clone);
    }
  }, [svgElement]);

  const size =
    shape && !product && viewMode === 'exploded'
      ? exportSize(shape, sizeRatio)
      : {
          height: (bounds?.height ?? 0) * sizeRatio,
          width: (bounds?.width ?? 0) * sizeRatio,
        };
  const format = (px: number) => {
    const mm = px / PX_TO_MM_RATIO;

    return isInch ? (mm / 25.4).toFixed(2) : Number(mm.toFixed(2));
  };
  const exploded = !product && viewMode === 'exploded';
  const colors = KEYCHAIN_COLORS.exploded;
  const hasEmboss = shape && (shape.innerPath || shape.decorations.emboss.length > 0);
  const legend = [
    { color: colors.base, label: recipe_generator.cut },
    shape?.decorations.engraving.length && { color: colors.engraving, label: recipe_generator.engrave },
    hasEmboss && { color: colors.embossAlign, label: t.emboss_guide },
    hasEmboss && { color: colors.emboss, label: t.emboss },
  ];

  return (
    <div className={styles.container}>
      <PreviewHeading heading={`${t.size_scale} · ${ratio}%`}>
        {shape &&
          size.width > 0 &&
          size.height > 0 &&
          `${format(size.width)} × ${format(size.height)}\u00A0${isInch ? 'in' : 'mm'}`}
      </PreviewHeading>
      <div aria-busy={!shape} className={styles.canvas}>
        {!shape && <Spin delay={200} />}
        {product && shape && bounds && bounds.width > 0 && bounds.height > 0 && (
          <Suspense fallback={<Spin />}>
            <ProductView finish={finish} onFinish={setFinish} />
          </Suspense>
        )}
        {!product && <div className={styles.art} ref={svgContainerRef} />}
      </div>
      {exploded && shape && size.width > 0 && (
        <div className={styles.legend}>
          {legend.map((entry) =>
            entry ? (
              <span key={entry.color}>
                <i style={{ backgroundColor: entry.color }} />
                {entry.label}
              </span>
            ) : null,
          )}
        </div>
      )}
      <DesignModes
        extra={{ active: product, icon: <CodeSandboxOutlined />, label: '3D', onClick: () => setProduct(true) }}
        onChange={(mode) => {
          setProduct(false);
          setViewMode(mode);
        }}
        value={viewMode}
      />
    </div>
  );
};

Preview.displayName = 'Preview';

export default Preview;
