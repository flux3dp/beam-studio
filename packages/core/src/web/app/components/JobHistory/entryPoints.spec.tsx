import React from 'react';

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import * as sizing from '@core/app/components/monitor/observeSizes';
import { TabEvents } from '@core/app/constants/ipcEvents';
import { CanvasContext } from '@core/app/contexts/CanvasContext';
import { useScreenStore } from '@core/app/stores/screenStore';
import isWeb from '@core/helpers/is-web';
import communicator from '@core/implementations/communicator';

jest.mock('@core/helpers/is-web', () => jest.fn(() => false));

const mockUploadCanvases = jest.fn();

jest.mock('@core/app/actions/beambox/export/productionQueue/uploadCanvases', () => ({
  uploadCanvases: (...args: unknown[]) => mockUploadCanvases(...args),
}));

const mockOpenJobHistory = jest.fn();
const mockOpenResendLastJob = jest.fn();

jest.mock('./open', () => ({
  openJobHistory: (...args: unknown[]) => mockOpenJobHistory(...args),
  openResendLastJob: (...args: unknown[]) => mockOpenResendLastJob(...args),
}));

import DashboardJobActions from './DashboardJobActions';
import JobActionsButton from './JobActionsButton';

const benchB = { model: 'fbb2', name: 'Bench B', serial: 'FAKESERIAL01', uuid: 'fake-uuid-01' } as any;

