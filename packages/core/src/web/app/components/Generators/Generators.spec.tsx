import React from 'react';

import { act, fireEvent, render } from '@testing-library/react';

import { DrawerExit } from '@core/app/widgets/drawerExit';

// Mock dependencies before importing the component
const mockSetDrawerMode = jest.fn();
const mockOnClick = jest.fn();

jest.mock('@core/app/stores/canvas/canvasStore', () => ({
  useCanvasStore: () => ({
    setDrawerMode: mockSetDrawerMode,
  }),
}));

// Mock the generators config to avoid dialog-caller dependency
jest.mock('./generators.config', () => ({
  getGenerators: () => [
    {
      descriptionKey: 'box',
      icon: <span data-testid="box-icon">BoxIcon</span>,
      id: 'box',
      onClick: mockOnClick,
      titleKey: 'box_generator',
    },
    {
      descriptionKey: 'code',
      icon: <span data-testid="code-icon">CodeIcon</span>,
      id: 'code',
      onClick: mockOnClick,
      titleKey: 'code_generator',
    },
    {
      descriptionKey: 'material_test',
      icon: <span data-testid="material-icon">MaterialIcon</span>,
      id: 'material-test',
      onClick: mockOnClick,
      titleKey: 'material_test_generator',
    },
  ],
}));

// Import after mocks are set up
import Generators from './index';

describe('Generators', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should render correctly', () => {
    const { container } = render(<Generators />);

    expect(container).toMatchSnapshot();
  });

  it('should render header with title', () => {
    const { container } = render(<Generators />);

    expect(container.querySelector('h2')).toHaveTextContent('Generators');
  });

  it('should render all generator items', () => {
    const { getByText } = render(<Generators />);

    expect(getByText('Box Generator')).toBeInTheDocument();
    expect(getByText('QR & Barcode Generator')).toBeInTheDocument();
    expect(getByText('Material Test Generator')).toBeInTheDocument();
  });

  it('should close drawer and call onClick when clicking a generator item', () => {
    const { getByText } = render(<Generators />);

    fireEvent.click(getByText('Box Generator'));

    expect(mockSetDrawerMode).toHaveBeenCalledWith('none');
    expect(mockOnClick).toHaveBeenCalledTimes(1);
  });

  it.each([true, false])('opens after focus restoration only if the drawer closed (%s)', async (closed) => {
    let finish!: (value: boolean) => void;
    const wait = () =>
      new Promise<boolean>((resolve) => {
        finish = resolve;
      });
    const { getByText } = render(
      <DrawerExit value={wait}>
        <Generators />
      </DrawerExit>,
    );

    fireEvent.click(getByText('Box Generator'));
    expect(mockSetDrawerMode).toHaveBeenCalledWith('none');
    expect(mockOnClick).not.toHaveBeenCalled();
    await act(async () => finish(closed));
    expect(mockOnClick).toHaveBeenCalledTimes(closed ? 1 : 0);
  });

  it('should handle keyboard Enter key on generator items', () => {
    const { getByText } = render(<Generators />);

    fireEvent.keyDown(getByText('Box Generator'), { key: 'Enter' });

    expect(mockSetDrawerMode).toHaveBeenCalledWith('none');
    expect(mockOnClick).toHaveBeenCalledTimes(1);
  });

  it('should handle keyboard Space key on generator items', () => {
    const { getByText } = render(<Generators />);

    fireEvent.keyDown(getByText('QR & Barcode Generator'), { key: ' ' });

    expect(mockSetDrawerMode).toHaveBeenCalledWith('none');
    expect(mockOnClick).toHaveBeenCalledTimes(1);
  });

  it('describes each generator under its title, wired for assistive technology', () => {
    const { getByRole, getByText } = render(<Generators />);
    const box = getByRole('button', { name: 'Box Generator' });

    expect(box).toHaveAccessibleDescription('Set dimensions and joints for a box.');
    expect(getByRole('button', { name: 'QR & Barcode Generator' })).toHaveAccessibleDescription(
      'Turn text or numbers into a QR code or barcode.',
    );
    expect(getByText('Compare settings in a test grid.')).toBeInTheDocument();
    expect(box).toHaveAttribute('tabindex', '0');
    expect(box.querySelector('[aria-hidden="true"]')).toContainElement(box.querySelector('[data-testid="box-icon"]'));
  });

  it('should render icons for each generator', () => {
    const { getByTestId } = render(<Generators />);

    expect(getByTestId('box-icon')).toBeInTheDocument();
    expect(getByTestId('code-icon')).toBeInTheDocument();
    expect(getByTestId('material-icon')).toBeInTheDocument();
  });
});
