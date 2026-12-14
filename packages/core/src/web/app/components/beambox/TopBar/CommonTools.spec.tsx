import * as React from 'react';

import { act, fireEvent, render } from '@testing-library/react';

import { menuItems } from '@core/app/constants/menuItems';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useScreenStore } from '@core/app/stores/screenStore';
import { useSelectedElementStore } from '@core/app/stores/selectedElementStore';
import { useHistoryStore } from '@core/app/svgedit/history/historyStore';
import { usePenHistory } from '@core/app/svgedit/path/penHistory';

const getSVGAsync = jest.fn();

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync,
}));

const deleteSelected = jest.fn();

getSVGAsync.mockImplementation((callback) => {
  callback({
    Editor: {
      deleteSelected,
    },
  });
});

const undo = jest.fn();
const redo = jest.fn();

jest.mock('@core/app/svgedit/history/utils', () => ({
  redo,
  undo,
}));

import CommonTools from './CommonTools';

describe('should render correctly', () => {
  test('hide', () => {
    const { container } = render(<CommonTools hide />);

    expect(container).toBeEmptyDOMElement();
  });

  test('is mobile: Undo and Redo live in the bottom tab bar instead', () => {
    useScreenStore.setState({ isMobile: true });

    const { container } = render(<CommonTools hide={false} />);

    expect(container).toBeEmptyDOMElement();
  });

  test('not hiding, not mobile and in web version', () => {
    useScreenStore.setState({ isMobile: false });
    useHistoryStore.setState({ canRedo: true, canUndo: true });
    useSelectedElementStore.setState({ selectedElement: document.createElement('div') });

    const { container } = render(<CommonTools hide={false} />);

    expect(container).toMatchSnapshot();

    const buttons = container.querySelectorAll('div.common-tools-container > button');

    fireEvent.click(buttons[0]);
    expect(undo).toHaveBeenCalledTimes(1);

    fireEvent.click(buttons[1]);
    expect(redo).toHaveBeenCalledTimes(1);

    fireEvent.click(buttons[2]);
    expect(deleteSelected).toHaveBeenCalledTimes(1);
  });

  describe('disabled states', () => {
    // the shortcut follows the platform, as in the menus
    const undoTitle = `Undo (${menuItems.undo!.representation})`;
    const redoTitle = `Redo (${menuItems.redo!.representation})`;

    beforeEach(() => {
      jest.clearAllMocks();
      useScreenStore.setState({ isMobile: false });
    });

    test('undo, redo and delete are disabled with nothing to undo, redo or delete', () => {
      const { getByTitle } = render(<CommonTools hide={false} />);

      [getByTitle(undoTitle), getByTitle(redoTitle), getByTitle('Delete')].forEach((button) => {
        expect(button).toBeDisabled();
        expect(button).toHaveClass('disabled');
        fireEvent.click(button);
      });
      expect(undo).not.toHaveBeenCalled();
      expect(redo).not.toHaveBeenCalled();
      expect(deleteSelected).not.toHaveBeenCalled();
    });

    test('uses draft availability until the Pen gesture ends', () => {
      useHistoryStore.setState({ canRedo: false, canUndo: true });

      const { getByTitle } = render(<CommonTools hide={false} />);

      act(() => usePenHistory.setState({ draft: { canRedo: true, canUndo: false, redo, undo } }));
      expect(getByTitle(undoTitle)).toBeDisabled();
      expect(getByTitle(redoTitle)).toBeEnabled();
      act(() => usePenHistory.setState({ draft: null }));
      expect(getByTitle(undoTitle)).toBeEnabled();
      expect(getByTitle(redoTitle)).toBeDisabled();
    });

    test('follow the history and selection stores', () => {
      const { getByTitle } = render(<CommonTools hide={false} />);

      act(() => useHistoryStore.setState({ canRedo: false, canUndo: true }));
      expect(getByTitle(undoTitle)).toBeEnabled();
      expect(getByTitle(redoTitle)).toBeDisabled();

      act(() => useHistoryStore.setState({ canRedo: true, canUndo: false }));
      expect(getByTitle(undoTitle)).toBeDisabled();
      expect(getByTitle(redoTitle)).toBeEnabled();

      act(() => useSelectedElementStore.setState({ selectedElement: document.createElement('div') }));
      expect(getByTitle('Delete')).toBeEnabled();
      fireEvent.click(getByTitle('Delete'));
      expect(deleteSelected).toHaveBeenCalledTimes(1);
    });

    test('delete stays enabled in path edit, where it removes the selected nodes', () => {
      const { getByTitle } = render(<CommonTools hide={false} />);

      expect(getByTitle('Delete')).toBeDisabled();
      act(() => useCanvasStore.setState({ mouseMode: 'pathedit' }));
      expect(getByTitle('Delete')).toBeEnabled();
    });
  });
});
