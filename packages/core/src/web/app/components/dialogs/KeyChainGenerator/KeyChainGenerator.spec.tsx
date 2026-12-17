import React from 'react';

import { act, fireEvent, render, screen } from '@testing-library/react';

jest.mock('@core/app/widgets/DraggableModal', () => ({ children, footer }: any) => (
  <div>
    {children}
    {footer}
  </div>
));

const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({
  popUp: (...args: unknown[]) => mockPopUp(...args),
  popUpError: jest.fn(),
}));
jest.mock('./components/CategorySelector', () => ({ onCategoryChange }: { onCategoryChange: (id: string) => void }) => (
  <button onClick={() => onCategoryChange('next')}>Next</button>
));
jest.mock('./components/OptionsPanel', () => () => null);
jest.mock('./components/Preview', () => () => null);

const mockExportToCanvas = jest.fn();

jest.mock('./exportToCanvas', () => ({ exportToCanvas: () => mockExportToCanvas() }));
jest.mock('./categories', () => ({
  getCategoryById: (id: string) => ({ id }),
  getDefaultCategory: () => ({ id: 'capsule' }),
  getStateForCategory: ({ id }: { id: string }) => ({ categoryId: id, ratio: 100 }),
  KEYCHAIN_CATEGORIES: [],
}));

const mockSetCategoryState = jest.fn();
const mockStore = {
  baseline: null as null | { categoryId: string; ratio: number },
  setCategoryState: (...args: unknown[]) => mockSetCategoryState(...args),
  shape: { bounds: { height: 40, width: 50 } },
  state: { categoryId: 'capsule', ratio: 100 },
};

jest.mock('./useKeychainShapeStore', () => {
  const hook = (selector: (state: unknown) => unknown) => selector(mockStore);

  hook.getState = () => mockStore;

  return hook;
});

import { forgetAllSettings, getRememberedSettings } from '@core/app/components/Generators/rememberedSettings';

import KeyChainGenerator from './KeyChainGenerator';

describe('test KeyChainGenerator', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    forgetAllSettings();
    mockStore.baseline = null;
    mockStore.shape = { bounds: { height: 40, width: 50 } };
    mockStore.state = { categoryId: 'capsule', ratio: 100 };
    mockExportToCanvas.mockResolvedValue(undefined);
  });

  it('keeps an empty build off the canvas until a valid shape replaces it', () => {
    mockStore.shape = { bounds: { height: 0, width: 0 } };

    const { rerender } = render(<KeyChainGenerator onClose={jest.fn()} />);

    expect(screen.getByRole('alert')).toHaveTextContent('Please add objects first');
    expect(screen.getByText('Import to Canvas').closest('button')).toBeDisabled();
    mockStore.shape = { bounds: { height: 40, width: 50 } };
    rerender(<KeyChainGenerator onClose={jest.fn()} />);
    expect(screen.getByText('Import to Canvas').closest('button')).toBeEnabled();
  });

  it('remembers the settings of a successful import only', async () => {
    mockStore.state = { categoryId: 'capsule', ratio: 120 };
    mockExportToCanvas.mockRejectedValueOnce(new Error('failed'));
    render(<KeyChainGenerator onClose={jest.fn()} />);

    await act(async () => {
      fireEvent.click(screen.getByText('Import to Canvas'));
    });
    expect(getRememberedSettings('keychain')).toBeUndefined();

    await act(async () => {
      fireEvent.click(screen.getByText('Import to Canvas'));
    });
    expect(getRememberedSettings('keychain')).toEqual({ categoryId: 'capsule', ratio: 120 });
  });

  it('resets to the defaults of the current shape after confirmation', () => {
    const { rerender } = render(<KeyChainGenerator onClose={jest.fn()} />);

    expect(screen.getByText('Reset to default').closest('button')).toBeDisabled();
    mockStore.state = { categoryId: 'capsule', ratio: 120 };
    rerender(<KeyChainGenerator onClose={jest.fn()} />);
    fireEvent.click(screen.getByText('Reset to default'));

    const [{ buttons }] = mockPopUp.mock.calls[0];

    buttons[1].onClick();
    expect(mockSetCategoryState).toHaveBeenCalledWith({ id: 'capsule' });
    expect(mockExportToCanvas).not.toHaveBeenCalled();
  });

  it('only warns about settings that differ from the last imported design', () => {
    mockStore.baseline = { categoryId: 'capsule', ratio: 120 };

    const { rerender } = render(<KeyChainGenerator onClose={jest.fn()} />);

    fireEvent.click(screen.getByText('Next'));
    expect(mockPopUp).toHaveBeenCalledTimes(1);
    expect(mockSetCategoryState).not.toHaveBeenCalled();
    mockStore.state = { ...mockStore.baseline };
    rerender(<KeyChainGenerator onClose={jest.fn()} />);
    fireEvent.click(screen.getByText('Next'));
    expect(mockPopUp).toHaveBeenCalledTimes(1);
    expect(mockSetCategoryState).toHaveBeenCalledWith({ id: 'next' });
  });
});
