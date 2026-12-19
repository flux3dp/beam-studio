import React from 'react';

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import i18n from '@core/helpers/i18n';

import type { MenuEntry } from './types';

const mockOpen = jest.fn();

jest.mock('@core/implementations/browser', () => ({ open: (...args: unknown[]) => mockOpen(...args) }));

const mockExitScope = jest.fn();
const mockEnterScope = jest.fn(() => mockExitScope);

jest.mock('@core/helpers/shortcuts', () => ({ enterScope: () => mockEnterScope() }));

const mockIsWeb = jest.fn(() => true);

jest.mock('@core/helpers/is-web', () => () => mockIsWeb());

const mockIsMobile = jest.fn(() => false);

jest.mock('@core/app/stores/screenStore', () => ({ useIsMobile: () => mockIsMobile() }));

let mockEntries: MenuEntry[] = [];

jest.mock('./useMenuEntries', () => ({
  useMenuEntries: () => ({ entries: mockEntries, retry: jest.fn(), status: 'ready' }),
}));

import FindInBeamStudio from './FindInBeamStudio';
import { isFindInBeamStudioOpen } from './openState';

const lang = i18n.lang;
const t = lang.find_in_beam_studio;
const m = lang.topbar.menu;

const studioA = {
  ipaddr: '192.168.1.23',
  model: 'fbb2' as const,
  name: 'Studio',
  serial: 'FAKESERIAL1',
  source: 'lan',
  uuid: 'uuid-a',
};
const studioB = { ...studioA, ipaddr: '192.168.1.24', serial: 'FAKESERIAL2', uuid: 'uuid-b' };

const entry = (overrides: Partial<MenuEntry>): MenuEntry => ({
  disabled: false,
  id: 'X',
  label: 'X',
  order: 0,
  path: [],
  ...overrides,
});

const defaultEntries = (): MenuEntry[] => [
  entry({ id: 'PREFERENCE', label: m.preferences, order: 0, path: [m.file], shortcut: '⌘K' }),
  entry({ id: 'OFFSET', label: m.offset, order: 1, path: [m.edit, m.path] }),
  entry({
    device: studioA,
    id: 'CALIBRATE_BEAMBOX_CAMERA',
    label: m.calibrate_beambox_camera,
    order: 2,
    path: [m.machines, 'Studio', m.calibration],
  }),
  entry({
    device: studioB,
    id: 'CALIBRATE_BEAMBOX_CAMERA',
    label: m.calibrate_beambox_camera,
    order: 3,
    path: [m.machines, 'Studio', m.calibration],
    selected: true,
  }),
  entry({
    device: studioB,
    id: 'UPDATE_MAINBOARD',
    label: m.update_mainboard,
    order: 4,
    path: [m.machines, 'Studio', 'Advanced'],
  }),
  entry({ disabled: true, id: 'ROTARY_SETUP', label: m.rotary_setup, order: 5, path: [m.edit] }),
  entry({ id: 'KEYBOARD_SHORTCUTS', label: m.keyboard_shortcuts, order: 6, path: [m.help] }),
  entry({ id: 'HELP_CENTER', label: m.help_center, order: 7, path: [m.help], url: 'https://example.com/hc' }),
];

const mockOpenSetting = jest.fn();
const mockValidate = jest.fn();
const mockRun = jest.fn();
const mockOnClosed = jest.fn();
const mockReopen = jest.fn();

const renderPalette = (props: { initialNotice?: string; initialQuery?: string } = {}) =>
  render(
    <FindInBeamStudio
      actions={{ openSetting: mockOpenSetting, runMenuCommand: mockRun, validateMenuCommand: mockValidate }}
      onClosed={mockOnClosed}
      reopen={mockReopen}
      {...props}
    />,
  );

const getInput = () => screen.getByRole('combobox');
const getOptions = () => screen.queryAllByRole('option');
const type = (text: string) => fireEvent.change(getInput(), { target: { value: text } });
const press = (key: string, init: Record<string, unknown> = {}) => fireEvent.keyDown(getInput(), { key, ...init });

/** antd calls afterClose once the closing animation is over; the palette hands what to run next to onClosed */
const runAfterClose = async () => {
  await waitFor(() => expect(mockOnClosed).toHaveBeenCalledTimes(1));

  const [afterClose] = mockOnClosed.mock.calls[0];

  await act(async () => {
    await afterClose?.();
  });
};

