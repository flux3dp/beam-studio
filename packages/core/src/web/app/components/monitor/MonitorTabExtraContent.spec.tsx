import React from 'react';

import { fireEvent, render, screen } from '@testing-library/react';

import { ItemType, Mode } from '@core/app/constants/monitor-constants';
import { MonitorContext } from '@core/app/contexts/MonitorContext';

import MonitorTabExtraContent from './MonitorTabExtraContent';

jest.mock('@core/app/contexts/MonitorContext', () => ({
  MonitorContext: React.createContext(null),
}));

const mockOnDownload = jest.fn();
const mockShowUploadDialog = jest.fn();
const mockContext = {
  currentPath: ['SD', 'test'],
  highlightedItem: { name: 'test', type: ItemType.FILE },
  mode: Mode.FILE,
  onDownload: mockOnDownload,
  showUploadDialog: mockShowUploadDialog,
};

describe('test MonitorTabExtraContent', () => {
  it('should render correctly', () => {
    const { container } = render(
      <MonitorContext value={mockContext as any}>
        <MonitorTabExtraContent />
      </MonitorContext>,
    );

    expect(container).toMatchSnapshot();

    const uploadBtn = container.querySelectorAll('button')[0];

    expect(mockShowUploadDialog).not.toHaveBeenCalled();
    fireEvent.click(uploadBtn);
    expect(mockShowUploadDialog).toHaveBeenCalledTimes(1);

    const downloadBtn = container.querySelectorAll('button')[1];

    expect(mockOnDownload).not.toHaveBeenCalled();
    fireEvent.click(downloadBtn);
    expect(mockOnDownload).toHaveBeenCalledTimes(1);
  });

  it('should render correctly when mode is not file', () => {
    const { container } = render(
      <MonitorContext value={{ ...mockContext, mode: Mode.CAMERA } as any}>
        <MonitorTabExtraContent />
      </MonitorContext>,
    );

    expect(container).toMatchSnapshot();
  });

  it('should render correctly when highlightedItem is not file', () => {
    const { container } = render(
      <MonitorContext value={{ ...mockContext, highlightedItem: { name: 'test', type: ItemType.FOLDER } } as any}>
        <MonitorTabExtraContent />
      </MonitorContext>,
    );

    expect(container).toMatchSnapshot();
    expect(screen.getByRole('button', { name: 'Upload' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Download' })).toBeDisabled();
  });

  it('should label the icon-only upload and download buttons', () => {
    render(
      <MonitorContext value={mockContext as any}>
        <MonitorTabExtraContent />
      </MonitorContext>,
    );

    const uploadBtn = screen.getByRole('button', { name: 'Upload' });
    const downloadBtn = screen.getByRole('button', { name: 'Download' });

    expect(uploadBtn).toHaveAttribute('title', 'Upload');
    expect(uploadBtn).toBeEnabled();
    expect(downloadBtn).toHaveAttribute('title', 'Download');
    expect(downloadBtn).toBeEnabled();
  });

  it('should render correctly when currentPath is empty', () => {
    const { container } = render(
      <MonitorContext value={{ ...mockContext, currentPath: [] } as any}>
        <MonitorTabExtraContent />
      </MonitorContext>,
    );

    expect(container).toMatchSnapshot();
    expect(screen.getByRole('button', { name: 'Upload' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Download' })).toBeEnabled();
  });
});
