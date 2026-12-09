import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import { setStorage } from '@core/app/stores/storageStore';

const mockClearScene = jest.fn();
const mockImportImage = jest.fn();

jest.mock('@core/app/actions/beambox/svgeditor-function-wrapper', () => ({
  clearScene: (...args: any[]) => mockClearScene(...args),
  importImage: (...args: any[]) => mockImportImage(...args),
}));

import StartSection from './StartSection';

describe('test StartSection', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    window.location.hash = '';
    setStorage('selected-device', undefined);
  });

  test('should offer a new project, opening a file and connecting a machine', () => {
    const { container, getByText } = render(<StartSection />);

    expect(container).toMatchSnapshot();

    fireEvent.click(getByText('New Project'));
    expect(mockClearScene).toHaveBeenCalledTimes(1);

    fireEvent.click(getByText('Open'));
    expect(mockImportImage).toHaveBeenCalledTimes(1);

    fireEvent.click(getByText('Connect a Machine'));
    expect(window.location.hash).toBe('#/initialize/connect/select-machine-model');
  });

  test('should not ask to connect a machine once one is set up', () => {
    setStorage('selected-device', 'mock-uuid');

    const { queryByText } = render(<StartSection />);

    expect(queryByText('Connect a Machine')).not.toBeInTheDocument();
  });
});
