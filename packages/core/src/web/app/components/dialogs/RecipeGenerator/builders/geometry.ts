import paper from 'paper';

import { MIN_TEXT_HEIGHT_MM, SCENE_PER_MM } from '../constants';
import type { IssueMap } from '../types';

/** A box in scene units */
export interface Box {
  height: number;
  width: number;
  x: number;
  y: number;
}

let project: null | paper.Project = null;

/**
 * Runs a synchronous build with the recipes' own paper project active (paper needs one to create
 * items), then hands the previously active project back, so another generator's dialog is unaffected.
 * Items are created detached and only their path data leaves the build.
 */
export const withPaperProject = <T>(build: () => T): T => {
  const previous = paper.project;

  if (!project || !paper.projects.includes(project)) project = new paper.Project(document.createElement('canvas'));

  project.activate();

  try {
    return build();
  } finally {
    project.clear();
    previous?.activate();
  }
};

export const circle = (cx: number, cy: number, radius: number): paper.Path =>
  new paper.Path.Circle({ center: [cx, cy], insert: false, radius });

export const roundedRect = ({ height, width, x, y }: Box, radius: number): paper.Path =>
  new paper.Path.Rectangle({ insert: false, point: [x, y], radius, size: [width, height] });

export const compound = (pathData: string): paper.CompoundPath => new paper.CompoundPath({ insert: false, pathData });

/**
 * Scales `item` uniformly so its ink fits `box` and is at most `maxHeight` tall, then centres it in the
 * box. Returns false, leaving the item as it was, when it has no ink to fit.
 */
export const fitInto = (item: paper.PathItem, box: Box, maxHeight = box.height): boolean => {
  const { bounds } = item;

  if (!(bounds.width > 0 && bounds.height > 0)) return false;

  const scale = Math.min(box.width / bounds.width, Math.min(box.height, maxHeight) / bounds.height);

  item.scale(scale, bounds.center);
  item.position = new paper.Point(box.x + box.width / 2, box.y + box.height / 2);

  return true;
};

/**
 * Fits lettering into its box by uniform scaling, never by dropping or wrapping characters. Returns
 * the fitted path data, or null when the ink would end up too small to engrave.
 */
export const fitText = (pathData: string, box: Box, maxHeight: number): null | string => {
  const item = compound(pathData);
  const minHeight = MIN_TEXT_HEIGHT_MM * SCENE_PER_MM;

  if (!fitInto(item, box, maxHeight) || item.bounds.height < minHeight - 1e-6) return null;

  return item.pathData;
};

export const TEXT_TOO_SMALL: IssueMap = { text: { code: 'too_small' } };

const isFinitePathData = (pathData: string): boolean => pathData.length > 0 && !/NaN|Infinity/.test(pathData);

/**
 * The checks every path passes before anything reaches the document: finite coordinates, and cutting
 * contours that enclose an area. Returns false when the build must not be imported.
 */
export const isSoundGeometry = (cut: Array<paper.CompoundPath | paper.Path>, engrave: string[]): boolean =>
  cut.length > 0 &&
  cut.every((item) => isFinitePathData(item.pathData) && Math.abs(item.area) > 1e-6) &&
  engrave.every(isFinitePathData);
