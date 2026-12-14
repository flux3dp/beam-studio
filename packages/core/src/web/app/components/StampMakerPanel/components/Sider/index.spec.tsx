import React from 'react';
import { fireEvent, render } from '@testing-library/react';

jest.mock('antd', () => ({
  ...jest.requireActual('antd'),
  ConfigProvider: ({ children, theme }: any) => (
    <div className="ant-config-provider" data-theme={JSON.stringify(theme)}>
      {children}
    </div>
  ),
}));

jest.mock('@core/app/icons/action-panel/ActionPanelIcons', () => ({
  __esModule: true,
  default: {
    Stamp: () => <svg data-testid="stamp-icon" />,
  },
}));

jest.mock('@core/app/widgets/FullWindowPanel/BackButton', () => ({ children, onClose }: any) => (
  <button data-testid="back-button" onClick={onClose}>
    {children}
  </button>
));

jest.mock('@core/app/widgets/FullWindowPanel/Footer', () => ({ children }: any) => (
  <div data-testid="footer">{children}</div>
));

jest.mock('@core/app/widgets/FullWindowPanel/Header', () => ({ icon, title }: any) => (
  <div data-testid="header">
    {icon}
    <span>{title}</span>
  </div>
));

jest.mock('@core/app/widgets/FullWindowPanel/Sider', () => ({ children, className }: any) => (
  <div className={className} data-testid="sider">
    {children}
  </div>
));

jest.mock('./Content', () => () => <div data-testid="sider-content">Content</div>);

import { langs } from '@core/app/lang';

import { useStampMakerPanelStore } from '../../store';

import Sider from './index';

describe('test Sider', () => {
  const mockHandleComplete = jest.fn();
  const mockOnClose = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    useStampMakerPanelStore.getState().resetState();
  });

  it('should render correctly', () => {
    const { container } = render(<Sider handleComplete={mockHandleComplete} onClose={mockOnClose} />);

    expect(container).toMatchSnapshot();
  });

  it('should render header with icon and title', () => {
    const { getByTestId, getByText } = render(<Sider handleComplete={mockHandleComplete} onClose={mockOnClose} />);

    expect(getByTestId('header')).toBeInTheDocument();
    expect(getByTestId('stamp-icon')).toBeInTheDocument();
    expect(getByText('Stamp Maker')).toBeInTheDocument();
  });

  it('should render back button with correct text', () => {
    const { getByTestId } = render(<Sider handleComplete={mockHandleComplete} onClose={mockOnClose} />);

    const backButton = getByTestId('back-button');

    expect(backButton).toHaveTextContent('Back to Beam Studio');
  });

  it('should handle back button click', () => {
    const { getByTestId } = render(<Sider handleComplete={mockHandleComplete} onClose={mockOnClose} />);

    const backButton = getByTestId('back-button');

    fireEvent.click(backButton);

    expect(mockOnClose).toHaveBeenCalled();
  });

  it('should render sider content', () => {
    const { getByTestId } = render(<Sider handleComplete={mockHandleComplete} onClose={mockOnClose} />);

    expect(getByTestId('sider-content')).toBeInTheDocument();
  });

  it('should render Apply button in footer', () => {
    const { getByText } = render(<Sider handleComplete={mockHandleComplete} onClose={mockOnClose} />);

    const applyButton = getByText(langs.en.support.stamp_ui.apply);

    expect(applyButton).toBeInTheDocument();
    expect(applyButton.closest('button')).toHaveClass('ant-btn-primary');
  });

  it('should handle Apply button click', () => {
    const { getByText } = render(<Sider handleComplete={mockHandleComplete} onClose={mockOnClose} />);

    const applyButton = getByText(langs.en.support.stamp_ui.apply);

    fireEvent.click(applyButton);

    expect(mockHandleComplete).toHaveBeenCalled();
  });

  it('keeps dimensions and a warning visible while preventing an invalid apply', () => {
    const { getByRole, getByText } = render(
      <Sider
        disabled
        growth="Center unchanged."
        handleComplete={mockHandleComplete}
        inkSize="43 × 26.5 mm"
        onClose={mockOnClose}
        originalSize="48 × 30 mm"
        outputSize="49 × 31 mm"
        warning="Check the edges."
      />,
    );

    expect(getByText('48 × 30 mm')).toBeInTheDocument();
    expect(getByText('43 × 26.5 mm')).toBeInTheDocument();
    expect(getByText('Center unchanged.')).toBeInTheDocument();
    expect(getByText('49 × 31 mm')).toBeInTheDocument();
    expect(getByRole('alert')).toHaveTextContent('Check the edges.');

    const button = getByRole('button', { name: langs.en.support.stamp_ui.apply });

    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(mockHandleComplete).not.toHaveBeenCalled();
  });

  it('restores the original options as one undoable edit', () => {
    const state = useStampMakerPanelStore.getState;

    state().update({ inverted: false, margin: 1 });

    const { getByRole } = render(<Sider handleComplete={mockHandleComplete} onClose={mockOnClose} />);

    fireEvent.click(getByRole('button', { name: 'Restore defaults' }));
    expect(state().options).toEqual(state().initial);
    state().undo();
    expect(state().options).toMatchObject({ inverted: false, margin: 1 });
  });

  it('should apply ConfigProvider theme', () => {
    const { container } = render(<Sider handleComplete={mockHandleComplete} onClose={mockOnClose} />);

    const configProvider = container.querySelector('.ant-config-provider');

    expect(configProvider).toBeInTheDocument();
  });

  it('should apply correct className to sider', () => {
    const { getByTestId } = render(<Sider handleComplete={mockHandleComplete} onClose={mockOnClose} />);

    const sider = getByTestId('sider');

    expect(sider).toHaveClass('sider');
  });
});
