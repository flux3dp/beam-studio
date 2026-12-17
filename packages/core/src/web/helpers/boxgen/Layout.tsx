import React from 'react';

import Shape from '@doodle3d/clipper-js';

import type { Pose } from '@core/app/components/beambox/PathPreview/AssemblyLab/types';
import { getFrontBackShape, getLeftRightShape, getTopBottomShape } from '@core/app/components/boxgen/Shape';
import { DEFAULT_LABEL_COLOR, DEFAULT_STROKE_COLOR } from '@core/app/constants/boxgen-constants';
import type { IController, IExportOptions } from '@core/interfaces/IBoxgen';

import type { BoxRole } from './boxKitData';
import { prismPanels, prismWarning } from './prism';

interface ShapeDisplayObject {
  labelSize: number;
  shape: THREE.Shape;
  text: BoxRole;
  x: number;
  y: number;
}

interface ShapeRaw {
  height: number;
  pose?: Pose;
  shape: THREE.Shape;
  text: BoxRole;
  width: number;
}

// doodle3d clipper only works with intergers
const scale = 1000;

const shapeToPath = (shape: Shape, cx: number, cy: number): string =>
  `M${shape.paths[0].map((p) => `${p.X / scale + cx},${p.Y / scale + cy}`).join(' L')} Z`;

const getBlockDistance = (options: IExportOptions) => (options.joinOutput ? [0, 0] : [5, 5]);

export class OutputPage {
  options: IExportOptions;
  shapes: ShapeDisplayObject[] = [];
  nextX = 0;
  cursorX = 0;
  cursorY = 0;
  maxX = 0;
  maxY = 0;
  isEmpty = true;

  constructor(canvasWidth: number, canvasHeight: number, options: IExportOptions) {
    this.nextX = options.compRadius * 2;
    this.cursorX = options.compRadius * 2;
    this.cursorY = options.compRadius * 2;
    this.maxX = canvasWidth;
    this.maxY = canvasHeight;
    this.options = options;
  }

  addShape(shape: ShapeRaw): boolean {
    const { compRadius } = this.options;
    const inflation = compRadius * 2;
    const [dx, dy] = getBlockDistance(this.options);

    if (this.cursorY + shape.height + inflation > this.maxY && this.cursorX + shape.width + inflation <= this.maxX) {
      this.cursorX = this.nextX;
      this.cursorY = inflation;
    }

    if (!this.isEmpty && this.cursorX + shape.width + inflation > this.maxX) {
      return false;
    }

    this.shapes.push({
      // One SVG unit is 1 mm. Reserve space around each label, including on
      // narrow panels, and use the same size in the preview and exported SVG.
      labelSize: Math.min(14, (shape.width * 0.8) / shape.text.length, shape.height * 0.4),
      shape: shape.shape,
      text: shape.text,
      x: this.cursorX + shape.width / 2,
      y: this.cursorY + shape.height / 2,
    });
    this.isEmpty = false;
    this.cursorY += shape.height + dy + inflation;
    this.nextX = Math.max(this.nextX, this.cursorX + shape.width + dx + inflation);

    return true;
  }
}

export const getPanelShapes = (data: IController): ShapeRaw[] => {
  if (data.sides !== undefined) return prismPanels(data);

  const { depth, height, width } = data;

  const topBottomShape = getTopBottomShape({ ...data, height: depth, width });
  const frontBackShape = getFrontBackShape({ ...data, height, width: depth });
  const leftRightShape = getLeftRightShape({ ...data, height, width });

  const panels: ShapeRaw[] = [
    { ...topBottomShape, text: 'Bottom' },
    { ...frontBackShape, text: 'Front' },
    { ...frontBackShape, text: 'Back' },
    { ...leftRightShape, text: 'Left' },
    { ...leftRightShape, text: 'Right' },
  ];

  if (data.cover) panels.unshift({ ...topBottomShape, text: 'Top' });

  return panels;
};

export function panelPath(shape: THREE.Shape, radius: number, x = 0, y = 0): string {
  const path = [shape.getPoints().map((p) => ({ X: p.x * scale, Y: p.y * scale }))];
  const sh = new Shape(path, true, false).offset(radius * scale, {
    endType: 'etClosedPolygon',
    jointType: 'jtSquare',
    miterLimit: 2.0,
  });

  return shapeToPath(sh, x, y);
}

export const getLayouts = (
  canvasWidth: number,
  canvasHeight: number,
  data: IController,
  options: IExportOptions,
): { pages: Array<{ label: React.JSX.Element[]; roles: BoxRole[]; shape: React.JSX.Element[] }> } => {
  if (data.sides === undefined && prismWarning(data, { canvasHeight, canvasWidth })) return { pages: [] };

  const color = DEFAULT_STROKE_COLOR;
  const textColor = DEFAULT_LABEL_COLOR;
  const shapes = getPanelShapes(data);

  // Pagination can split a kit across sheets but cannot split an individual panel.
  const margin = options.compRadius * 4;

  if (
    !shapes.length ||
    shapes.some(({ height, width }) => width + margin > canvasWidth || height + margin > canvasHeight)
  ) {
    return { pages: [] };
  }

  const outputs: OutputPage[] = [new OutputPage(canvasWidth, canvasHeight, options)];

  shapes.forEach((shape) => {
    const success = outputs[outputs.length - 1].addShape(shape);

    if (!success) {
      outputs.push(new OutputPage(canvasWidth, canvasHeight, options));
      outputs[outputs.length - 1].addShape(shape);
    }
  });

  const pages = outputs.map((output) => ({
    label: options.textLabel
      ? output.shapes.map((obj: ShapeDisplayObject, index) => (
          <text
            dominantBaseline="middle"
            fontSize={obj.labelSize}
            key={index}
            style={{
              fill: `rgb(${textColor.r}, ${textColor.g}, ${textColor.b})`,
            }}
            textAnchor="middle"
            x={obj.x}
            y={obj.y}
          >
            {obj.text}
          </text>
        ))
      : [],
    roles: output.shapes.map((obj) => obj.text),
    shape: output.shapes.map((obj: ShapeDisplayObject, index) => (
      <path
        d={panelPath(obj.shape, options.compRadius, obj.x, obj.y)}
        fill="none"
        key={index}
        stroke={`rgb(${color.r}, ${color.g}, ${color.b})`}
      />
    )),
  }));

  return { pages };
};
