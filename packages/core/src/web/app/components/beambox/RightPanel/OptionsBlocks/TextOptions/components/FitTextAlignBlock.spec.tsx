import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import lang from '@core/app/lang/en';

const mockSetFitTextAlign = jest.fn();

jest.mock('@core/app/svgedit/text/textedit', () => ({
  getFitTextAlign: () => 'middle',
  setFitTextAlign: (...args: unknown[]) => mockSetFitTextAlign(...args),
}));
jest.mock('../../../ObjectPanelItem', () => ({}));

import FitTextAlignBlock from './FitTextAlignBlock';

beforeEach(() => jest.clearAllMocks());

test('uses the vertical axis for start and end and restores the horizontal labels on toggle', () => {
  const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
  const textElements = [text];
  const horizontal = lang.beambox.right_panel.object_panel.option_panel;
  const { getByTitle, queryByTitle, rerender } = render(<FitTextAlignBlock textElements={textElements} vertical />);

  fireEvent.click(getByTitle(lang.manual_config.region.top));
  expect(mockSetFitTextAlign).toHaveBeenLastCalledWith(textElements, 'start');
  fireEvent.click(getByTitle(lang.manual_config.region.bottom));
  expect(mockSetFitTextAlign).toHaveBeenLastCalledWith(textElements, 'end');
  expect(queryByTitle(horizontal.text_align_left)).toBeNull();
  rerender(<FitTextAlignBlock textElements={textElements} vertical={false} />);
  expect(getByTitle(horizontal.text_align_left)).toBeVisible();
  expect(getByTitle(horizontal.text_align_right)).toBeVisible();
});
