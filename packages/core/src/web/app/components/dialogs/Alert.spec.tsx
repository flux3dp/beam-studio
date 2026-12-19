import React from 'react';

import { fireEvent, render, screen, within } from '@testing-library/react';

import i18n from '@core/helpers/i18n';
import type { IAlert } from '@core/interfaces/IAlert';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

const mockPopFromStack = jest.fn();

jest.mock('@core/app/contexts/AlertProgressContext', () => ({
  AlertProgressContext: React.createContext({
    popFromStack: () => mockPopFromStack(),
  }),
}));

const mockGetHelpCenterURL = jest.fn();

jest.mock('@core/helpers/help-center', () => ({
  getHelpCenterURL: mockGetHelpCenterURL,
  resolveKey: () => 'common',
}));

const mockOpen = jest.fn();
const mockShowConnectionIssueGuide = jest.fn();

jest.mock('@core/app/actions/dialog-controller', () => ({
  showConnectionIssueGuide: () => mockShowConnectionIssueGuide(),
}));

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

import { AlertProgressContext } from '@core/app/contexts/AlertProgressContext';

import Alert from './Alert';

describe('test Alert', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetHelpCenterURL.mockReturnValue('https://support.flux3dp.com/hc/en-us/articles/360001809676');
  });

  it('can place consent after interactive diagnostics in the reading and keyboard order', () => {
    const { getByRole, getByText } = render(
      <Alert
        data={{
          ...mockData,
          checkbox: { ...mockData.checkbox!, afterChildren: true },
          children: <button>Check camera</button>,
        }}
      />,
    );

    expect(
      getByText('Check camera').compareDocumentPosition(getByRole('checkbox')) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('should render correctly', () => {
    const { baseElement } = render(<Alert data={mockData} />);

    expect(baseElement).toMatchSnapshot();
    expect(mockGetHelpCenterURL).not.toHaveBeenCalled();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('should render correctly with help center link', () => {
    jest.spyOn(Date, 'now').mockReturnValue(Date.UTC(2026, 11, 18));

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

  describe('severity icon', () => {
    const plain: IAlert = { buttons: [{ label: 'OK' }], caption: 'Error', message: 'Something failed' };
    const icon = (baseElement: HTMLElement, name: string) =>
      baseElement.querySelector(`.message-container .anticon-${name}`);
    const anyIcon = (baseElement: HTMLElement) => baseElement.querySelector('.message-container .anticon');

    it.each([
      ['SHOW_POPUP_ERROR', 'close-circle', 'Error'],
      ['SHOW_POPUP_WARNING', 'exclamation-circle', 'Warning'],
      ['SHOW_POPUP_INFO', 'info-circle', 'Notice'],
    ])('shows the %s icon for string and ReactNode messages', (type, name, caption) => {
      const { baseElement, unmount } = render(<Alert data={{ ...plain, caption, type }} />);

      expect(icon(baseElement, name)).toBeInTheDocument();
      expect(icon(baseElement, name)).toHaveAttribute('aria-hidden', 'true');
      // default caption: the severity is not announced twice
      expect(baseElement.querySelector('.visually-hidden')).not.toBeInTheDocument();
      expect(baseElement.querySelector('[role="dialog"]')).not.toHaveAttribute('aria-describedby');
      unmount();

      const { baseElement: el2 } = render(<Alert data={{ ...plain, caption, message: <b>rich</b>, type }} />);

      expect(icon(el2, name)).toBeInTheDocument();
    });

    it('announces the severity once when the caption is not the default one', () => {
      const { baseElement, getByRole } = render(
        <Alert data={{ ...plain, caption: 'Connection lost', type: 'SHOW_POPUP_ERROR' }} />,
      );
      const hidden = baseElement.querySelector('.visually-hidden');

      expect(hidden).toHaveTextContent('Error');

      const describedBy = getByRole('dialog').getAttribute('aria-describedby');

      expect(document.getElementById(describedBy!)).toHaveTextContent('ErrorSomething failed');
    });

    it.each([['SHOW_POPUP_INSTRUCTION'], [undefined], ['YES_NO']])('shows no icon for type %s', (type) => {
      const { baseElement } = render(<Alert data={{ ...plain, type }} />);

      expect(anyIcon(baseElement)).not.toBeInTheDocument();
    });

    it('shows nothing without a message', () => {
      const { baseElement } = render(<Alert data={{ ...plain, message: '', type: 'SHOW_POPUP_ERROR' }} />);

      expect(anyIcon(baseElement)).not.toBeInTheDocument();
      expect(baseElement.querySelector('.message-container')).not.toBeInTheDocument();
    });

    it('leaves alerts with their own picture or animation alone', () => {
      const { baseElement, unmount } = render(
        <Alert data={{ ...plain, iconUrl: 'https://x/icon.svg', type: 'SHOW_POPUP_ERROR' }} />,
      );

      expect(anyIcon(baseElement)).not.toBeInTheDocument();
      unmount();

      const { baseElement: el2 } = render(
        <Alert data={{ ...plain, animationSrcs: [{ src: 'a.webm', type: 'video/webm' }], type: 'SHOW_POPUP_ERROR' }} />,
      );

      expect(anyIcon(el2)).not.toBeInTheDocument();
    });

    it('keeps an explicit icon and shows only that one', () => {
      const { baseElement } = render(
        <Alert data={{ ...plain, iconUrl: 'https://x/icon.svg', messageIcon: 'success', type: 'SHOW_POPUP_ERROR' }} />,
      );

      expect(baseElement.querySelectorAll('.message-container .anticon')).toHaveLength(1);
      expect(icon(baseElement, 'check-circle')).toBeInTheDocument();
      expect(baseElement.querySelector('.visually-hidden')).not.toBeInTheDocument();
    });
  });

  describe('error code', () => {
    const plain: IAlert = { buttons: [{ label: 'OK' }], caption: 'Error', message: '' };
    const guideName = 'Troubleshoot Connection';

    beforeEach(() => {
      mockGetHelpCenterURL.mockReturnValue(undefined);
    });

    it('moves a leading code out of the message and offers the troubleshooting button', () => {
      const { baseElement, getByRole, getByText } = render(<Alert data={{ ...plain, message: '#805 Timed out' }} />);

      expect(baseElement.querySelector('.message')).toHaveTextContent(/^Timed out$/);
      expect(getByText('#805')).toBeInTheDocument();
      expect(getByText('#805').closest('button')).toBeNull();
      expect(mockGetHelpCenterURL).toHaveBeenCalledWith(805, { key: 'common' });

      fireEvent.click(getByRole('button', { name: guideName }));
      expect(mockShowConnectionIssueGuide).toHaveBeenCalledTimes(1);
      expect(mockPopFromStack).toHaveBeenCalledTimes(1);
    });

    it('places the code in the heading and help beside the message', () => {
      mockGetHelpCenterURL.mockReturnValue('https://help/805');

      const { baseElement, getByRole } = render(<Alert data={{ ...plain, message: '#805 Timed out' }} />);
      const body = baseElement.querySelector('.ant-modal-body')!;

      expect(getByRole('heading')).toHaveTextContent('#805');
      expect(within(body).getByText('Timed out')).toBeInTheDocument();
      expect(within(body).getByRole('button', { name: guideName })).toBeInTheDocument();
      expect(body.querySelector('svg[data-error-art="805"]')).toHaveAttribute('aria-hidden', 'true');
      fireEvent.click(getByRole('button', { name: 'Learn More' }));
      expect(mockOpen).toHaveBeenCalledWith('https://help/805');
      expect(mockPopFromStack).not.toHaveBeenCalled();
    });

    it.each([
      { iconUrl: 'https://example.com/help.svg' },
      { animationSrcs: [{ src: 'tutorial.webm', type: 'video/webm' }] },
    ])('keeps caller media instead of adding a second illustration', (media) => {
      const { baseElement } = render(<Alert data={{ ...plain, ...media, message: '#805 Timed out' }} />);

      expect(baseElement.querySelector('svg[data-error-art]')).toBeNull();
      expect(baseElement.querySelector('img, video')).toBeInTheDocument();
    });

    it('keeps the original numbered layout for an unknown code', () => {
      const { baseElement, getByRole } = render(<Alert data={{ ...plain, message: '#819 Unknown' }} />);

      expect(getByRole('heading')).toHaveTextContent('#819');
      expect(baseElement.querySelector('svg[data-error-art]')).toBeNull();
    });

    it('offers no troubleshooting button for Promark', () => {
      const { getByText, queryByRole } = render(
        <Alert data={{ ...plain, device: { model: 'fpm1' } as any, message: '#805 Timed out' }} />,
      );

      expect(queryByRole('button', { name: guideName })).not.toBeInTheDocument();
      expect(getByText('#805')).toBeInTheDocument();
    });

    it('shows the code even without an article', () => {
      const { baseElement, getByRole, getByText, queryByText } = render(
        <Alert data={{ ...plain, message: '#848 x' }} />,
      );

      expect(baseElement.querySelector('.message')).toHaveTextContent(/^x$/);
      expect(getByText('#848')).toBeInTheDocument();
      expect(queryByText('Learn More')).not.toBeInTheDocument();
      fireEvent.click(getByRole('button', { name: i18n.lang.topbar.menu.help_center + ' · #848' }));
      expect(mockOpen).toHaveBeenCalledWith('https://support.flux3dp.com/hc/en-us/search?query=%23848');
    });

    it.each([
      ['a color', '#666 dark gray'],
      ['a hex color starting like an error', '#805abc'],
      ['a color with an alpha channel', '#8050'],
      ['an anchor', 'https://support.flux3dp.com/#805'],
      ['markup', '<span style="color:#805">Timeout</span>'],
      ['a filename', '#805.png'],
      ['a longer number', '#8050 not a code'],
      ['an embedded number', 'Try #805 instead'],
    ])('never advertises %s as a support code', (_, message) => {
      const { baseElement, queryByRole } = render(<Alert data={{ ...plain, message }} />);

      expect(baseElement.querySelector('.message')!.innerHTML).toBe(message);
      expect(queryByRole('heading')).toBeNull();
      expect(mockGetHelpCenterURL).not.toHaveBeenCalled();
    });

    it('uses the code in a caption and preserves its description', () => {
      const { getByRole, getByText } = render(
        <Alert data={{ ...plain, caption: '#846 Font parsing', message: 'Try again.' }} />,
      );

      expect(getByRole('heading')).toHaveTextContent('#846');
      expect(getByRole('heading')).toHaveTextContent('Font parsing');
      expect(getByText('Try again.')).toBeInTheDocument();
      expect(mockGetHelpCenterURL).toHaveBeenCalledWith(846, { key: 'common' });
    });

    it('keeps the context and severity alongside the number and describes the failure', () => {
      const { getAllByText, getByRole } = render(
        <Alert
          data={{ ...plain, caption: 'Camera Preview', message: '#844 Disconnected.', type: 'SHOW_POPUP_ERROR' }}
        />,
      );

      expect(getAllByText('#844')).toHaveLength(1);
      expect(getByRole('heading')).toHaveTextContent('Camera Preview');
      expect(getByRole('heading').querySelector('.anticon-close-circle')).toHaveAttribute('aria-hidden', 'true');
      expect(getByRole('dialog')).toHaveAccessibleName(/#844.*Camera Preview/);
      expect(getByRole('dialog')).toHaveAccessibleDescription(/Disconnected/);
    });

    it('keeps technical detail literal and separate from the primary support number', () => {
      const { baseElement, getAllByRole } = render(
        <Alert
          data={{ ...plain, caption: '#830 Error', message: '#830 Failed.', technicalDetail: '#805 <svg> & text' }}
        />,
      );

      expect(getAllByRole('heading')).toHaveLength(1);
      expect(getAllByRole('heading')[0]).toHaveTextContent(/^#830\s*Error$/);
      expect(baseElement.querySelector('.message')).toHaveTextContent(/^Failed\.$/);
      expect(baseElement.querySelector('code')).toHaveTextContent('#805 <svg> & text');
      expect(baseElement.querySelector('code svg')).toBeNull();
      expect(mockGetHelpCenterURL).toHaveBeenCalledWith(830, { key: 'common' });
    });

    it('aligns an unnumbered camera timeout with the caption without inventing a code', () => {
      const { getByRole } = render(
        <Alert
          data={{ ...plain, caption: 'Camera Preview', compact: true, message: 'Timed out.', type: 'SHOW_POPUP_ERROR' }}
        />,
      );

      const heading = getByRole('heading');

      expect(heading).toHaveTextContent(/^Camera Preview$/);
      expect(heading.querySelector('.anticon-close-circle')).toBeInTheDocument();
      expect(mockGetHelpCenterURL).not.toHaveBeenCalled();
    });

    it('keeps additional machine causes with their own explanation', () => {
      const { baseElement, getByRole } = render(
        <Alert data={{ ...plain, message: '#901 Door open\n\n#911 Drawer open' }} />,
      );

      expect(getByRole('heading')).toHaveTextContent('#901');
      expect(baseElement.querySelector('.message')).toHaveTextContent('Door open #911 Drawer open');
    });

    it('still offers the guide for a code-only message', () => {
      const { getByRole } = render(<Alert data={{ ...plain, message: '#805' }} />);

      expect(getByRole('heading')).toHaveTextContent('#805');
      expect(getByRole('button', { name: guideName })).toBeInTheDocument();
    });

    it('leaves a ReactNode message unchanged', () => {
      const { baseElement, queryByText } = render(<Alert data={{ ...plain, message: <span>#805 Timed out</span> }} />);

      expect(baseElement.querySelector('.message')).toHaveTextContent('#805 Timed out');
      expect(queryByText(/Error code/)).not.toBeInTheDocument();
    });

    it('keeps line breaks and inline links of the rest of the message', () => {
      const { baseElement } = render(
        <Alert data={{ ...plain, message: '#805 連線逾時<br/>請參考<a href="https://x">此指南</a>' }} />,
      );
      const messageEl = baseElement.querySelector('.message')!;

      expect(messageEl.innerHTML).toBe('連線逾時<br>請參考<a href="https://x">此指南</a>');
    });

    it('shows escaped backend text literally next to the code', () => {
      const { baseElement, getByText } = render(
        <Alert data={{ ...plain, message: '#806 bad &lt;svg&gt; path_1 &amp; more' }} />,
      );
      const messageEl = baseElement.querySelector('.message')!;

      expect(messageEl).toHaveTextContent(/^bad <svg> path_1 & more$/);
      expect(messageEl.querySelector('svg')).toBeNull();
      expect(getByText('#806')).toBeInTheDocument();
    });

    it('keeps custom links instead of automatic help but still shows the code', () => {
      mockGetHelpCenterURL.mockReturnValue('https://help/805');

      const { getByText, queryByRole } = render(
        <Alert data={{ ...plain, links: [{ text: 'Custom', url: 'https://custom' }], message: '#805 Timed out' }} />,
      );

      expect(getByText('#805')).toBeInTheDocument();
      expect(getByText('Custom')).toBeInTheDocument();
      expect(queryByRole('button', { name: guideName })).not.toBeInTheDocument();
      expect(queryByRole('button', { name: 'Learn More' })).not.toBeInTheDocument();
    });
  });

  describe('live incident', () => {
    const { alert, initialize, message, monitor, recent_errors: recent, support } = i18n.lang;
    const device = { model: 'fbb2', source: 'lan' } as IDeviceInfo;
    const resume = { label: monitor.resume, onClick: mockOnYes };
    const paused: IAlert = {
      buttons: [{ isDismiss: true, label: alert.cancel }, resume],
      device,
      machineStatus: 48,
      message: monitor.HARDWARE_ERROR_BACK_OPENED,
    };

    it('emphasizes the #900 checks without changing the wording or the title', () => {
      const text = monitor.HARDWARE_ERROR_PUMP_ERROR;
      const { baseElement, getByRole } = render(<Alert data={{ ...paused, message: text }} />);

      expect(getByRole('heading')).toHaveAccessibleName(text.split('.')[0]);
      expect(baseElement.querySelector('.message')?.textContent).toBe(text.slice(text.indexOf('.') + 1).trim());
      expect(Array.from(baseElement.querySelectorAll('.message strong'), (node) => node.textContent)).toEqual([
        'Check for water around the machine',
        'Confirm normal flow',
      ]);
    });

    it('preserves the #801 guide link and leaves matching diagnostic text unstyled', () => {
      const text = i18n.lang.device_selection.no_device;
      const { baseElement, getByRole } = render(<Alert data={{ message: text + '\n&lt;Add Machine&gt;' }} />);

      expect(getByRole('link', { name: 'connection guide' })).toHaveAttribute(
        'href',
        'https://support.flux3dp.com/hc/en-us/articles/360001683556',
      );
      expect(baseElement.querySelector('.message')).toHaveTextContent('<Add Machine>');
      expect(Array.from(baseElement.querySelectorAll('.message strong'), (node) => node.textContent)).toEqual([
        'connected to this network',
        'Add Machine',
      ]);
    });

    it('offers a deliberate Resume only alongside the correct machine’s guide', () => {
      const { getByRole, getByText, queryByRole } = render(<Alert data={paused} />);

      expect(getByRole('heading')).toHaveAccessibleName(monitor.HARDWARE_ERROR_BACK_OPENED.split('\n')[0]);
      expect(getByText(recent.cover_hint!)).toBeInTheDocument();
      expect(getByText(recent.close_paused!)).toBeInTheDocument();
      expect(getByText(i18n.lang.machine_status[48])).toBeInTheDocument();
      expect(queryByRole('img', { name: 'QR · #920' })).toBeNull();
      expect(getByRole('button', { name: i18n.lang.topbar.menu.help_center })).toBeInTheDocument();
      expect(mockGetHelpCenterURL).toHaveBeenCalledWith(920, { key: 'fbb2' });
      expect(getByRole('button', { name: recent.cover_guide! })).toBeInTheDocument();

      const button = getByRole('button', { name: monitor.resume });

      expect(button).not.toHaveFocus();
      expect(mockOnYes).not.toHaveBeenCalled();
      fireEvent.click(button);
      expect(mockOnYes).toHaveBeenCalledTimes(1);
    });

    it('keeps the camera context and an extra diagnostic with its original code', () => {
      const { getByRole } = render(
        <Alert
          data={{
            caption: message.preview.camera_preview,
            message: message.camera.ws_closed_unexpectedly + '\n&lt;closed&gt;',
          }}
        />,
      );

      expect(getByRole('heading')).toHaveTextContent(message.preview.camera_preview);
      expect(getByRole('heading')).toHaveTextContent('#844');
      expect(getByRole('dialog')).toHaveAccessibleDescription(/<closed>/);
    });

    it.each([50, 256, 512, undefined])('hides Resume guidance for status %s', (machineStatus) => {
      const { queryByText } = render(<Alert data={{ ...paused, machineStatus }} />);

      expect(queryByText(recent.resume_hint)).toBeNull();
    });

    it('keeps the cartridge instruction without a Resume hint on an OK-only pause', () => {
      const { getByRole, queryByText } = render(
        <Alert
          data={{
            ...paused,
            buttons: [{ label: alert.ok }],
            message: [paused.message, monitor.USER_OPERATION_REMOVE_CARTRIDGE].join('\n\n'),
          }}
        />,
      );

      expect(getByRole('dialog')).toHaveAccessibleDescription(
        expect.stringContaining(monitor.USER_OPERATION_REMOVE_CARTRIDGE),
      );
      expect(queryByText(recent.resume_hint)).toBeNull();
    });

    it('finishes #900 on a normal flow test and a clear panel without a new job or a support form', async () => {
      render(<Alert data={{ ...paused, message: monitor.HARDWARE_ERROR_PUMP_ERROR }} />);
      fireEvent.click(screen.getByRole('button', { name: recent.actions![900] }));

      const first = await screen.findByRole('heading', { level: 3 });
      const guide = within(first.closest<HTMLElement>('[role="dialog"]')!);
      const choose = (name: RegExp) => fireEvent.click(guide.getByRole('button', { name }));

      choose(/tank needs checking/i);
      choose(/pump visible/i);
      choose(/^Dry$/);
      choose(/at least 80%/i);
      choose(/cloudy or dirty/i);
      choose(/changed, clear/i);
      choose(/at least 3 L/i);
      choose(/no warning on the panel/i);
      expect(guide.getByRole('heading', { level: 3 })).toHaveTextContent('The warning is no longer showing');
      expect(guide.queryByText(recent.guide_ui!.contact)).toBeNull();
      fireEvent.click(guide.getByText(alert.close));
      expect(await screen.findByRole('button', { name: monitor.resume })).toBeEnabled();
      expect(mockOnYes).not.toHaveBeenCalled();
    });

    it('allows deferring a tank inspection without stopping or resuming the job', async () => {
      render(<Alert data={{ ...paused, message: monitor.HARDWARE_ERROR_PUMP_ERROR }} />);
      fireEvent.click(screen.getByRole('button', { name: recent.actions![900] }));

      const first = await screen.findByRole('heading', { level: 3 });
      const guide = within(first.closest<HTMLElement>('[role="dialog"]')!);

      expect(first).toHaveTextContent(/leak/i);
      fireEvent.click(guide.getByRole('button', { name: /tank needs checking/i }));
      fireEvent.click(guide.getByRole('button', { name: recent.guide_ui!.check_later }));
      expect(await screen.findByRole('button', { name: monitor.resume })).toBeEnabled();
      expect(mockOnYes).not.toHaveBeenCalled();
      expect(mockPopFromStack).not.toHaveBeenCalled();
    });

    it.each([/can’t see clearly/i, /flames, burning material/i])(
      'keeps Resume unavailable when a fire check ends in %s',
      async (answer) => {
        render(<Alert data={{ ...paused, message: monitor.HARDWARE_ERROR_FIRE_DETECTED }} />);
        expect(screen.getByRole('heading')).toHaveTextContent(/flame sensor/i);
        fireEvent.click(screen.getByRole('button', { name: recent.fire_guide! }));

        const first = await screen.findByRole('heading', { level: 3 });
        const guide = within(first.closest<HTMLElement>('[role="dialog"]')!);

        fireEvent.click(guide.getByRole('button', { name: answer }));
        expect(guide.queryByText(recent.guide_ui!.contact)).toBeNull();
        fireEvent.click(guide.getByText(alert.close));
        expect(await screen.findByRole('button', { name: recent.fire_guide! })).toBeEnabled();
        expect(screen.queryByRole('button', { name: monitor.resume })).toBeNull();
        expect(mockOnYes).not.toHaveBeenCalled();
      },
    );

    it.each([false, true])(
      'puts the fire check first even if the device lists the cover first (%s)',
      async (reverse) => {
        const causes = [monitor.HARDWARE_ERROR_FIRE_DETECTED, paused.message];

        if (reverse) causes.reverse();

        render(<Alert data={{ ...paused, message: causes.join('\n\n') }} />);

        expect(screen.getByRole('heading')).toHaveTextContent('#912');
        expect(screen.getByRole('dialog')).toHaveAccessibleDescription(/#920/);
        expect(screen.queryByRole('button', { name: monitor.resume })).toBeNull();
        expect(screen.queryByRole('button', { name: recent.guide + ' #920' })).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: recent.guide + ' #912' }));

        const first = await screen.findByRole('heading', { level: 3 });
        const guide = within(first.closest<HTMLElement>('[role="dialog"]')!);

        fireEvent.click(guide.getByRole('button', { name: /no (?:sign|fire|flame)/i }));
        fireEvent.click(guide.getByRole('button', { name: 'Close' }));
        expect(await screen.findByRole('button', { name: recent.guide + ' #920' })).toBeEnabled();
        expect(screen.getByRole('button', { name: monitor.resume })).toBeEnabled();
        expect(mockOnYes).not.toHaveBeenCalled();
      },
    );

    it.each(['lan', 'h2h'])('selects the #805 checks and resources for %s', (source) => {
      const { getAllByRole, queryByText } = render(
        <Alert data={{ device: { ...device, source }, message: message.connectionTimeout }} />,
      );
      const steps = initialize.connect_machine_ip.help;
      const checks = getAllByRole('listitem').map((item) => item.textContent);
      const update = queryByText(recent.advice!.network_update);
      const guide = queryByText(i18n.lang.connection_issue_guide.alert_link);

      for (const item of getAllByRole('listitem')) expect(item.querySelector('strong')).toBeInTheDocument();

      if (source === 'h2h') {
        expect(update).toBeNull();
        expect(checks).toEqual([steps.machine_on, steps.usb_cable, steps.usb_other_port]);
        expect(guide).toBeNull();
        expect(mockGetHelpCenterURL).not.toHaveBeenCalled();
      } else {
        expect(update).toBeInTheDocument();
        expect(checks).toEqual([steps.machine_on, steps.same_network, steps.ip_matches]);
        expect(guide).toBeInTheDocument();
        expect(mockGetHelpCenterURL).toHaveBeenCalledWith(805, { key: 'fbb2' });
      }
    });

    it.each(['start_unknown', 'start_rejected', 'upload_unconfirmed'] as const)(
      'shows the #830 outcome for %s',
      (receiptKind) => {
        const text = support.receipt[receiptKind];
        const { baseElement, getByRole } = render(<Alert data={{ message: text, receiptKind }} />);

        expect(getByRole('heading')).toHaveAccessibleName(text.split('.')[0]);
        expect(baseElement.querySelector('.receipt')).toHaveTextContent(
          receiptKind === 'upload_unconfirmed' ? recent.unconfirmed : recent.uploaded,
        );
        expect(baseElement.querySelector('.receipt')).toHaveTextContent(recent[receiptKind]);
        expect(baseElement.querySelector('.message')).toHaveTextContent(text.slice(text.indexOf('.') + 1).trim());
        expect(baseElement.querySelector('.message strong')).toBeInTheDocument();
      },
    );
  });

  describe('closing', () => {
    const mockPopByKey = jest.fn();
    const renderInStack = (data: IAlert) =>
      render(
        <AlertProgressContext value={{ popByKey: mockPopByKey, popFromStack: mockPopFromStack } as any}>
          <Alert data={data} />
        </AlertProgressContext>,
      );

    it('removes its own stack item on a button click and on Esc', () => {
      const { baseElement, getByText } = renderInStack({ ...mockData, checkbox: undefined, key: 42 });

      fireEvent.click(getByText('Yes'));
      expect(mockPopByKey).toHaveBeenCalledWith(42);
      fireEvent.keyDown(baseElement.querySelector('.ant-modal-wrap')!, { key: 'Escape', keyCode: 27 });
      expect(mockPopByKey).toHaveBeenCalledTimes(2);
      expect(mockPopFromStack).not.toHaveBeenCalled();
    });
  });
});