describe('job history entry points', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useScreenStore.setState({ isMobile: false });
  });

  describe('Prepare Job File ▾', () => {
    const renderButton = (selectedDevice: any) =>
      render(
        <CanvasContext value={{ selectedDevice } as any}>
          <JobActionsButton />
        </CanvasContext>,
      );

    test.each([
      ['Upload canvases to queue…', 'all'],
      ['Upload current canvas to queue', 'current'],
    ])('routes %s without starting or resending a job', async (name, scope) => {
      renderButton(benchB);
      fireEvent.click(screen.getByRole('button', { name: 'Job actions' }));
      fireEvent.click(await screen.findByRole('menuitem', { name }));
      await waitFor(() => expect(mockUploadCanvases).toHaveBeenCalledWith(undefined, undefined, scope));
      expect(mockOpenResendLastJob).not.toHaveBeenCalled();
    });

    test('offers the last job of the selected machine and its history', async () => {
      renderButton(benchB);

      const trigger = screen.getByRole('button', { name: 'Job actions' });

      expect(trigger).toHaveAttribute('aria-haspopup', 'menu');
      expect(trigger).toHaveAttribute('aria-expanded', 'false');
      fireEvent.click(trigger);
      expect(trigger).toHaveAttribute('aria-expanded', 'true');
      fireEvent.click(await screen.findByText('Resend last job…'));
      expect(trigger).toHaveAttribute('aria-expanded', 'false');
      expect(mockOpenResendLastJob).toHaveBeenCalledWith(benchB);

      fireEvent.click(trigger);
      fireEvent.click(await screen.findByText('Job history'));
      expect(mockOpenJobHistory).toHaveBeenCalledWith({ machine: benchB });
    });

    test('closes when focus moves to something else, such as a dialog opened by a shortcut', async () => {
      renderButton(benchB);

      const trigger = screen.getByRole('button', { name: 'Job actions' });
      const elsewhere = document.createElement('input');

      document.body.appendChild(elsewhere);
      fireEvent.click(trigger);
      expect(trigger).toHaveAttribute('aria-expanded', 'true');

      // focus inside the menu keeps it open
      fireEvent.focusIn(await screen.findByText('Job history'));
      expect(trigger).toHaveAttribute('aria-expanded', 'true');

      fireEvent.focusIn(elsewhere);
      expect(trigger).toHaveAttribute('aria-expanded', 'false');
      elsewhere.remove();
    });

    test('a menu opened from the keyboard takes the focus, one opened with the pointer leaves it on the button', async () => {
      renderButton(benchB);

      const trigger = screen.getByRole('button', { name: 'Job actions' });

      trigger.focus();
      fireEvent.keyDown(trigger, { key: 'Enter' });
      fireEvent.click(trigger);

      const menu = await screen.findByRole('menu');

      await waitFor(() => expect(menu.contains(document.activeElement)).toBe(true));

      fireEvent.click(screen.getByText('Job history'));
      expect(trigger).toHaveAttribute('aria-expanded', 'false');

      trigger.focus();
      fireEvent.pointerDown(trigger);
      fireEvent.click(trigger);
      expect(trigger).toHaveAttribute('aria-expanded', 'true');
      await new Promise((resolve) => setTimeout(resolve, 100));
      expect(trigger).toHaveFocus();
    });

    test('without a selected machine, offers the list of all machines only', async () => {
      renderButton(null);
      fireEvent.click(screen.getByRole('button', { name: 'Job actions' }));

      expect(screen.queryByText('Resend last job…')).not.toBeInTheDocument();
      fireEvent.click(await screen.findByText('Job history'));
      expect(mockOpenJobHistory).toHaveBeenCalledWith({ machine: undefined });
    });

    test('returning from the phone layout keeps the work menu closed', async () => {
      renderButton(null);
      fireEvent.click(screen.getByRole('button', { name: 'Job actions' }));
      expect(await screen.findByRole('menu')).toBeInTheDocument();

      act(() => useScreenStore.setState({ isMobile: true }));
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
      act(() => useScreenStore.setState({ isMobile: false }));
      expect(screen.getByRole('button', { name: 'Job actions' })).toHaveAttribute('aria-expanded', 'false');
    });

    test('phones use File → Work Manager… and the Dashboard instead', () => {
      useScreenStore.setState({ isMobile: true });
      renderButton(benchB);

      expect(screen.queryByRole('button', { name: 'Job actions' })).not.toBeInTheDocument();
    });
  });

  test('Resend last job… folds to its icon below 120px of name space and keeps its focus', () => {
    let measure: () => void;
    const observer = jest.spyOn(sizing, 'default').mockImplementation((callback) => {
      measure = callback;

      return () => {};
    });

    try {
      const { container } = render(
        <div data-monitor-header style={{ paddingInlineEnd: 68, paddingInlineStart: 24 }}>
          <span data-monitor-status />
          <DashboardJobActions device={benchB} />
        </div>,
      );
      const header = container.querySelector<HTMLElement>('[data-monitor-header]')!;
      const probe = header.querySelector('.probe')!;
      const badge = header.querySelector('[data-monitor-status]')!;
      const resend = screen.getByRole('button', { name: 'Resend last job…' });
      const headerWidth = jest.spyOn(header, 'clientWidth', 'get').mockReturnValue(720);

      jest.spyOn(badge, 'getBoundingClientRect').mockReturnValue({ width: 80 } as DOMRect);
      jest.spyOn(probe, 'getBoundingClientRect').mockReturnValue({ width: 404 } as DOMRect);
      act(() => measure());
      expect(resend).toHaveTextContent('Resend last job…');

      resend.focus();
      headerWidth.mockReturnValue(719);
      act(() => measure());
      expect(resend).toHaveTextContent(/^$/);
      expect(screen.getByRole('button', { name: 'Resend last job…' })).toBe(resend);
      expect(resend).toHaveFocus();
    } finally {
      observer.mockRestore();
    }
  });

  test('the desktop Dashboard opens Machines independently of resend and history', () => {
    render(<DashboardJobActions device={benchB} />);

    fireEvent.click(screen.getByRole('button', { name: 'Machine list' }));
    expect(communicator.send).toHaveBeenCalledWith(TabEvents.OpenMachines);
    expect(mockOpenResendLastJob).not.toHaveBeenCalled();
    expect(mockOpenJobHistory).not.toHaveBeenCalled();
  });

  test('the web Dashboard still offers only resend in the header', () => {
    jest.mocked(isWeb).mockReturnValue(true);
    render(<DashboardJobActions device={benchB} />);

    expect(screen.getAllByRole('button')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: /Resend last job…/ }));
    expect(mockOpenResendLastJob).toHaveBeenCalledWith(benchB);
    expect(screen.queryByRole('button', { name: /Job history/ })).not.toBeInTheDocument();
    expect(mockOpenJobHistory).not.toHaveBeenCalled();
  });
});
