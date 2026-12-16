import { addDialogComponent, isIdExist, popDialogById } from '@core/app/actions/dialog-controller';

import { captureBitmap } from './bitmap';
import TracePreview from './TracePreview';

export const showTracePreview = (element: SVGElement) => {
  const id = 'trace-preview';

  if (isIdExist(id)) return;

  addDialogComponent(id, <TracePreview onClose={() => popDialogById(id)} target={captureBitmap(element)} />);
};
