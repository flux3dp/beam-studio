import type React from 'react';

const mockAddDialogComponent = jest.fn();
const mockIsIdExist = jest.fn(() => false);
const mockPopDialogById = jest.fn();

jest.mock('@core/app/actions/dialog-controller', () => ({
  addDialogComponent: (...args: unknown[]) => mockAddDialogComponent(...args),
  isIdExist: () => mockIsIdExist(),
  popDialogById: (...args: unknown[]) => mockPopDialogById(...args),
}));

const mockShowSettingsModal = jest.fn();

jest.mock('@core/app/components/settings/modal/SettingsModal', () => ({
  showSettingsModal: (...args: unknown[]) => mockShowSettingsModal(...args),
}));

const mockIsWeb = jest.fn(() => true);

jest.mock('@core/helpers/is-web', () => () => mockIsWeb());

const mockActivate = jest.fn();

jest.mock('./nativeMenu', () => ({ activateNativeMenuEntry: (...args: unknown[]) => mockActivate(...args) }));

const mockRunWeb = jest.fn();

jest.mock('./utils/dispatch', () => ({
  getCurrentWebEntries: () => [],
  runWebMenuCommand: (...args: unknown[]) => mockRunWeb(...args),
  validateNow: jest.fn(),
}));

jest.mock('./FindInBeamStudio', () => ({ __esModule: true, default: () => null, FIND_INPUT_ID: 'find-input' }));

import type { FindActions, FindInBeamStudioProps } from './FindInBeamStudio';
import type { FindResult } from './types';

import { showFindInBeamStudio } from '.';

const getProps = (): FindInBeamStudioProps => {
  const [[id, element]] = mockAddDialogComponent.mock.calls as [[string, React.ReactElement<FindInBeamStudioProps>]];

  expect(id).toBe('find-in-beam-studio');

  return element.props;
};

const machineInfo: FindResult = {
  activation: { device: { name: 'Studio', uuid: 'u1' }, id: 'MACHINE_INFO', token: '4.2', type: 'menu' },
  aliases: [],
  device: { name: 'Studio', uuid: 'u1' },
  disabled: false,
  id: 'command:MACHINE_INFO::u1',
  kind: 'command',
  label: 'Machine Info',
  order: 0,
  path: [],
};

describe('showFindInBeamStudio', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsIdExist.mockReturnValue(false);
    mockIsWeb.mockReturnValue(true);
  });

  test('one palette at a time: asked again, it brings the open one back to its field', () => {
    document.body.innerHTML = '<input id="find-input" />';
    mockIsIdExist.mockReturnValue(true);

    showFindInBeamStudio();

    expect(mockAddDialogComponent).not.toHaveBeenCalled();
    expect(document.activeElement?.id).toBe('find-input');
  });

  test('closing removes the dialog first, then runs what was chosen', () => {
    showFindInBeamStudio({ notice: 'gone', query: 'log' });

    const props = getProps();
    const afterClose = jest.fn(() => expect(mockPopDialogById).toHaveBeenCalledWith('find-in-beam-studio'));

    expect(props).toMatchObject({ initialNotice: 'gone', initialQuery: 'log' });

    props.onClosed(afterClose);
    expect(afterClose).toHaveBeenCalledTimes(1);
  });

  test('a setting opens Preferences at its row with the control focused', () => {
    showFindInBeamStudio();
    getProps().actions.openSetting({
      category: 'camera' as any,
      focusId: 'set-keep-preview-result',
      rowId: 'set-keep-preview-result-label',
    });

    expect(mockShowSettingsModal).toHaveBeenCalledWith('camera', 'set-keep-preview-result-label', undefined, {
      focusId: 'set-keep-preview-result',
    });
  });

  test('web: menu commands take the top bar route', () => {
    showFindInBeamStudio();
    getProps().actions.runMenuCommand(machineInfo);

    expect(mockRunWeb).toHaveBeenCalledWith(machineInfo);
    expect(mockActivate).not.toHaveBeenCalled();
  });

  test('desktop: the main process runs the entry by its token, a refusal is reported', async () => {
    mockIsWeb.mockReturnValue(false);
    showFindInBeamStudio();

    const { actions }: { actions: FindActions } = getProps();

    mockActivate.mockResolvedValueOnce(true);
    expect(await actions.runMenuCommand(machineInfo)).toBeUndefined();
    expect(mockActivate).toHaveBeenCalledWith('4.2');

    mockActivate.mockResolvedValueOnce(false);
    expect(await actions.runMenuCommand(machineInfo)).toBe('machine');
    expect(mockRunWeb).not.toHaveBeenCalled();
  });
});
