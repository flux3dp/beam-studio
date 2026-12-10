import React, { useEffect, useMemo, useRef } from 'react';

import { PreviewHeading } from '@core/app/components/Generators/GeneratorDialog';

import { PX_TO_MM_RATIO } from '../constants';
import useKeychainShapeStore from '../useKeychainShapeStore';

import styles from './Preview.module.scss';
import ViewModeToggle from './ViewModeToggle';

const Preview = (): React.JSX.Element => {
  const category = useKeychainShapeStore((s) => s.category);
  const shape = useKeychainShapeStore((s) => s.shape);
  const viewMode = useKeychainShapeStore((s) => s.viewMode);
  const sizeRatio = useKeychainShapeStore((s) => s.sizeRatio);
  const { bounds: { height = 0, width = 0 } = {} } = shape ?? {};

  useEffect(() => {
    const { applyOptions, buildBaseShape } = useKeychainShapeStore.getState();

    buildBaseShape(category).then((isFresh) => {
      if (isFresh) applyOptions();
    });
  }, [category]);

  const svgElement = useMemo(() => {
    if (!shape) return null;

    return viewMode === 'design' ? shape.designSvg : shape.explodedSvg;
  }, [shape, viewMode]);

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

  const dimensionsMm = useMemo(
    () => ({
      height: (height * sizeRatio) / PX_TO_MM_RATIO,
      width: (width * sizeRatio) / PX_TO_MM_RATIO,
    }),
    [height, width, sizeRatio],
  );

  return (
    <div className={styles.container}>
      <PreviewHeading>{`${dimensionsMm.width.toFixed(0)} × ${dimensionsMm.height.toFixed(0)}\u00A0mm`}</PreviewHeading>
      <div className={styles.canvas} ref={svgContainerRef} />
      <ViewModeToggle designSvg={shape?.designSvg ?? null} explodedSvg={shape?.explodedSvg ?? null} />
    </div>
  );
};

Preview.displayName = 'Preview';

export default Preview;
