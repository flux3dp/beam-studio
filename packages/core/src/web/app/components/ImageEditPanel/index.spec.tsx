import React from 'react';

import { act, fireEvent, render } from '@testing-library/react';

const mockPopUp = jest.fn();
const mockOpenMessage = jest.fn();

jest.mock('@core/app/actions/message-caller', () => ({
  __esModule: true,
  default: { openMessage: (...args: unknown[]) => mockOpenMessage(...args) },
  MessageLevel: { WARNING: 'warning' },
}));

jest.mock('@core/app/actions/alert-caller', () => ({ popUp: (...args: unknown[]) => mockPopUp(...args) }));
jest.mock('@core/app/actions/progress-caller', () => ({ openNonstopProgress: jest.fn(), popById: jest.fn() }));

const mockShortcuts: Record<string, () => void> = {};

jest.mock('@core/helpers/shortcuts', () => ({
  on: (keys: string[], handler: () => void) => {
    keys.forEach((key) => (mockShortcuts[key] = handler));

    return () => {};
  },
}));
jest.mock('@core/helpers/hooks/useNewShortcutsScope', () => () => {});
jest.mock('@core/helpers/hooks/useKeyDown', () => ({ useKeyDown: () => {} }));
jest.mock('@core/helpers/hooks/useMouseDown', () => ({ useMouseDown: () => {} }));
jest.mock('@core/helpers/hooks/konva/useKonvaCanvas', () => () => ({
  handleWheel: jest.fn(),
  handleZoom: jest.fn(),
  handleZoomByScale: jest.fn(),
  isDragging: false,
}));
jest.mock('@core/helpers/image-edit-panel/calculate-base64', () => jest.fn());
jest.mock('@core/helpers/image-edit-panel/handle-finish', () => jest.fn());
jest.mock('@core/helpers/image-edit-panel/preprocess', () => ({ preprocessByUrl: jest.fn() }));
jest.mock('react-konva', () => ({
  Circle: () => null,
  Group: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Layer: ({ children }: any) => <div>{children}</div>,
  Line: () => null,
  Stage: ({ children }: any) => <div>{children}</div>,
}));
jest.mock('./components/KonvaImage', () => () => null);
jest.mock('./components/TopBar', () => () => null);
jest.mock(
  './components/Sider',
  () =>
    ({ handleComplete, onClose }: { handleComplete: () => void; onClose: () => void }) => (
      <>
        <button onClick={onClose}>back</button>
        <button onClick={handleComplete}>OK</button>
      </>
    ),
);
jest.mock('@core/app/widgets/FullWindowPanel/FullWindowPanel', () => ({ onClose, renderContents }: any) => (
  <div>
    <button onClick={onClose}>mobile-back</button>
    {renderContents()}
  </div>
));

import ImageEditPanel from './index';
import { useImageEditPanelStore } from './store';

describe('ImageEditPanel close guard', () => {
  const onClose = jest.fn();
  const image = document.createElementNS('http://www.w3.org/2000/svg', 'image');

  beforeAll(() => {
    global.ResizeObserver = class {
      disconnect() {}
      observe() {}
      unobserve() {}
    } as any;
  });

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('rejects a locked layer before trying to capture the view and keeps edits intact', () => {
    const layer = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    const target = document.createElementNS('http://www.w3.org/2000/svg', 'image');

    layer.append(target);
    layer.setAttribute('data-lock', 'true');

    const { getByText } = render(<ImageEditPanel image={target} onClose={onClose} src="blob:image" />);

    act(() => useImageEditPanelStore.getState().addLine({ points: [0, 0, 1, 1], strokeWidth: 1 }));
    fireEvent.click(getByText('OK'));
    expect(mockOpenMessage).toHaveBeenCalledWith({ content: 'Layer locked', level: 'warning' });
    expect(onClose).not.toHaveBeenCalled();
    expect(useImageEditPanelStore.getState().history.index).toBe(1);
  });

  it('closes right away when nothing was edited', () => {
    const { getByText } = render(<ImageEditPanel image={image} onClose={onClose} src="blob:image" />);

    act(() => mockShortcuts.Escape());
    fireEvent.click(getByText('back'));
    fireEvent.click(getByText('mobile-back'));

    expect(mockPopUp).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it('asks before discarding edits, and only Discard closes the panel', () => {
    const { getByText } = render(<ImageEditPanel image={image} onClose={onClose} src="blob:image" />);

    act(() => useImageEditPanelStore.getState().addLine({ points: [0, 0, 1, 1], strokeWidth: 1 }));

    for (const trigger of [() => mockShortcuts.Escape(), () => fireEvent.click(getByText('back'))]) {
      mockPopUp.mockClear();
      act(() => trigger());

      expect(onClose).not.toHaveBeenCalled();
      expect(mockPopUp).toHaveBeenCalledTimes(1);

      const { buttonLabels, callbacks, message } = mockPopUp.mock.calls[0][0];

      expect(message).toBe('Discard changes to this image?');
      expect(buttonLabels).toEqual(['Discard', 'Keep editing']);

      callbacks[1]();
      expect(onClose).not.toHaveBeenCalled();
    }

    mockPopUp.mock.calls[0][0].callbacks[0]();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('treats undoing every edit as no edits', () => {
    render(<ImageEditPanel image={image} onClose={onClose} src="blob:image" />);

    act(() => {
      useImageEditPanelStore.getState().addLine({ points: [0, 0, 1, 1], strokeWidth: 1 });
      useImageEditPanelStore.getState().undo();
    });
    act(() => mockShortcuts.Escape());

    expect(mockPopUp).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
