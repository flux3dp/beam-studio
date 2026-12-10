import React from 'react';

import { act, fireEvent, render } from '@testing-library/react';

const mockAddFloatingGroup = jest.fn();
const mockSetMovedPanel = jest.fn();

jest.mock('./utils', () => ({
  addFloatingGroup: (...args: any[]) => mockAddFloatingGroup(...args),
  setMovedPanel: (...args: any[]) => mockSetMovedPanel(...args),
}));

import RightComponent from './RightComponent';

describe('test RightComponent', () => {
  let locationListener: (e: { location: { type: string } }) => void;
  const mockMoveTo = jest.fn();
  const mockApi: any = {
    id: 'group-id',
    location: { type: 'grid' },
    moveTo: (...args: any[]) => mockMoveTo(...args),
    onDidLocationChange: (cb: typeof locationListener) => {
      locationListener = cb;

      return { dispose: jest.fn() };
    },
  };
  const mockPanels: any = [{ api: 'panel-api' }];

  beforeEach(() => {
    jest.clearAllMocks();
    mockApi.location = { type: 'grid' };
  });

  test('docked panel shows a float button', () => {
    const { getByRole } = render(<RightComponent api={mockApi} panels={mockPanels} {...({} as any)} />);

    fireEvent.click(getByRole('button', { name: 'Float panel' }), { clientX: 1400, clientY: 60 });
    expect(mockSetMovedPanel).toHaveBeenCalledWith('panel-api');
    expect(mockAddFloatingGroup).toHaveBeenCalledTimes(1);
    // 300 wide, its top right corner at the pointer; no height, so addFloatingGroup keeps the docked one
    expect(mockAddFloatingGroup).toHaveBeenCalledWith('group-id', { width: 300, x: 1100, y: 60 });
    expect(mockMoveTo).not.toHaveBeenCalled();
  });

  test('floating panel shows a dock button', () => {
    mockApi.location = { type: 'floating' };

    const { getByRole, queryByRole } = render(<RightComponent api={mockApi} panels={mockPanels} {...({} as any)} />);

    fireEvent.click(getByRole('button', { name: 'Dock panel' }));
    expect(mockSetMovedPanel).toHaveBeenCalledWith('panel-api');
    expect(mockMoveTo).toHaveBeenCalledWith({ position: 'right' });
    expect(mockAddFloatingGroup).not.toHaveBeenCalled();

    act(() => locationListener({ location: { type: 'grid' } }));
    expect(queryByRole('button', { name: 'Float panel' })).toBeInTheDocument();
  });
});
