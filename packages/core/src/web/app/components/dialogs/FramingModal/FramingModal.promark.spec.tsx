import React from 'react';

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

const mockStartFraming = jest.fn();
const mockStopFraming = jest.fn();
const mockSetLoop = jest.fn();
const mockDestroy = jest.fn();
const mockGetFramingOptions = jest.fn();
let emitStatus: (isFraming: boolean) => void = () => {};

jest.mock('@core/helpers/device/framing', () => {
  const FramingType = { Contour: 6, Framing: 2, Hull: 3, RotateAxis: 4, RotateFraming: 5 };

  return {
    __esModule: true,
    default: class {
      destroy = mockDestroy;
      on = (event: string, handler: (isFraming: boolean) => void) => {
        if (event === 'status-change') emitStatus = handler;
      };
      setLoop = mockSetLoop;
      startFraming = mockStartFraming;
      stopFraming = mockStopFraming;
    },
    framingOptions: {
      [FramingType.Contour]: { description: 'contour_desc', title: 'contour' },
      [FramingType.Framing]: { description: 'framing_desc', title: 'framing' },
      [FramingType.Hull]: { description: 'hull_desc', title: 'hull' },
      [FramingType.RotateAxis]: { description: 'rotateaxis_desc', title: 'rotate_axis' },
      [FramingType.RotateFraming]: { description: 'rotation_framing_desc', title: 'framing' },
    },
    FramingType,
    getFramingOptions: (...args: unknown[]) => mockGetFramingOptions(...args),
  };
});

const mockExport = jest.fn();
const mockHandleExportClick = jest.fn((..._args: unknown[]) => mockExport);

jest.mock('@core/app/actions/beambox/export/GoButton/handleExportClick', () => ({
  handleExportClick: (...args: unknown[]) => mockHandleExportClick(...args),
}));

jest.mock('@core/app/icons/framing/FramingIcons', () => ({
  renderFramingIcon: (type: number) => <span>{`icon-${type}`}</span>,
}));

jest.mock(
  '@core/app/widgets/DraggableModal',
  () =>
    ({ children, footer }: { children: React.ReactNode; footer: React.ReactNode }) => (
      <div>
        {children}
        <div>{footer}</div>
      </div>
    ),
);

jest.mock('@core/helpers/shortcuts', () => ({ on: jest.fn(() => jest.fn()) }));

import { FramingType } from '@core/helpers/device/framing';
import i18n from '@core/helpers/i18n';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import PromarkFramingModal from './FramingModal.promark';

const device = { model: 'fpm1', uuid: 'promark' } as IDeviceInfo;
const ROTARY_OPTIONS = [FramingType.RotateAxis, FramingType.RotateFraming];

const renderModal = (onClose = jest.fn()) => render(<PromarkFramingModal device={device} onClose={onClose} />);
const getRepeat = () => screen.getByRole('checkbox', { name: /Repeat/ });
const clickOption = async (title: string) => {
  await act(async () => {
    fireEvent.click(screen.getByText(title).closest('button')!);
  });
};

