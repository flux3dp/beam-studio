import { addDialogComponent, isIdExist, popDialogById } from '@core/app/actions/dialog-controller';
import { captureBitmap } from '@core/helpers/swiftray-trace/bitmap';
import type { AlphaOutline } from '@core/helpers/swiftray-trace/oneClick';

import TracePreview from './TracePreview';

export const showTracePreview = (source: AlphaOutline | SVGElement) => {
  const id = 'trace-preview';

  if (isIdExist(id)) return;

  const props = 'canvas' in source ? { alpha: source, target: source.target } : { target: captureBitmap(source) };

  addDialogComponent(id, <TracePreview onClose={() => popDialogById(id)} {...props} />);
};