describe('FindInBeamStudio', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockEntries = defaultEntries();
    mockIsMobile.mockReturnValue(false);
    mockIsWeb.mockReturnValue(true);
    mockValidate.mockReturnValue(undefined);
    mockRun.mockReturnValue(undefined);
  });

  test('opens with focus in an empty field and three starting points, none of them a machine command', async () => {
    renderPalette();

    await waitFor(() => expect(getInput()).toHaveFocus());
    expect(getInput()).toHaveValue('');
    expect(getOptions().map((option) => option.querySelector('.label')?.textContent)).toEqual([
      m.preferences,
      m.keyboard_shortcuts,
      m.help_center,
    ]);
    expect(isFindInBeamStudioOpen()).toBe(true);
    expect(mockEnterScope).toHaveBeenCalledTimes(1);
  });

  test('each row shows its name, kind, real path and shortcut', () => {
    renderPalette();
    type('preferences');

    const [option] = getOptions();

    expect(option).toHaveTextContent(m.preferences);
    expect(option).toHaveTextContent(t.kind_command);
    expect(option).toHaveTextContent(m.file);
    expect(option).toHaveTextContent('⌘K');
  });

  test('same-name machines: one row each with its identity, the selected one first and marked', () => {
    renderPalette();
    type('calibrate camera');

    const [first, second] = getOptions();

    expect(first).toHaveTextContent('Beambox II · 192.168.1.24');
    expect(first).toHaveTextContent(t.selected_machine);
    expect(first).toHaveTextContent(`${m.machines} › Studio › ${m.calibration}`);
    expect(second).toHaveTextContent('Beambox II · 192.168.1.23');
    expect(second).not.toHaveTextContent(t.selected_machine);
  });

  test('arrow keys move the active row, Enter runs exactly that row once, after the palette has closed', async () => {
    renderPalette();
    type('calibrate camera');
    press('ArrowDown');

    expect(getInput()).toHaveAttribute('aria-activedescendant', getOptions()[1].id);
    expect(getOptions()[1]).toHaveAttribute('aria-selected', 'true');

    // the palette hides at once, the field is still there for a second key press
    const input = getInput();

    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.keyDown(input, { key: 'Enter', repeat: true });

    expect(mockValidate).toHaveBeenCalledTimes(1);
    expect(mockValidate.mock.calls[0][0].device.uuid).toBe('uuid-a');
    // nothing runs while the palette is still there
    expect(mockRun).not.toHaveBeenCalled();

    await runAfterClose();

    expect(mockExitScope).toHaveBeenCalled();
    expect(isFindInBeamStudioOpen()).toBe(false);
    expect(mockRun).toHaveBeenCalledTimes(1);
    expect(mockRun.mock.calls[0][0].device.uuid).toBe('uuid-a');
  });

  test('a machine that is gone when chosen: nothing runs, the row stays disabled with the reason, the query is kept', () => {
    mockValidate.mockReturnValue('machine');
    renderPalette();
    type('calibrate camera');
    press('Enter');

    expect(mockRun).not.toHaveBeenCalled();
    expect(mockOnClosed).not.toHaveBeenCalled();
    expect(getInput()).toHaveValue('calibrate camera');
    expect(screen.getByRole('alert')).toHaveTextContent(t.machine_unavailable);
    expect(getOptions()[0]).toHaveAttribute('aria-disabled', 'true');
    expect(getOptions()[0]).toHaveTextContent(t.machine_unavailable);

    // the user moves on: the retained row goes
    type('calibrate camer');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(getOptions().every((option) => !option.hasAttribute('aria-disabled'))).toBe(true);
  });

  test('a command that became unavailable is shown once, disabled, not twice', () => {
    mockValidate.mockReturnValue('command');
    renderPalette();
    type('preferences');
    press('Enter');

    const rows = getOptions().filter((option) => option.querySelector('.label')?.textContent === m.preferences);

    expect(rows).toHaveLength(1);
    expect(rows[0]).toHaveAttribute('aria-disabled', 'true');
    expect(rows[0]).toHaveTextContent(t.command_unavailable);
  });

  test('a machine that leaves while the palette closes reopens it with the query and the reason', async () => {
    mockRun.mockReturnValue('machine');
    renderPalette();
    type('calibrate camera');
    press('Enter');
    await runAfterClose();

    expect(mockReopen).toHaveBeenCalledWith({ notice: t.machine_unavailable, query: 'calibrate camera' });
  });

  test('a command without direct execution shows its menu location; Back restores the query and row', async () => {
    renderPalette();
    type('韌體');

    expect(getOptions()[0]).toHaveTextContent(m.update_mainboard);
    expect(getOptions()[0]).toHaveTextContent(t.kind_location);

    press('Enter');

    expect(screen.getByText(`${m.machines} › Studio › Advanced › ${m.update_mainboard}`)).toBeInTheDocument();
    expect(screen.getByText(`Use the ${m.machines} menu to open this command.`)).toBeInTheDocument();
    expect(mockValidate).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByRole('button', { name: t.back })).toHaveFocus());

    const back = screen.getByRole('button', { name: t.back });

    expect(fireEvent.keyDown(back, { key: 'Enter', repeat: true })).toBe(false);
    expect(fireEvent.keyDown(back, { key: 'Enter' })).toBe(true);
    fireEvent.click(back);

    expect(getInput()).toHaveValue('韌體');
    expect(getInput()).toHaveAttribute('aria-activedescendant', getOptions()[0].id);
    expect(mockOnClosed).not.toHaveBeenCalled();
  });

  test('a disabled row can be read but never run', () => {
    renderPalette();
    type('rotary');
    press('Enter');

    expect(getOptions()[0]).toHaveTextContent(t.unavailable_in_view);
    expect(screen.getByRole('alert')).toHaveTextContent(t.unavailable_in_view);
    expect(mockValidate).not.toHaveBeenCalled();
    expect(mockOnClosed).not.toHaveBeenCalled();
  });

  test('an IME composition: its keys only complete the text', () => {
    renderPalette();
    type('校正');
    press('Enter', { isComposing: true });
    press('Enter', { keyCode: 229 });
    press('Escape', { isComposing: true });

    expect(mockValidate).not.toHaveBeenCalled();
    expect(mockOnClosed).not.toHaveBeenCalled();
    expect(getInput()).toBeInTheDocument();
  });

  test('Escape closes without running anything and starts clean next time', async () => {
    renderPalette();
    type('calibrate');
    fireEvent.keyDown(getInput(), { key: 'Escape', keyCode: 27 });

    await waitFor(() => expect(mockOnClosed).toHaveBeenCalledWith(undefined));
    expect(mockValidate).not.toHaveBeenCalled();
    expect(mockOpen).not.toHaveBeenCalled();
    expect(isFindInBeamStudioOpen()).toBe(false);
  });

  test('the Help Center opens within the key press, once', () => {
    renderPalette();
    press('ArrowDown');
    press('ArrowDown');

    expect(getOptions()[2]).toHaveTextContent(t.opens_externally);

    const helpCenter = getOptions()[2];

    press('Enter');
    fireEvent.click(helpCenter);

    expect(mockOpen).toHaveBeenCalledTimes(1);
    expect(mockOpen).toHaveBeenCalledWith('https://example.com/hc');
  });

  test('a click runs the clicked row, a double click only once', async () => {
    renderPalette();
    type('calibrate camera');

    const [option] = getOptions();

    fireEvent.click(option);
    fireEvent.click(option);
    await runAfterClose();

    expect(mockRun).toHaveBeenCalledTimes(1);
    expect(mockRun.mock.calls[0][0].device.uuid).toBe('uuid-b');
  });

  test('no match: says so and suggests what to try', () => {
    renderPalette();
    type('unfamiliar term');

    expect(screen.getByText('No results for “unfamiliar term”.')).toBeInTheDocument();
    expect(screen.getByText(t.no_results_hint)).toBeInTheDocument();
  });

  test('no machine: a machine query explains when machine commands appear', () => {
    mockEntries = defaultEntries().filter(({ device }) => !device);
    renderPalette();
    type('log');

    expect(screen.getByText(t.no_machine)).toBeInTheDocument();

    type('offset');
    expect(screen.queryByText(t.no_machine)).toBeNull();
    type('Layer Color Bar');
    expect(screen.queryByText(t.no_machine)).toBeNull();
    type('firmware');
    expect(screen.getByText(t.no_machine)).toBeInTheDocument();
  });

  test('shows twelve rows, then twelve more on request', () => {
    mockEntries = Array.from({ length: 30 }, (_, i) => entry({ id: `ITEM_${i}`, label: `Item ${i}`, order: i }));
    renderPalette();
    type('item');

    // the Help Center search always follows the local results
    const getLocal = () => getOptions().filter((option) => option.dataset.testid !== 'find-option-help-center-search');

    expect(getLocal()).toHaveLength(12);
    expect(getOptions()).toHaveLength(13);

    const help = getOptions()[12];

    fireEvent.mouseMove(help);
    expect(help).toHaveAttribute('aria-selected', 'true');

    fireEvent.click(screen.getByRole('button', { name: t.show_more }));
    expect(getLocal()).toHaveLength(24);
    expect(help).toHaveAttribute('aria-selected', 'true');

    fireEvent.click(screen.getByRole('button', { name: t.show_more }));
    expect(getLocal()).toHaveLength(30);
    expect(help).toHaveAttribute('aria-selected', 'true');
    expect(getInput()).toHaveAttribute('aria-activedescendant', help.id);
    expect(screen.queryByRole('button', { name: t.show_more })).toBeNull();
  });

  test('a new query returns the results viewport to the first active command', () => {
    renderPalette();
    type('a');
    press('ArrowDown');

    const list = screen.getByRole('listbox');

    list.scrollTop = 200;
    type('e');
    expect(list.scrollTop).toBe(0);
    expect(getOptions()[0]).toHaveAttribute('aria-selected', 'true');
  });

  test('announces the number of results once typing settles', async () => {
    jest.useFakeTimers();
    try {
      renderPalette();
      type('calibrate camera');

      expect(screen.getByRole('status')).toHaveTextContent('');

      act(() => jest.advanceTimersByTime(400));
      expect(screen.getByRole('status')).toHaveTextContent('2 results');
    } finally {
      jest.useRealTimers();
    }
  });

  test('Clear empties the field and keeps the keyboard there', () => {
    renderPalette({ initialQuery: 'offset' });

    fireEvent.click(screen.getByRole('button', { name: t.clear }));

    expect(getInput()).toHaveValue('');
    expect(getInput()).toHaveFocus();
  });

  test('opened again after a failure: the query and the reason are back', () => {
    renderPalette({ initialNotice: t.command_unavailable, initialQuery: 'offset' });

    expect(getInput()).toHaveValue('offset');
    expect(screen.getByRole('alert')).toHaveTextContent(t.command_unavailable);
  });

  describe('settings and help articles', () => {
    afterEach(() => {
      jest.restoreAllMocks();
    });

    test('a setting opens Preferences at its control, without changing it', async () => {
      renderPalette();
      type('preview speed');

      const [option] = getOptions();

      expect(option).toHaveTextContent(lang.settings.preview_movement_speed);
      expect(option).toHaveTextContent(t.kind_setting);
      expect(option).toHaveTextContent(`${m.preferences} › ${lang.settings.groups.camera}`);

      press('Enter');
      expect(mockOpenSetting).not.toHaveBeenCalled();

      await runAfterClose();
      expect(mockOpenSetting).toHaveBeenCalledTimes(1);
      expect(mockOpenSetting).toHaveBeenCalledWith({
        category: 'camera',
        focusId: 'set-camera-preview-speed-level',
        rowId: 'set-camera-preview-speed-level-label',
      });
    });

    test('Language is found in General', () => {
      renderPalette();
      type('language');

      expect(getOptions()[0]).toHaveTextContent(`${m.preferences} › ${lang.settings.groups.general}`);
    });

    test('Auto Save has no setting result on web, where its category does not exist', () => {
      renderPalette();
      type(lang.settings.autosave_enabled);

      expect(getOptions().some((option) => option.textContent?.includes(t.kind_setting))).toBe(false);
    });

    test('Auto Save opens its desktop category', () => {
      mockIsWeb.mockReturnValue(false);
      renderPalette();
      type(lang.settings.autosave_enabled);

      expect(getOptions()[0]).toHaveTextContent(`${m.preferences} › ${lang.settings.groups.autosave}`);
    });

    test('an article is labelled as one, says it opens externally, and opens the localized page once', () => {
      renderPalette();
      type('材料');

      const [article] = getOptions();

      expect(article).toHaveTextContent(lang.flux_101.lessons['1-3']);
      expect(article).toHaveTextContent(`${t.kind_article} · ${t.opens_externally}`);

      press('Enter');
      fireEvent.click(article);

      expect(mockOpen).toHaveBeenCalledTimes(1);
      expect(mockOpen).toHaveBeenCalledWith('https://support.flux3dp.com/hc/en-us/articles/4546842125455');
    });

    test('typing sends nothing; the Help Center search uses the exact query only when chosen', () => {
      renderPalette();
      type('fumes & smoke');

      expect(mockOpen).not.toHaveBeenCalled();

      const options = getOptions();
      const search = options[options.length - 1];

      expect(search).toHaveTextContent('Search Help Center for “fumes & smoke”');
      fireEvent.click(search);

      expect(mockOpen).toHaveBeenCalledWith('https://support.flux3dp.com/hc/en-us/search?query=fumes%20%26%20smoke');
    });

    test('offline: help articles explain why they cannot open, settings stay usable', () => {
      const online = jest.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false);

      renderPalette();
      type('materials');

      const [article] = getOptions();

      expect(article).toHaveAttribute('aria-disabled', 'true');
      expect(article).toHaveTextContent(t.needs_internet);

      fireEvent.click(article);
      expect(mockOpen).not.toHaveBeenCalled();
      expect(screen.getByRole('alert')).toHaveTextContent(t.needs_internet);
      online.mockReturnValue(true);
      fireEvent(window, new Event('online'));
      expect(article).not.toHaveAttribute('aria-disabled');
      expect(screen.queryByRole('alert')).toBeNull();
      online.mockReturnValue(false);
      fireEvent(window, new Event('offline'));

      type('keep preview');
      expect(getOptions()[0]).not.toHaveAttribute('aria-disabled');
    });
  });
});
