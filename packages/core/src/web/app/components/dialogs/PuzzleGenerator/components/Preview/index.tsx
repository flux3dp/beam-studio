import React, { useEffect, useMemo, useState } from 'react';

import { PictureOutlined } from '@ant-design/icons';
import type Konva from 'konva';
import { Group, Image, Layer, Stage } from 'react-konva';
import useImage from 'use-image';

import { PreviewHeading } from '@core/app/components/Generators/GeneratorDialog';
import { DesignModes } from '@core/app/components/Generators/PreviewModes';
import { useStorageStore } from '@core/app/stores/storageStore';
import useI18n from '@core/helpers/useI18n';

import { COLORS, MM_PER_INCH, STAGE_PADDING, STROKE_PX } from '../../constants';
import type { ViewMode } from '../../constants';
import { computeExportLayout, computeImagePlacement, computePuzzleGeometry, drawShapeClipPath } from '../../geometry';
import useContainerSize from '../../hooks/useContainerSize';
import type { ClipContext, PuzzleGeometry, PuzzleState, PuzzleTypeConfig } from '../../types';

import computeViewLayout from './computeViewLayout';
import DesignScene from './DesignScene';
import ExplodedScene from './ExplodedScene';
import styles from './Preview.module.scss';

interface PreviewProps {
  onGeometryComputed?: (geometry: PuzzleGeometry) => void;
  onViewModeChange: (mode: ViewMode) => void;
  state: PuzzleState;
  typeConfig: PuzzleTypeConfig;
  viewMode: ViewMode;
}

