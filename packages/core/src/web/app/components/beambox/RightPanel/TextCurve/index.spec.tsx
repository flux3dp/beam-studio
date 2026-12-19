import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';

import TextCurve from './index';

jest.mock('@core/app/components/beambox/ObjectThumbnail', () => () => null);
jest.mock('@core/app/components/ObjectList/projection', () => ({}));
jest.mock('@core/app/components/ObjectList/scope', () => ({}));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({}));
jest.mock('@core/app/svgedit/text/curve/commands', () => ({}));
jest.mock('@core/helpers/svg-editor-helper', () => ({ getSVGAsync: jest.fn() }));
jest.mock('./preview', () => ({ previewCurve: jest.fn() }));

it('extends the diameter slider to the typed size and steps down without remeasuring the text', () => {
  const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');

  text.getComputedTextLength = jest.fn(() => 480);
  text.getStartPositionOfChar = jest.fn(() => ({ x: 0, y: 0 }) as DOMPoint);
  render(<TextCurve mobile={false} onClose={jest.fn()} text={text} />);

  const diameter = screen.getByRole('spinbutton');

  fireEvent.change(diameter, { target: { value: '400' } });
  fireEvent.blur(diameter);

  const slider = screen.getByRole('slider');

  expect(slider).toHaveAttribute('aria-valuenow', '400');
  fireEvent.keyDown(slider, { key: 'ArrowLeft', keyCode: 37 });
  expect(slider).toHaveAttribute('aria-valuenow', '399.9');
  expect(text.getComputedTextLength).toHaveBeenCalledTimes(1);
});
