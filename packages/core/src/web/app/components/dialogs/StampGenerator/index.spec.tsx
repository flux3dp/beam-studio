const mockAddDialogComponent = jest.fn();

jest.mock('@core/app/actions/dialog-controller', () => ({
  addDialogComponent: (...args: unknown[]) => mockAddDialogComponent(...args),
  isIdExist: () => false,
  popDialogById: jest.fn(),
}));
jest.mock('./StampGenerator', () => () => null);
jest.mock('./templates', () => ({
  getVisibleTemplates: () => [
    { category: 'rect', id: 'rect-1' },
    { category: 'circle', id: 'circle-1' },
  ],
}));

const mockSelectTemplate = jest.fn();

jest.mock('./useStampStore', () => ({ getState: () => ({ reset: jest.fn(), selectTemplate: mockSelectTemplate }) }));

import { forgetAllSettings, rememberSettings } from '@core/app/components/Generators/rememberedSettings';

import { showStampGenerator } from './index';

describe('test showStampGenerator', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    forgetAllSettings();
  });

  it('opens on the first circle template when nothing was imported', () => {
    showStampGenerator();

    expect(mockSelectTemplate).toHaveBeenCalledWith('circle-1');
  });

  it('opens on the template and settings of the last import', () => {
    const remembered = { flipHorizontal: true, templateId: 'rect-1' };

    rememberSettings('stamp', remembered);
    showStampGenerator();

    expect(mockSelectTemplate).toHaveBeenCalledWith('rect-1', remembered);
  });

  it('falls back to the first circle template when the remembered one is not offered', () => {
    rememberSettings('stamp', { templateId: 'gone' });
    showStampGenerator();

    expect(mockSelectTemplate).toHaveBeenCalledWith('circle-1');
  });
});
