import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import i18n from '@core/helpers/i18n';
import type { IAlert } from '@core/interfaces/IAlert';

const mockPopFromStack = jest.fn();

jest.mock('@core/app/contexts/AlertProgressContext', () => ({
  AlertProgressContext: React.createContext({
    popFromStack: () => mockPopFromStack(),
  }),
}));

const mockGetHelpCenterURL = jest.fn();

jest.mock('@core/helpers/help-center', () => ({
  getHelpCenterURL: mockGetHelpCenterURL,
}));

const mockOpen = jest.fn();

jest.mock('@core/implementations/browser', () => ({
  open: (...args: any) => mockOpen(...args),
}));

const mockOnYes = jest.fn();
const mockOnNo = jest.fn();
const mockOnCheckedYes = jest.fn();
const mockOnCheckedNo = jest.fn();

const mockData: IAlert = {
  buttons: [
    {
      label: 'Yes',
      onClick: mockOnYes,
      title: 'Yes',
    },
    {
      label: 'No',
      onClick: mockOnNo,
      title: 'No',
    },
  ],
  caption: 'Hello World',
  checkbox: {
    callbacks: [mockOnCheckedYes, mockOnCheckedNo],
    text: 'checkbox',
  },
  iconUrl: 'https://www.flux3dp.com/icon.svg',
  id: 'alert',
  links: [
    { text: 'link1', url: 'https://link1.com' },
    { text: 'link2', url: 'https://link2.com' },
  ],
  message: 'Yes or No',
};

import Alert from './Alert';

