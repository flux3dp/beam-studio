const mockChange = jest.fn();
const mockAdd = jest.fn();

jest.mock('@core/app/svgedit/history/history', () => ({
  BatchCommand: jest.fn(() => ({ addSubCommand: jest.fn() })),
  ChangeElementCommand: jest.fn((...args: unknown[]) => mockChange(...args)),
}));
jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: (...args: unknown[]) => mockAdd(...args),
}));
jest.mock('@core/app/svgedit/selection', () => ({ selectOnly: jest.fn() }));

import type { ICommand } from '@core/interfaces/IHistory';

import { handleChangePathDataCommand } from './handleChangePathDataCommand';

test('discards a temporary shape conversion on unchanged or fully undone edits', () => {
  const element = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  const d = 'M0 0H100V100H0Z';
  const doUnapply = jest.fn();

  element.setAttribute('d', 'M0,0 L100,0 L100,100 L0,100 Z');
  handleChangePathDataCommand({ d, element, originalD: d, subCommand: { doUnapply } as unknown as ICommand });
  expect(doUnapply).toHaveBeenCalledTimes(1);
  expect(mockChange).not.toHaveBeenCalled();
  expect(mockAdd).not.toHaveBeenCalled();
});

test('records the original path in undo history before normalizing the tabbed result', () => {
  const element = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  const original = 'M0 0H100V100H0Z';
  const d = 'M5 0H100V100H0V5';
  const prior = window.svgedit.utilities;

  window.svgedit.utilities = { ...prior, convertPath: () => d };
  try {
    element.setAttribute('d', original);
    handleChangePathDataCommand({ d, element });
    expect(element).toHaveAttribute('d', d);
    expect(mockChange).toHaveBeenCalledWith(element, { d: original });
    expect(mockAdd).toHaveBeenCalledTimes(1);
  } finally {
    window.svgedit.utilities = prior;
  }
});
