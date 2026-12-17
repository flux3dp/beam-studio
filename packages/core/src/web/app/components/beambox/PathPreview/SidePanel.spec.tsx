import React from 'react';

import { fireEvent, render, screen } from '@testing-library/react';

import i18n from '@core/helpers/i18n';
import shortcuts from '@core/helpers/shortcuts';
import { queryRequired } from '@mocks/queryRequired';

import SidePanel from './SidePanel';

let mockModel = 'fbb2';

const displayProps = {
  onToggleInvert: jest.fn(),
  onToggleTraversal: jest.fn(),
  showTraversal: true,
};

jest.mock('@core/app/svgedit/workarea', () => ({
  get model() {
    return mockModel;
  },
}));

const mockTogglePathPreview = jest.fn();

jest.mock('@core/app/stores/canvas/canvasStore', () => ({
  useCanvasStore: (selector: (state: any) => any) => {
    if (selector) return selector({ togglePathPreview: mockTogglePathPreview });

    return { togglePathPreview: mockTogglePathPreview };
  },
}));

describe('side panel test', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockModel = 'fbb2';
  });

  it('offers job preparation after discovery without enabling Send from local records', () => {
    const onPrepareTask = jest.fn();
    const handleStartHere = jest.fn();
    const props = {
      ...displayProps,
      currentPosition: '0, 0 mm',
      cutDist: '400 mm',
      estTime: '23 s',
      handleStartHere,
      lightTime: '20 s',
      localOnly: true,
      rapidDist: '345 mm',
      rapidTime: '3 s',
      sendElapsed: '0:00',
      sendState: 'whole' as const,
      size: '100.2 x 60.2 mm',
    };
    const { rerender } = render(<SidePanel {...props} />);

    expect(screen.getByText(/Connect a machine to prepare/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Prepare job file…' })).toBeNull();
    rerender(<SidePanel {...props} isLoaded={false} onPrepareTask={onPrepareTask} />);
    expect(screen.getByRole('button', { name: 'Prepare job file…' })).toBeDisabled();
    rerender(<SidePanel {...props} onPrepareTask={onPrepareTask} />);
    fireEvent.click(screen.getByRole('button', { name: 'Prepare job file…' }));
    expect(onPrepareTask).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'Start entire job' })).toBeNull();
    expect(handleStartHere).not.toHaveBeenCalled();
  });

  it('should render correctly when enabled', () => {
    const handleStartHere = jest.fn();
    const { container } = render(
      <SidePanel
        {...displayProps}
        currentPosition="50, 50 mm"
        cutDist="50 mm"
        estTime="60 s"
        handleStartHere={handleStartHere}
        lightTime="30 s"
        rapidDist="30 mm"
        rapidTime="10 s"
        sendElapsed="0:00"
        sendState="whole"
        size="100 x 100 mm"
      />,
    );

    expect(container).toMatchSnapshot();

    const buttons = container.querySelectorAll('button.ant-btn');

    fireEvent.click(buttons[0]);
    expect(handleStartHere).toHaveBeenCalledTimes(1);

    fireEvent.click(buttons[1]);
    expect(mockTogglePathPreview).toHaveBeenCalledTimes(1);
  });

  it('should render correctly when disabled', () => {
    const handleStartHere = jest.fn();
    const { container } = render(
      <SidePanel
        {...displayProps}
        currentPosition="50, 50 mm"
        cutDist="50 mm"
        estTime="60 s"
        handleStartHere={handleStartHere}
        lightTime="30 s"
        rapidDist="30 mm"
        rapidTime="10 s"
        sendElapsed="0:00"
        sendState="playing"
        size="100 x 100 mm"
      />,
    );

    expect(container).toMatchSnapshot();

    const buttons = container.querySelectorAll('button.ant-btn');

    fireEvent.click(buttons[0]);
    expect(handleStartHere).toHaveBeenCalledTimes(0);

    fireEvent.click(buttons[1]);
    expect(mockTogglePathPreview).toHaveBeenCalledTimes(1);
  });

  it('should show placeholders instead of NaN before the task is loaded', () => {
    const { container } = render(
      <SidePanel
        {...displayProps}
        currentPosition="0, 0 mm"
        cutDist="NaN mm"
        estTime="NaN s"
        handleStartHere={jest.fn()}
        isLoaded={false}
        lightTime="NaN s"
        rapidDist="NaN mm"
        rapidTime="NaN s"
        sendElapsed="0:00"
        sendState="whole"
        size="0 x 0 mm"
      />,
    );

    const values = Array.from(container.querySelectorAll('.value')).map((el) => el.textContent);

    expect(values).toEqual(['—', '—', '—', '—', '—', '—', '0, 0\u00A0mm']);
    expect(container.textContent).not.toContain('NaN');

    const placeholders = Array.from(container.querySelectorAll('.value.placeholder')).map((el) => el.textContent);

    expect(placeholders).toEqual(['—', '—', '—', '—', '—', '—']);
  });

  it('should keep each number together with its unit', () => {
    const { container } = render(
      <SidePanel
        {...displayProps}
        currentPosition="50, 50 mm"
        cutDist="50 mm"
        estTime="1 m 27 s"
        handleStartHere={jest.fn()}
        lightTime="54 s"
        rapidDist="30 mm"
        rapidTime="33 s"
        sendElapsed="0:00"
        sendState="whole"
        size="100 x 100 mm"
      />,
    );

    const values = Array.from(container.querySelectorAll('.value')).map((el) => el.textContent);

    expect(values).toEqual([
      '1\u00A0m 27\u00A0s',
      '54\u00A0s',
      '33\u00A0s',
      '50\u00A0mm',
      '30\u00A0mm',
      '100 x 100\u00A0mm',
      '50, 50\u00A0mm',
    ]);
    expect(container.querySelector('.value.placeholder')).toBeNull();
  });

  it('should hide start here for Promark', () => {
    mockModel = 'fpm1';

    const handleStartHere = jest.fn();
    const { container } = render(
      <SidePanel
        {...displayProps}
        currentPosition="50, 50 mm"
        cutDist="50 mm"
        estTime="60 s"
        handleStartHere={handleStartHere}
        lightTime="30 s"
        rapidDist="30 mm"
        rapidTime="10 s"
        sendElapsed="0:00"
        sendState="whole"
        size="100 x 100 mm"
      />,
    );

    expect(container).toMatchSnapshot();

    const button = queryRequired(container, '.ant-btn-default');

    fireEvent.click(button);
    expect(mockTogglePathPreview).toHaveBeenCalledTimes(1);
  });

  describe('path legend', () => {
    const renderPanel = (props: Partial<React.ComponentProps<typeof SidePanel>>) =>
      render(
        <SidePanel
          {...displayProps}
          currentPosition="50, 50 mm"
          cutDist="50 mm"
          estTime="60 s"
          handleStartHere={jest.fn()}
          lightTime="30 s"
          rapidDist="30 mm"
          rapidTime="10 s"
          sendElapsed="0:00"
          sendState="whole"
          size="100 x 100 mm"
          {...props}
        />,
      );
    const entries = (container: HTMLElement) =>
      Array.from(container.querySelectorAll('.legend-list li')).map((el) => el.textContent);

    it('separates cut and engraving distances and hides an absent cut', () => {
      const engraving = { cutMm: 1996.665, engravedMm: 3646.2 };
      const { unmount } = renderPanel({ legend: { engraving, hasLaser: true, hasPrint: false } });

      expect(screen.getByText('Laser On Time')).toBeVisible();
      expect(screen.getByText('Engrave Distance').nextElementSibling).toHaveTextContent('3646 mm');
      expect(screen.getByText('Cut Distance').nextElementSibling).toHaveTextContent('1997 mm');
      unmount();
      renderPanel({ legend: { engraving: { ...engraving, cutMm: 0 }, hasLaser: true, hasPrint: false } });
      expect(screen.getByText('Engrave Time')).toBeVisible();
      expect(screen.queryByText('Cut Distance')).toBeNull();
    });

    it('renders before the buttons once loaded, as a list named by its heading', () => {
      const { container } = renderPanel({ legend: { hasLaser: true, hasPrint: false } });
      const list = screen.getByRole('list', { name: 'Path legend' });

      expect(entries(container)).toEqual([
        'Laser on (cut or engrave)',
        'Travel (laser off)',
        'Head position in preview',
      ]);
      expect(queryRequired(container, '.buttons').previousElementSibling).toContainElement(list);
      container.querySelectorAll('.swatch').forEach((swatch) => expect(swatch).toHaveAttribute('aria-hidden', 'true'));
      expect(container.querySelector('.legend')).toMatchSnapshot();
    });

    it('is hidden until the task is loaded', () => {
      const { container } = renderPanel({ isLoaded: false, legend: { hasLaser: true, hasPrint: false } });

      expect(container.querySelector('.legend')).toBeNull();
    });

    it('shows printing only for print jobs and both for mixed jobs', () => {
      const { container, rerender } = renderPanel({ legend: { hasLaser: false, hasPrint: true } });

      expect(entries(container)).toEqual(['Printing', 'Travel (laser off)', 'Head position in preview']);
      expect(screen.queryByText('50 mm')).not.toBeInTheDocument();
      expect(screen.queryByText('30 s')).not.toBeInTheDocument();

      rerender(
        <SidePanel
          {...displayProps}
          currentPosition="50, 50 mm"
          cutDist="50 mm"
          estTime="60 s"
          handleStartHere={jest.fn()}
          legend={{ hasLaser: true, hasPrint: true }}
          lightTime="30 s"
          rapidDist="30 mm"
          rapidTime="10 s"
          sendElapsed="0:00"
          sendState="whole"
          size="100 x 100 mm"
        />,
      );
      expect(entries(container)).toEqual([
        'Laser on (cut or engrave)',
        'Printing',
        'Travel (laser off)',
        'Head position in preview',
      ]);
    });

    it('keeps the two display settings independent and accessible by label', () => {
      renderPanel({ isInverting: false, showTraversal: true });

      const travel = screen.getByRole('switch', { name: 'Travel Path' });
      const invert = screen.getByRole('switch', { name: 'Invert' });

      expect(travel).toBeChecked();
      expect(invert).not.toBeChecked();
      fireEvent.click(screen.getByText('Travel Path'));
      expect(displayProps.onToggleTraversal).toHaveBeenCalledTimes(1);
      expect(displayProps.onToggleInvert).not.toHaveBeenCalled();
      fireEvent.click(invert);
      expect(displayProps.onToggleInvert).toHaveBeenCalledTimes(1);
      expect(displayProps.onToggleTraversal).toHaveBeenCalledTimes(1);
    });

    it('inverts the laser swatch with Invert', () => {
      const { container } = renderPanel({ isInverting: true, legend: { hasLaser: true, hasPrint: false } });

      expect(container.querySelector('.swatch.laser')).toHaveClass('inverted');
    });
  });

  describe('send to machine', () => {
    const renderSend = (props: Partial<React.ComponentProps<typeof SidePanel>>) => {
      const handleStartHere = jest.fn();
      const panel = (overrides: Partial<React.ComponentProps<typeof SidePanel>> = {}) => (
        <SidePanel
          {...displayProps}
          currentPosition="50, 50 mm"
          cutDist="50 mm"
          estTime="60 s"
          handleStartHere={handleStartHere}
          lightTime="30 s"
          rapidDist="30 mm"
          rapidTime="10 s"
          sendElapsed="1:27"
          sendState="whole"
          size="100 x 100 mm"
          {...props}
          {...overrides}
        />
      );
      const utils = render(panel());
      const rerenderSend = (overrides: Partial<React.ComponentProps<typeof SidePanel>>) =>
        utils.rerender(panel(overrides));
      const button = screen.getByRole('button', { name: /Start (?:entire job|from)/ });

      return { ...utils, button, handleStartHere, rerenderSend };
    };

    it.each([
      ['whole', 'The whole job will open in the machine dashboard.', true],
      ['from', 'The dashboard will open the job from 1:27 onward.', true],
      ['loading', 'Preparing preview...', false],
      ['empty', 'No path to send.', false],
      ['playing', 'Pause to choose a start point.', false],
      ['end', 'Move the timeline to an earlier point to send a job.', false],
    ] as const)('%s: hint and enabled state', (sendState, hint, enabled) => {
      const { button, container, handleStartHere } = renderSend({ sendState });
      const hintElement = container.querySelector('#path-preview-send-hint');

      expect(hintElement).toHaveTextContent(hint);
      expect(button).toHaveAttribute('aria-describedby', 'path-preview-send-hint');
      expect(screen.getByRole('button', { description: hint })).toBe(button);

      if (enabled) expect(button).toBeEnabled();
      else expect(button).toBeDisabled();

      fireEvent.click(button);
      expect(handleStartHere).toHaveBeenCalledTimes(enabled ? 1 : 0);
    });

    it.each([
      [100, 'Start entire job'],
      [0, 'Start from 0%'],
    ] as const)('labels the endpoint at %i%%', (sendPercent, label) => {
      const { button } = renderSend({ sendPercent, sendState: 'whole' });

      expect(button).toHaveTextContent(label);
      expect(button).toBeEnabled();
    });

    it.each(['whole', 'from'] as const)(
      'offers all canvases from %s independently of the current slice',
      async (sendState) => {
        const onUploadCanvases = jest.fn();
        const onOutput = jest.fn();

        renderSend({ onOutput, onUploadCanvases, sendState });
        fireEvent.click(screen.getByRole('button', { name: /Upload to machine · / }));
        fireEvent.click(await screen.findByRole('menuitem', { name: 'Upload canvases to queue…' }));
        expect(onUploadCanvases).toHaveBeenCalledWith('all');
        fireEvent.click(screen.getByRole('button', { name: /Upload to machine · / }));
        fireEvent.click(await screen.findByRole('menuitem', { name: 'Upload current canvas to queue' }));
        expect(onUploadCanvases).toHaveBeenCalledWith('current');
        expect(onOutput).not.toHaveBeenCalled();
      },
    );

    it('keeps both main actions whole and offers the remaining interval only inside the timeline', async () => {
      const onOutput = jest.fn();
      const { button } = renderSend({ onOutput, sendPercent: 47, sendState: 'from' });

      expect(button).toHaveTextContent('Start from 47%');
      fireEvent.click(screen.getByRole('button', { name: 'Upload to machine' }));
      fireEvent.click(screen.getByRole('button', { name: 'Export FLUX task (.fc)' }));
      expect(onOutput.mock.calls).toEqual([
        ['upload', 'whole'],
        ['export', 'whole'],
      ]);
      fireEvent.click(screen.getByRole('button', { name: /Export FLUX task .*From 1:27/ }));
      fireEvent.click(await screen.findByRole('menuitem', { name: 'From 1:27' }));
      expect(onOutput).toHaveBeenLastCalledWith('export', 'from');
      expect(shortcuts.isInBaseScope()).toBe(true);
    });

    it.each(['sending', 'playing'] as const)('releases the output menu shortcuts when %s', async (sendState) => {
      const onOutput = jest.fn();
      const { rerenderSend } = renderSend({ onOutput, sendPercent: 47, sendState: 'from' });

      fireEvent.click(screen.getByRole('button', { name: /Upload to machine .*From 1:27/ }));
      expect(await screen.findByRole('menuitem')).toBeInTheDocument();
      expect(shortcuts.isInBaseScope()).toBe(false);
      rerenderSend({ sendState });
      expect(shortcuts.isInBaseScope()).toBe(true);
      expect(onOutput).not.toHaveBeenCalled();
    });

    it('uses Escape to dismiss the output menu before exiting Preview', async () => {
      const exit = jest.fn();
      const unsubscribe = shortcuts.on(['Escape'], exit);
      const onOutput = jest.fn();
      const escape = () => {
        fireEvent.keyDown(window, { key: 'Escape', keyCode: 27 });
        fireEvent.keyUp(window, { key: 'Escape', keyCode: 27 });
      };

      try {
        renderSend({ onOutput, sendPercent: 47, sendState: 'from' });
        fireEvent.click(screen.getByRole('button', { name: /Export FLUX task .*From 1:27/ }));
        expect(await screen.findByRole('menuitem')).toBeInTheDocument();
        escape();
        expect(exit).not.toHaveBeenCalled();
        expect(onOutput).not.toHaveBeenCalled();
        escape();
        expect(exit).toHaveBeenCalledTimes(1);
      } finally {
        unsubscribe();
      }
    });

    it('shows loading and keeps the text of what is being sent while sending', () => {
      const { button, container } = renderSend({ sendElapsed: '0:42', sendingAs: 'from', sendState: 'sending' });

      expect(button).toHaveClass('ant-btn-loading');
      expect(container.querySelector('#path-preview-send-hint')).toHaveTextContent(
        'The dashboard will open the job from 0:42 onward.',
      );
    });

    it('updates the available controls when a workarea change reuses the running panel', () => {
      const { button, rerender } = renderSend({});
      const panel = (
        <SidePanel
          {...displayProps}
          currentPosition="0, 0 mm"
          cutDist="50 mm"
          estTime="60 s"
          handleStartHere={jest.fn()}
          lightTime="30 s"
          rapidDist="30 mm"
          rapidTime="10 s"
          sendElapsed="0:00"
          sendState="whole"
          size="100 x 100 mm"
        />
      );

      expect(button).toBeVisible();
      mockModel = 'fpm1';
      rerender(panel);
      expect(button).not.toBeInTheDocument();
      mockModel = 'fbb2';
      rerender(React.cloneElement(panel));
      expect(screen.getByRole('button', { name: i18n.lang.beambox.path_preview.start_here })).toBeVisible();
    });

    it.each(['fpm1', 'fbg1'])('hides start, upload and export controls for %s', (model) => {
      mockModel = model;

      const { container } = render(
        <SidePanel
          {...displayProps}
          currentPosition="50, 50 mm"
          cutDist="50 mm"
          estTime="60 s"
          handleStartHere={jest.fn()}
          lightTime="30 s"
          onOutput={jest.fn()}
          onUploadCanvases={jest.fn()}
          rapidDist="30 mm"
          rapidTime="10 s"
          sendElapsed="0:00"
          sendState="whole"
          size="100 x 100 mm"
        />,
      );

      expect(screen.queryByRole('button', { name: 'Start entire job' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Upload to machine' })).toBeNull();
      expect(screen.queryByRole('button', { name: /Export FLUX task/ })).toBeNull();
      expect(container.querySelector('#path-preview-send-hint')).toBeNull();
    });
  });
});
