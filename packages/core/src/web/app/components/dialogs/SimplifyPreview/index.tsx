import { addDialogComponent, isIdExist, popDialogById } from '@core/app/actions/dialog-controller';

import { capturePath } from './session';
import SimplifyPreview from './SimplifyPreview';

export const showSimplifyPreview = (element: SVGPathElement) => {
  const id = 'simplify-preview-modal';

  if (isIdExist(id)) return;

  addDialogComponent(id, <SimplifyPreview onClose={() => popDialogById(id)} session={capturePath(element)} />);
};
