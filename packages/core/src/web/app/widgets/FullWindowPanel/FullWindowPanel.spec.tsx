import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import { __setMockOS } from '@mocks/@core/helpers/getOS';
import { useScreenStore } from '@core/app/stores/screenStore';

jest.mock(
  '@core/app/widgets/FloatingPanel',
  () =>
    ({ anchors, children, className, fixedContent, onClose, title }: any) => (
      <div className={className}>
        <div>title: {title}</div>
        <div>anchors: {anchors.join(' ')}</div>
        <div>{fixedContent}</div>
        <button onClick={onClose} type="button">
          close
        </button>
        {children}
      </div>
    ),
);

const mockIsWeb = jest.fn();

jest.mock('@core/helpers/is-web', () => () => mockIsWeb());

const mockOnClose = jest.fn();

import FullWindowPanel from './FullWindowPanel';

describe('test FullWindowPanel', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    __setMockOS('others');
  });

  it('should render correctly in mobile', () => {
    mockIsWeb.mockReturnValue(true);
    useScreenStore.setState({ isMobile: true });

    const { container, getByText, queryByText } = render(
      <FullWindowPanel
        mobileTitle="mobile title"
        onClose={mockOnClose}
        renderContents={() => <div>Desktop Contents</div>}
        renderMobileContents={() => <div>Mobile Contents</div>}
        renderMobileFixedContent={() => <div>Mobile Fixed Content</div>}
      />,
    );

    expect(container).toMatchSnapshot();
    expect(queryByText('Desktop Contents')).not.toBeInTheDocument();
    expect(mockOnClose).not.toHaveBeenCalled();
    fireEvent.click(getByText('close'));
    expect(mockOnClose).toHaveBeenCalledTimes(1);
  });

  it('should render correctly in desktop', () => {
    __setMockOS('Windows');
    mockIsWeb.mockReturnValue(true);
    useScreenStore.setState({ isMobile: false });

    const { container, queryByText } = render(
      <FullWindowPanel
        mobileTitle="mobile title"
        onClose={mockOnClose}
        renderContents={() => <div>Desktop Contents</div>}
        renderMobileContents={() => <div>Mobile Contents</div>}
        renderMobileFixedContent={() => <div>Mobile Fixed Content</div>}
      />,
    );

    expect(container).toMatchSnapshot();
    expect(queryByText('Mobile Contents')).not.toBeInTheDocument();
  });
});

it('traps forward and reverse tab at the boundaries of a modal editing panel and restores focus', () => {
  useScreenStore.setState({ isMobile: false });

  const outside = document.createElement('button');

  document.body.append(outside);
  outside.focus();

  const { getByRole, getByText, unmount } = render(
    <FullWindowPanel
      mobileTitle="Edit image"
      renderContents={() => (
        <>
          <button disabled type="button">
            Disabled
          </button>
          <button type="button">First</button>
          <button type="button">Last</button>
          <button hidden type="button">
            Hidden
          </button>
        </>
      )}
      trapFocus
    />,
  );
  const first = getByText('First');
  const last = getByText('Last');

  expect(getByRole('dialog')).toHaveFocus();
  last.focus();
  fireEvent.keyDown(last, { key: 'Tab' });
  expect(first).toHaveFocus();
  fireEvent.keyDown(first, { key: 'Tab', shiftKey: true });
  expect(last).toHaveFocus();
  unmount();
  expect(outside).toHaveFocus();
  outside.remove();
});
