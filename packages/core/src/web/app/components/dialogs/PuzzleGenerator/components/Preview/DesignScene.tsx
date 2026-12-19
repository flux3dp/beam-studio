import React, { memo } from 'react';

import type Konva from 'konva';
import { Group, Path } from 'react-konva';

import type { ColorSet } from '../../constants';
import type { PuzzleGeometry } from '../../types';

import PuzzleStack from './PuzzleStack';

export interface SceneProps {
  borderEnabled: boolean;
  clipFunc?: (ctx: Konva.Context) => void;
  colors: ColorSet;
  geometry: PuzzleGeometry;
  imageOverlay?: React.ReactNode;
  strokeWidth: number;
  wood?: HTMLImageElement;
}

const DesignScene = memo(
  ({ borderEnabled, clipFunc, colors, geometry, imageOverlay, strokeWidth, wood }: SceneProps) => (
    <Group>
      {wood && (
        <Group listening={false}>
          <Path
            data={geometry.boardBasePath ?? geometry.boundaryPath}
            fill="#784622"
            shadowBlur={10 * strokeWidth}
            shadowColor="#512f14"
            shadowOffsetY={4 * strokeWidth}
            shadowOpacity={0.23}
            y={strokeWidth * 3}
          />
          <Path data={geometry.boardBasePath ?? geometry.boundaryPath} fill="#edbe81" />
          <Path
            data={geometry.boardBasePath ?? geometry.boundaryPath}
            fillPatternImage={wood}
            fillPatternOffsetX={wood.naturalWidth / 2}
            fillPatternOffsetY={wood.naturalHeight / 2}
            fillPatternScaleX={geometry.frameWidth / wood.naturalWidth}
            fillPatternScaleY={geometry.frameHeight / wood.naturalHeight}
            opacity={0.52}
          />
          <Path
            data={geometry.boardBasePath ?? geometry.boundaryPath}
            fillLinearGradientColorStops={[0, 'rgba(255,242,208,.44)', 1, 'rgba(193,117,35,.18)']}
            fillLinearGradientEndPoint={{ x: 0, y: geometry.frameHeight / 2 }}
            fillLinearGradientStartPoint={{ x: 0, y: -geometry.frameHeight / 2 }}
          />
        </Group>
      )}
      {geometry.boardBasePath && (
        <Path data={geometry.boardBasePath} fill={colors.fill} stroke={colors.boardBase} strokeWidth={strokeWidth} />
      )}
      {wood && borderEnabled && (
        <Group listening={false}>
          <Path
            data={geometry.boundaryPath}
            fill="rgba(255,247,203,.17)"
            stroke="rgba(79,42,15,.23)"
            strokeWidth={strokeWidth * 4}
          />
          <Path data={geometry.boundaryPath} stroke="rgba(73,36,11,.28)" strokeWidth={strokeWidth * 2} />
        </Group>
      )}
      <PuzzleStack
        borderEnabled={borderEnabled}
        boundaryPath={geometry.boundaryPath}
        clipFunc={clipFunc}
        colors={colors}
        edges={geometry.edges}
        imageOverlay={
          wood && imageOverlay ? (
            <>
              {imageOverlay}
              <Group clipFunc={clipFunc} listening={false} x={strokeWidth * 0.6} y={strokeWidth * 0.6}>
                <Path
                  data={geometry.edges.horizontalEdges}
                  stroke="rgba(255,235,192,.54)"
                  strokeWidth={strokeWidth * 1.25}
                />
                <Path
                  data={geometry.edges.verticalEdges}
                  stroke="rgba(255,235,192,.54)"
                  strokeWidth={strokeWidth * 1.25}
                />
              </Group>
            </>
          ) : (
            imageOverlay
          )
        }
        strokeWidth={strokeWidth}
      />
    </Group>
  ),
);

DesignScene.displayName = 'DesignScene';

export default DesignScene;
