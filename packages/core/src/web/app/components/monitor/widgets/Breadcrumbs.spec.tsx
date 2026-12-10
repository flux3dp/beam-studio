import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import { MonitorContext } from '@core/app/contexts/MonitorContext';

import Breadcrumbs from './Breadcrumbs';

jest.mock('@core/app/contexts/MonitorContext', () => ({
  MonitorContext: React.createContext(null),
}));

const mockOnSelectFolder = jest.fn();

describe('test Breadcrumbs', () => {
  it('should render correctly', () => {
    const { container } = render(
      <MonitorContext
        value={
          {
            currentPath: ['a', 'b', 'c'],
            onSelectFolder: mockOnSelectFolder,
          } as any
        }
      >
        <Breadcrumbs />
      </MonitorContext>,
    );

    expect(container).toMatchSnapshot();
  });

  test('ancestors are buttons and the current folder is plain text', () => {
    mockOnSelectFolder.mockClear();

    const { getByRole, getByText } = render(
      <MonitorContext
        value={
          {
            currentPath: ['a', 'b', 'c'],
            onSelectFolder: mockOnSelectFolder,
          } as any
        }
      >
        <Breadcrumbs />
      </MonitorContext>,
    );

    expect(mockOnSelectFolder).not.toHaveBeenCalled();
    fireEvent.click(getByRole('button', { name: 'Machine storage' }));
    expect(mockOnSelectFolder).toHaveBeenLastCalledWith('', true);

    fireEvent.click(getByRole('button', { name: 'a' }));
    expect(mockOnSelectFolder).toHaveBeenLastCalledWith('a', true);
    fireEvent.click(getByRole('button', { name: 'b' }));
    expect(mockOnSelectFolder).toHaveBeenLastCalledWith('a/b', true);

    expect(getByText('c')).toHaveAttribute('aria-current', 'page');
    expect(getByText('c').closest('button')).toBeNull();
  });

  test('the root is the current page at the top level', () => {
    const { getByText, queryByRole } = render(
      <MonitorContext value={{ currentPath: [], onSelectFolder: mockOnSelectFolder } as any}>
        <Breadcrumbs />
      </MonitorContext>,
    );

    expect(queryByRole('button')).toBeNull();
    expect(getByText('Machine storage').closest('[aria-current="page"]')).not.toBeNull();
  });
});
