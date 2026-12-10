import React from 'react';

import { act, render } from '@testing-library/react';

const mockUseIsMobile = jest.fn();

jest.mock('@core/app/stores/screenStore', () => ({ useIsMobile: () => mockUseIsMobile() }));

import FileDropOverlay from './FileDropOverlay';
import { handleFileDragEnter, useFileDragStore } from './useFileDragStore';

const dragEvent = (itemCount: number) =>
  ({ dataTransfer: { items: { length: itemCount }, types: ['Files'] } }) as unknown as DragEvent;

describe('FileDropOverlay', () => {
  beforeEach(() => {
    mockUseIsMobile.mockReturnValue(false);
    useFileDragStore.setState({ state: 'none' });
  });

  it('shows the label matching the number of dragged files and clears on window blur', () => {
    const { getByRole } = render(<FileDropOverlay />);
    const status = getByRole('status');

    expect(status).toHaveTextContent('');
    expect(status).not.toHaveClass('active');

    act(() => handleFileDragEnter(dragEvent(1)));
    expect(status).toHaveTextContent('Drop one file here');
    expect(status).toHaveClass('active');

    act(() => useFileDragStore.setState({ state: 'many' }));
    expect(status).toHaveTextContent('Only the first file will be used');

    act(() => {
      window.dispatchEvent(new Event('blur'));
    });
    expect(useFileDragStore.getState().state).toBe('none');
    expect(status).toHaveTextContent('');
  });

  it('clears the drag state when the editor unmounts', () => {
    const { unmount } = render(<FileDropOverlay />);

    act(() => handleFileDragEnter(dragEvent(1)));
    unmount();
    expect(useFileDragStore.getState().state).toBe('none');
  });

  it('renders nothing on mobile', () => {
    mockUseIsMobile.mockReturnValue(true);

    const { container } = render(<FileDropOverlay />);

    expect(container).toBeEmptyDOMElement();
  });
});