describe('PromarkFramingModal', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockStartFraming.mockResolvedValue(true);
    mockStopFraming.mockResolvedValue(undefined);
    mockGetFramingOptions.mockReturnValue(ROTARY_OPTIONS);
  });

  describe('the repeat checkbox', () => {
    test('is offered with the rotary frame, under its button, and starts unchecked', () => {
      renderModal();

      const repeat = getRepeat();

      expect(repeat).not.toBeChecked();
      // in the column of the frame button, not of the rotary axis one
      expect(repeat.closest('.option')).toContainElement(screen.getByText('Framing').closest('button'));
      expect(repeat.closest('.option')).not.toContainElement(screen.getByText('Rotate Axis').closest('button'));
    });

    test('is not offered without the rotary', () => {
      mockGetFramingOptions.mockReturnValue([FramingType.Framing, FramingType.Hull, FramingType.Contour]);
      renderModal();
      expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    });

    test('starts unchecked every time the dialog is opened', () => {
      const first = renderModal();

      fireEvent.click(getRepeat());
      expect(getRepeat()).toBeChecked();
      first.unmount();

      renderModal();
      expect(getRepeat()).not.toBeChecked();
    });

    test('checked first, the rotary frame is started repeating', async () => {
      renderModal();
      fireEvent.click(getRepeat());
      expect(mockSetLoop).toHaveBeenLastCalledWith(true);
      // the checkbox itself never starts a run
      expect(mockStartFraming).not.toHaveBeenCalled();

      await clickOption('Framing');
      expect(mockStartFraming).toHaveBeenCalledWith(FramingType.RotateFraming, { loop: true, lowPower: 0 });
    });

    test('left unchecked, the rotary frame is started for one round', async () => {
      renderModal();
      await clickOption('Framing');
      expect(mockStartFraming).toHaveBeenCalledWith(FramingType.RotateFraming, { loop: false, lowPower: 0 });
    });

    test('changed while the frame runs, it is passed on without stopping or restarting', async () => {
      renderModal();
      await clickOption('Framing');
      act(() => emitStatus(true));

      fireEvent.click(getRepeat());
      expect(mockSetLoop).toHaveBeenLastCalledWith(true);
      fireEvent.click(getRepeat());
      expect(mockSetLoop).toHaveBeenLastCalledWith(false);

      expect(mockStartFraming).toHaveBeenCalledTimes(1);
      expect(mockStopFraming).not.toHaveBeenCalled();
    });
  });

  describe('switching from one preview to another', () => {
    // the other preview is stopped first, and the new one starts a moment later
    const switchToFrame = async (during: () => void, before: () => void = () => {}) => {
      jest.useFakeTimers();

      try {
        renderModal();
        await clickOption('Rotate Axis');
        act(() => emitStatus(true));
        before();
        mockStartFraming.mockClear();

        await clickOption('Framing');
        expect(mockStopFraming).toHaveBeenCalledTimes(1);
        expect(mockStartFraming).not.toHaveBeenCalled();

        await act(async () => {
          await jest.advanceTimersByTimeAsync(200);
        });
        during();
        await act(async () => {
          await jest.advanceTimersByTimeAsync(300);
        });
      } finally {
        jest.useRealTimers();
      }
    };

    test('repeat unticked during the wait starts a single round', async () => {
      await switchToFrame(
        () => fireEvent.click(getRepeat()),
        () => fireEvent.click(getRepeat()),
      );
      expect(getRepeat()).not.toBeChecked();
      expect(mockStartFraming).toHaveBeenCalledTimes(1);
      expect(mockStartFraming).toHaveBeenCalledWith(FramingType.RotateFraming, { loop: false, lowPower: 0 });
    });

    test('repeat ticked during the wait starts repeating', async () => {
      await switchToFrame(() => fireEvent.click(getRepeat()));
      expect(getRepeat()).toBeChecked();
      expect(mockStartFraming).toHaveBeenCalledTimes(1);
      expect(mockStartFraming).toHaveBeenCalledWith(FramingType.RotateFraming, { loop: true, lowPower: 0 });
    });
  });

  test('BeamGo sends the selected power; Promark keeps zero', async () => {
    mockGetFramingOptions.mockReturnValue([FramingType.Framing]);

    const beamGo = render(<PromarkFramingModal device={{ model: 'fbg1' } as IDeviceInfo} onClose={jest.fn()} />);
    const input = screen.getByLabelText(i18n.lang.beamgo.framing_power);

    fireEvent.change(input, { target: { value: '5' } });
    fireEvent.blur(input);
    await clickOption('Framing');
    expect(mockStartFraming).toHaveBeenLastCalledWith(FramingType.Framing, { loop: false, lowPower: 5 });
    // no rotary, so nothing to repeat
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    beamGo.unmount();

    renderModal();
    expect(screen.queryByLabelText(i18n.lang.beamgo.framing_power)).toBeNull();
    await clickOption('Framing');
    expect(mockStartFraming).toHaveBeenLastCalledWith(FramingType.Framing, { loop: false, lowPower: 0 });
  });

  test('Start Task waits for the red light to stop before it sends the job', async () => {
    jest.useFakeTimers();

    try {
      const onClose = jest.fn();
      let finishStop: () => void = () => {};

      mockStopFraming.mockReturnValue(
        new Promise<void>((resolve) => {
          finishStop = resolve;
        }),
      );
      renderModal(onClose);
      fireEvent.click(screen.getByText('Start Task'));
      expect(mockStopFraming).toHaveBeenCalledTimes(1);

      // a rotary round that is left to finish keeps the stop pending
      await act(async () => {
        await jest.advanceTimersByTimeAsync(3000);
      });
      expect(mockExport).not.toHaveBeenCalled();
      expect(onClose).not.toHaveBeenCalled();

      await act(async () => {
        finishStop();
        await jest.advanceTimersByTimeAsync(500);
      });
      await waitFor(() => expect(mockExport).toHaveBeenCalledTimes(1));
      expect(onClose).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });
});
