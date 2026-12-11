import React, { act } from 'react';

import { fireEvent, render, screen, within } from '@testing-library/react';

import en from '@core/app/lang/en';
import { useFreshDocumentStore } from '@core/app/svgedit/freshDocumentStore';
import {
  isFirstLinkPending,
  markFirstLinkPending,
  reloadMachineProgress,
} from '@core/helpers/machineChecklist/progress';
import storage from '@core/implementations/storage';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

const mockDevices = jest.fn<IDeviceInfo[], []>(() => []);

jest.mock('@core/helpers/hooks/useDeviceList', () => ({ useDeviceList: () => mockDevices() }));

const mockShowMachineChecklistForDevice = jest.fn();

jest.mock('@core/app/components/dialogs/MachineChecklist/showMachineChecklist', () => ({
  showMachineChecklistForDevice: (...args: unknown[]) => mockShowMachineChecklistForDevice(...args),
}));

import { CanvasContext } from '@core/app/contexts/CanvasContext';

import { useStartupNoticeStore } from './useStartupNoticeStore';

import StartupNotices from './index';

const t = en.machine_checklist;
const labA = { model: 'fbm1', name: 'Lab A', serial: 'FAKESN0001', uuid: 'fake-uuid-a' } as IDeviceInfo;

const renderNotices = (selectedDevice: IDeviceInfo | null) =>
  render(
    <CanvasContext value={{ selectedDevice } as never}>
      <StartupNotices />
    </CanvasContext>,
  );

describe('StartupNotices', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    storage.clearAll();
    reloadMachineProgress();
    useFreshDocumentStore.setState({ isFresh: true });
    mockDevices.mockReturnValue([labA]);
  });

  describe('first editor link (AC1)', () => {
    test('names the connected machine once, opens its checklist, and is used up on display', () => {
      markFirstLinkPending();
      renderNotices(labA);

      expect(screen.getByTestId('first-editor-link')).toHaveTextContent(
        `${t.getting_started.replace('%(machine)s', 'Lab A')}`,
      );
      expect(isFirstLinkPending()).toBe(false);
      // it takes no focus
      expect(document.activeElement).toBe(document.body);

      fireEvent.click(screen.getByText(t.title));
      expect(mockShowMachineChecklistForDevice).toHaveBeenCalledWith(labA);

      fireEvent.click(screen.getByText(t.dismiss));
      expect(screen.queryByTestId('first-editor-link')).toBeNull();
    });

    test('reads from the left edge: Machine checklist first, then the machine, Dismiss last', () => {
      markFirstLinkPending();
      renderNotices(labA);

      const region = screen.getByRole('region', { name: t.title });
      const buttons = within(region).getAllByRole('button');

      // DOM order is reading and Tab order
      expect(buttons.map((button) => button.textContent)).toEqual([t.title, t.dismiss]);
      expect(region.textContent).toBe(`${t.title}${t.getting_started.replace('%(machine)s', 'Lab A')}${t.dismiss}`);
      // the glyph is decoration
      expect(buttons[0].querySelector('[aria-hidden]')).toBeInTheDocument();
    });

    test('waits for a connected machine and stays put when discovery drops it', () => {
      markFirstLinkPending();
      mockDevices.mockReturnValue([]);

      const { rerender } = renderNotices(labA);

      expect(screen.queryByTestId('first-editor-link')).toBeNull();
      expect(isFirstLinkPending()).toBe(true);

      mockDevices.mockReturnValue([labA]);
      rerender(
        <CanvasContext value={{ selectedDevice: labA } as never}>
          <StartupNotices />
        </CanvasContext>,
      );
      expect(screen.getByTestId('first-editor-link')).toBeInTheDocument();

      mockDevices.mockReturnValue([]);
      rerender(
        <CanvasContext value={{ selectedDevice: labA } as never}>
          <StartupNotices />
        </CanvasContext>,
      );
      expect(screen.getByTestId('first-editor-link')).toBeInTheDocument();
    });

    test('an editor that opened a file, or no pending introduction, shows nothing', () => {
      markFirstLinkPending();
      useFreshDocumentStore.setState({ isFresh: false });
      renderNotices(labA);

      expect(screen.queryByTestId('first-editor-link')).toBeNull();
      // left for a later untouched editor
      expect(isFirstLinkPending()).toBe(true);
    });

    test('upgrades and later visits never see it', () => {
      renderNotices(labA);

      expect(screen.queryByTestId('first-editor-link')).toBeNull();
    });
  });

  test('a system notice and the invitation are dismissed independently', () => {
    const showBoth = () => {
      // a fresh profile each time: the invitation is used up once shown
      storage.clearAll();
      reloadMachineProgress();
      markFirstLinkPending();

      const view = renderNotices(labA);

      act(() => useStartupNoticeStore.getState().add({ id: 'os-version', message: 'Old OS' }));

      return view;
    };
    const invitation = () => screen.queryByTestId('first-editor-link');
    const systemNotice = () => screen.queryByTestId('startup-notice-os-version');

    const { unmount } = showBoth();

    fireEvent.click(within(invitation()!).getByText(t.dismiss));
    expect(invitation()).toBeNull();
    expect(systemNotice()).toBeInTheDocument();
    unmount();

    showBoth();
    fireEvent.click(within(systemNotice()!).getByText(en.alert.close));
    expect(systemNotice()).toBeNull();
    expect(invitation()).toBeInTheDocument();
    act(() => useStartupNoticeStore.setState({ notices: [] }));
  });

  test('a first-visit notice stays in the page with its own dismissal', () => {
    const dontShowAgain = jest.fn();

    renderNotices(null);
    act(() =>
      useStartupNoticeStore.getState().add({ id: 'os-version', message: 'Old OS', onDontShowAgain: dontShowAgain }),
    );

    expect(screen.getByTestId('startup-notice-os-version')).toHaveTextContent('Old OS');

    fireEvent.click(screen.getByText(en.alert.dont_show_again));
    expect(dontShowAgain).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('startup-notice-os-version')).toBeNull();
  });
});