const Preview = ({
  onGeometryComputed,
  onViewModeChange,
  state,
  typeConfig,
  viewMode,
}: PreviewProps): React.JSX.Element => {
  const { puzzle_generator: t, recipe_generator } = useI18n();
  const isInch = useStorageStore((s) => s.isInch);
  const { containerRef, size: stageSize } = useContainerSize();

  const shapeType = typeConfig.id;
  const [wood, setWood] = useState(true);
  const showWood = wood && viewMode === 'design';
  const [grain] = useImage(showWood ? 'core-img/material-catalog/wood_plywood.jpg' : '');
  const colors = showWood
    ? { ...COLORS.design, boardBase: '#77441c', pieces: '#60330f', raisedEdges: '#74401d' }
    : COLORS[viewMode];

  // Destructure geometry-affecting fields for stable memoization
  const { border, columns, image, orientation, pieceSize, rows, tabSize, typeId } = state;
  const puzzleRadius = 'radius' in state ? state.radius : undefined;

  // Core data — only recompute when geometry-affecting fields change
  // (excludes viewMode, image.*, etc.)
  const geometry = useMemo(
    () => computePuzzleGeometry(state, shapeType),
    // eslint-disable-next-line hooks/exhaustive-deps
    [
      border.enabled,
      border.radius,
      border.width,
      columns,
      image.bleed,
      image.dataUrl,
      image.enabled,
      image.exportAs,
      orientation,
      pieceSize,
      puzzleRadius,
      rows,
      shapeType,
      tabSize,
      typeId,
    ],
  );

  // Report geometry to parent for export optimization
  useEffect(() => {
    onGeometryComputed?.(geometry);
  }, [geometry, onGeometryComputed]);

  const { meta } = geometry;

  // Clip functions for boundary and image
  const createClipFunc =
    (clipContext: ClipContext): ((ctx: Konva.Context) => void) =>
    (ctx: Konva.Context) =>
      drawShapeClipPath(ctx as unknown as CanvasRenderingContext2D, clipContext);

  const boundaryClip = useMemo(() => {
    if (meta.fillsBoundingBox) return undefined;

    return createClipFunc(geometry.clipContext);
  }, [meta.fillsBoundingBox, geometry.clipContext]);

  const imageClip = useMemo(() => {
    // Bleed is exported, but the assembled product stops at the cut perimeter.
    if (showWood) return createClipFunc(geometry.clipContext);

    const expandedContext: ClipContext = {
      ...geometry.clipContext,
      height: geometry.clipContext.height + state.image.bleed * 2,
      width: geometry.clipContext.width + state.image.bleed * 2,
    };

    return createClipFunc(expandedContext);
  }, [state.image.bleed, geometry.clipContext, showWood]);

  // View layout
  const viewLayout = useMemo(
    () =>
      computeViewLayout(
        viewMode,
        stageSize.width,
        stageSize.height,
        STAGE_PADDING,
        STAGE_PADDING,
        geometry,
        state.border.enabled,
      ),
    [stageSize, viewMode, geometry, state.border.enabled],
  );

  // Image overlay rendering
  const [konvaImage, imageStatus] = useImage(
    state.image.enabled && state.image.dataUrl ? state.image.dataUrl : '',
    'anonymous',
  );

  useEffect(() => {
    if (imageStatus === 'failed') {
      console.warn('Failed to load preview image from data URL');
    }
  }, [imageStatus]);

  const imageLayout = useMemo(() => {
    if (!konvaImage || !state.image.enabled) return null;

    return computeImagePlacement(konvaImage.width, konvaImage.height, geometry.layout, state.image);
  }, [konvaImage, state.image, geometry.layout]);

  const imageOverlayNode =
    konvaImage && imageLayout ? (
      <Group clipFunc={imageClip}>
        <Image
          globalCompositeOperation={showWood && image.exportAs === 'engrave' ? 'multiply' : 'source-over'}
          height={imageLayout.height}
          image={konvaImage}
          opacity={showWood ? 0.89 : 1}
          width={imageLayout.width}
          x={imageLayout.x}
          y={imageLayout.y}
        />
      </Group>
    ) : undefined;

  // Scene renderer (design vs exploded)
  // Exploded view represents exported output — hide image when exportAs is 'none' (alignment-only)
  // Stroke width is scale-compensated so lines stay a constant pixel thickness on screen
  const renderScene = (mode: ViewMode, sceneColors: typeof colors, layout: typeof viewLayout) => {
    const showImage = mode === 'design' || state.image.exportAs !== 'none';
    const strokeWidth = STROKE_PX / layout.scale;

    return mode === 'design' ? (
      <DesignScene
        borderEnabled={state.border.enabled}
        clipFunc={boundaryClip}
        colors={sceneColors}
        geometry={geometry}
        imageOverlay={showImage ? imageOverlayNode : undefined}
        strokeWidth={strokeWidth}
        wood={showWood ? grain : undefined}
      />
    ) : (
      <ExplodedScene
        borderEnabled={state.border.enabled}
        clipFunc={boundaryClip}
        colors={sceneColors}
        geometry={geometry}
        guideLines={state.border.guideLines}
        imageOverlay={showImage ? imageOverlayNode : undefined}
        layout={layout}
        strokeWidth={strokeWidth}
      />
    );
  };

  // Legend (exploded mode only)
  const legendEntries = useMemo(() => {
    if (viewMode !== 'exploded') return [];

    return [
      state.border.enabled && { color: COLORS.exploded.raisedEdges, label: t.raised_edges },
      { color: COLORS.exploded.pieces, label: t.puzzle_pieces },
      state.border.enabled && { color: COLORS.exploded.boardBase, label: t.board_base },
      state.border.enabled && state.border.guideLines && { color: COLORS.exploded.guideLines, label: t.guide_lines },
    ].filter(Boolean) as Array<{ color: string; label: string }>;
  }, [viewMode, state.border.enabled, state.border.guideLines, t]);

  // Curved boundaries can remove or merge cells, so only an uncut grid has a known piece count.
  const parts = meta.fillsBoundingBox
    ? `${t.piece_count} · ${columns * rows}`
    : `${t.columns} ${columns} · ${t.rows} ${rows}`;
  const exploded = viewMode === 'exploded';
  const inset = border.enabled ? border.width * 2 : 0;
  const { totalHeight, totalWidth } = showWood
    ? { totalHeight: geometry.layout.height + inset, totalWidth: geometry.layout.width + inset }
    : computeExportLayout(geometry, exploded && border.enabled);
  const format = (mm: number) => (isInch ? (mm / MM_PER_INCH).toFixed(2) : Number(mm.toFixed(2)));

  const heading =
    !exploded && border.enabled
      ? `${parts} · ${t.layers.pieces} ${format(geometry.layout.width)} × ${format(geometry.layout.height)} ${isInch ? 'in' : 'mm'}`
      : parts;

  return (
    <div className={styles['preview-area']}>
      <PreviewHeading heading={heading}>
        {!exploded && border.enabled && `${t.board_base} `}
        {`${format(totalWidth)} × ${format(totalHeight)}\u00A0${isInch ? 'in' : 'mm'}`}
      </PreviewHeading>
      <div className={styles['preview-canvas']} ref={containerRef}>
        <Stage height={stageSize.height} width={stageSize.width}>
          <Layer
            scaleX={viewLayout.scale}
            scaleY={viewLayout.scale}
            x={stageSize.width / 2}
            y={stageSize.height / 2 + viewLayout.offsetY}
          >
            {renderScene(viewMode, colors, viewLayout)}
          </Layer>
        </Stage>
      </div>
      {legendEntries.length > 0 && (
        <div className={styles['color-legend']}>
          {legendEntries.map((entry) => (
            <div className={styles['legend-entry']} key={entry.color}>
              <span className={styles['legend-swatch']} style={{ backgroundColor: entry.color }} />
              <span>{entry.label}</span>
            </div>
          ))}
        </div>
      )}
      <DesignModes
        extra={{
          active: showWood,
          icon: <PictureOutlined />,
          label: recipe_generator.wood_preview,
          onClick: () => {
            setWood(true);
            onViewModeChange('design');
          },
        }}
        onChange={(mode) => {
          setWood(false);
          onViewModeChange(mode);
        }}
        value={viewMode}
      />
    </div>
  );
};

Preview.displayName = 'Preview';

export default Preview;