describe('test Alert', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetHelpCenterURL.mockReturnValue('https://support.flux3dp.com/hc/en-us/articles/360001809676');
  });

  it('should render correctly', () => {
    const { baseElement } = render(<Alert data={mockData} />);

    expect(baseElement).toMatchSnapshot();
    expect(mockGetHelpCenterURL).not.toHaveBeenCalled();
  });

  it('should render correctly with help center link', () => {
    const { baseElement, getByText } = render(
      <Alert data={{ ...mockData, links: undefined, message: '#801 error' }} />,
    );

    expect(baseElement).toMatchSnapshot();
    expect(mockGetHelpCenterURL).toHaveBeenCalledTimes(1);
    fireEvent.click(getByText('Learn More'));
    expect(mockOpen).toHaveBeenCalledTimes(1);
    expect(mockOpen).toHaveBeenNthCalledWith(1, 'https://support.flux3dp.com/hc/en-us/articles/360001809676');
  });

  describe('connection issue guide', () => {
    const guideText = i18n.lang.connection_issue_guide.alert_link;

    beforeEach(() => {
      // No help center article for connection error codes
      mockGetHelpCenterURL.mockReturnValue(undefined);
    });

    it('should show the guide for a connection issue code without device', () => {
      const { queryByText } = render(<Alert data={{ ...mockData, links: undefined, message: '#805 timeout' }} />);

      expect(queryByText(guideText)).toBeInTheDocument();
    });

    it('should show the guide for a non-Promark device', () => {
      const { queryByText } = render(
        <Alert data={{ ...mockData, device: { model: 'fbb2' } as any, links: undefined, message: '#805 timeout' }} />,
      );

      expect(queryByText(guideText)).toBeInTheDocument();
    });

    it('should hide the guide for a Promark (fpm1) device', () => {
      const { queryByText } = render(
        <Alert data={{ ...mockData, device: { model: 'fpm1' } as any, links: undefined, message: '#805 timeout' }} />,
      );

      expect(queryByText(guideText)).not.toBeInTheDocument();
    });
  });

  it('focuses a button only when it opts in', () => {
    const buttons = [
      { autoFocus: true, isDismiss: true, label: 'Cancel' },
      { label: 'Save', type: 'primary' as const },
    ];
    const { getByRole, unmount } = render(<Alert data={{ buttons, message: 'Review' }} />);

    expect(getByRole('button', { name: 'Cancel' })).toHaveFocus();
    unmount();

    const { getByRole: getByRole2 } = render(<Alert data={{ ...mockData, checkbox: undefined }} />);

    expect(getByRole2('button', { name: 'Yes' })).not.toHaveFocus();
    expect(getByRole2('button', { name: 'No' })).not.toHaveFocus();
  });

  test('should call callback when click button', () => {
    const { getByText } = render(<Alert data={mockData} />);

    fireEvent.click(getByText('Yes'));
    expect(mockOnYes).toHaveBeenCalledTimes(1);
    fireEvent.click(getByText('No'));
    expect(mockOnNo).toHaveBeenCalledTimes(1);
    fireEvent.click(getByText('checkbox'));

    expect(mockOnCheckedYes).not.toHaveBeenCalled();
    fireEvent.click(getByText('Yes'));
    expect(mockOnCheckedYes).toHaveBeenCalledTimes(1);
    expect(mockOnYes).toHaveBeenCalledTimes(1);

    expect(mockOnCheckedNo).not.toHaveBeenCalled();
    fireEvent.click(getByText('No'));
    expect(mockOnCheckedNo).toHaveBeenCalledTimes(1);
    expect(mockOnNo).toHaveBeenCalledTimes(1);
  });

  describe('Esc', () => {
    const mockOnClose = jest.fn();
    // the shape AlertProgressContext generates for YES_NO: No is the dismiss button
    const dismissData: IAlert = {
      ...mockData,
      buttons: [
        { label: 'Yes', onClick: mockOnYes },
        { isDismiss: true, label: 'No', onClick: mockOnNo },
      ],
    };
    const pressEsc = (baseElement: HTMLElement) =>
      fireEvent.keyDown(baseElement.querySelector('.ant-modal-wrap')!, { key: 'Escape', keyCode: 27 });

    it('presses the dismiss button', () => {
      const { baseElement } = render(<Alert data={dismissData} />);

      pressEsc(baseElement);
      expect(mockPopFromStack).toHaveBeenCalledTimes(1);
      expect(mockOnNo).toHaveBeenCalledTimes(1);
      expect(mockOnYes).not.toHaveBeenCalled();
      expect(mockOnCheckedNo).not.toHaveBeenCalled();
    });

    it('treats the checkbox like a click on the dismiss button does', () => {
      const { baseElement, getByText } = render(<Alert data={dismissData} />);

      fireEvent.click(getByText('checkbox'));
      pressEsc(baseElement);
      expect(mockOnCheckedNo).toHaveBeenCalledTimes(1);
      expect(mockOnCheckedYes).not.toHaveBeenCalled();
      expect(mockOnNo).not.toHaveBeenCalled();
    });

    it('still presses the dismiss button when the buttons are reversed', () => {
      const { baseElement } = render(<Alert data={{ ...dismissData, checkbox: undefined, reverse: true }} />);

      pressEsc(baseElement);
      expect(mockOnNo).toHaveBeenCalledTimes(1);
      expect(mockOnYes).not.toHaveBeenCalled();
    });

    it('leaves Esc to onClose when the caller provides one', () => {
      const { baseElement } = render(<Alert data={{ ...dismissData, onClose: mockOnClose }} />);

      pressEsc(baseElement);
      expect(mockOnClose).toHaveBeenCalledTimes(1);
      expect(mockOnNo).not.toHaveBeenCalled();
      expect(mockOnYes).not.toHaveBeenCalled();
    });

    it('ignores Esc when the alert has to be answered with a button', () => {
      const { baseElement } = render(<Alert data={{ ...dismissData, keyboard: false }} />);

      pressEsc(baseElement);
      expect(mockPopFromStack).not.toHaveBeenCalled();
      expect(mockOnNo).not.toHaveBeenCalled();
      expect(mockOnYes).not.toHaveBeenCalled();
    });

    it('runs no button when none is a dismiss button', () => {
      const { baseElement } = render(<Alert data={mockData} />);

      pressEsc(baseElement);
      expect(mockPopFromStack).toHaveBeenCalledTimes(1);
      expect(mockOnYes).not.toHaveBeenCalled();
      expect(mockOnNo).not.toHaveBeenCalled();
    });
  });

  describe('footerLayout', () => {
    const unsavedData: IAlert = {
      buttons: [
        { isLeft: true, label: "Don't Save" },
        { autoFocus: true, className: 'primary', label: 'Save' },
        { isDismiss: true, label: 'Cancel' },
      ],
      caption: 'Save changes to “cat-coaster”?',
      message: 'If you continue without saving, your changes will be lost.',
    };

    it('adds the stacking footer, focuses the autoFocus button and describes the dialog by its message', () => {
      const { baseElement, getByRole } = render(<Alert data={{ ...unsavedData, footerLayout: 'stack-below-600' }} />);

      expect(baseElement.querySelector('.footer')).toHaveClass('footer-stack-below-600');
      expect(baseElement.querySelector('.ant-modal')).toHaveClass('stack-below-600');
      expect(document.activeElement).toBe(getByRole('button', { name: 'Save' }));

      const dialog = getByRole('dialog');
      const describedBy = dialog.getAttribute('aria-describedby');

      expect(describedBy).toBeTruthy();
      expect(document.getElementById(describedBy!)).toHaveTextContent(
        'If you continue without saving, your changes will be lost.',
      );
    });

    it('leaves the markup unchanged without it', () => {
      const { baseElement, getByRole } = render(<Alert data={unsavedData} />);

      expect(baseElement.querySelector('.footer')).not.toHaveClass('footer-stack-below-600');
      expect(baseElement.querySelector('.ant-modal')).not.toHaveClass('stack-below-600');
      expect(getByRole('dialog')).not.toHaveAttribute('aria-describedby');
      expect(baseElement.querySelector('.message-container')).not.toHaveAttribute('id');
    });
  });
});
