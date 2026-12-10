import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import type { IProgressDialog } from '@core/interfaces/IProgress';

import Progress from './Progress';

const mockPopById = jest.fn();

jest.mock('@core/app/contexts/AlertProgressContext', () => ({
  AlertProgressContext: React.createContext({
    popById: (id: string) => mockPopById(id),
  }),
}));

jest.mock('@core/helpers/useI18n', () => () => ({
  alert: {
    cancel: 'Cancel',
  },
}));

const mockOnCancel = jest.fn();
const mockData = {
  caption: 'Hello World',
  id: 'progress',
  key: 123,
  message: 'message',
  onCancel: mockOnCancel,
  percentage: 0,
  timeout: 1000,
};

describe('test Progress', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should render correctly', () => {
    const { baseElement, getByText } = render(<Progress data={mockData as IProgressDialog} />);

    expect(baseElement).toMatchSnapshot();

    const cancelButton = getByText('Cancel');

    expect(mockPopById).not.toHaveBeenCalled();
    expect(mockOnCancel).not.toHaveBeenCalled();
    fireEvent.click(cancelButton);
    expect(mockPopById).toHaveBeenCalledTimes(1);
    expect(mockPopById).toHaveBeenLastCalledWith('progress');
    expect(mockOnCancel).toHaveBeenCalledTimes(1);
  });

  it('should not offer Cancel when the caller cannot cancel the work', () => {
    const { baseElement, queryByText } = render(
      <Progress data={{ ...mockData, onCancel: undefined } as IProgressDialog} />,
    );

    expect(queryByText('Cancel')).not.toBeInTheDocument();
    expect(baseElement.querySelector('.ant-modal-footer')).not.toBeInTheDocument();
    expect(queryByText('message')).toBeInTheDocument();
  });
});
