import { addDialogComponent, isIdExist, popDialogById } from '@core/app/actions/dialog-controller';
import { captureBitmap } from '@core/helpers/swiftray-trace/bitmap';
import type { AlphaOutline } from '@core/helpers/swiftray-trace/oneClick';

import TracePreview from './TracePreview';

export const showTracePreview = (source: AlphaOutline | SVGElement, mode?: 'centerline') => {
  const id = 'trace-preview';

  if (isIdExist(id)) return;

  const props =
    'canvas' in source
      ? { alpha: source, target: source.target }
      : { centerline: mode === 'centerline', target: captureBitmap(source) };

  addDialogComponent(id, <TracePreview onClose={() => popDialogById(id)} {...props} />);
};
