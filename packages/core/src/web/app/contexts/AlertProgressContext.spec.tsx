import React, { act } from 'react';

import { fireEvent, render } from '@testing-library/react';

import { MessageLevel } from '@core/app/actions/message-caller';
import progressCaller from '@core/app/actions/progress-caller';
import AlertsAndProgress from '@core/app/components/dialogs/AlertAndProgress';
import AlertConstants from '@core/app/constants/alert-constants';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';

import { AlertProgressContext, AlertProgressContextProvider } from './AlertProgressContext';
import { ProgressTypes } from '@core/interfaces/IProgress';

jest.mock('@core/helpers/i18n', () => ({
  lang: {
    alert: {
      cancel: 'Cancel',
      confirm: 'Confirm',
      error: 'UH-OH',
      info: 'INFO',
      no: 'No',
      ok: 'OK',
      retry: 'Retry',
      warning: 'WARNING',
      yes: 'Yes',
    },
  },
}));

jest.mock('@core/helpers/help-center', () => ({ getHelpCenterURL: () => undefined }));
jest.mock('@core/app/actions/dialog-controller', () => ({ showConnectionIssueGuide: jest.fn() }));

const mockMessageApi = {
  destroy: jest.fn(),
  error: jest.fn(),
  info: jest.fn(),
  loading: jest.fn(),
  success: jest.fn(),
  warning: jest.fn(),
};

const eventEmitter = eventEmitterFactory.createEventEmitter('alert-progress');
const Children = () => {
  const { alertProgressStack } = React.use(AlertProgressContext);

  return (
    <>
      {alertProgressStack.map((d) => {
        const { key: _, ...dataWithoutKey } = d;

        return JSON.stringify(dataWithoutKey);
      })}
    </>
  );
};

test('should render correctly', async () => {
  const { container, unmount } = render(
    <AlertProgressContextProvider messageApi={mockMessageApi as any}>
      <Children />
    </AlertProgressContextProvider>,
  );

  expect(container).toMatchSnapshot();
  expect(eventEmitter.eventNames().length).toBe(10);
  act(() => {
    eventEmitter.emit('OPEN_PROGRESS', {
      caption: 'preparing',
      id: 'check-status',
      isProgress: true,
      type: ProgressTypes.NONSTOP,
    });
  });
  act(() => {
    eventEmitter.emit('OPEN_PROGRESS', {
      id: 'get_log',
      isProgress: true,
      message: 'downloading',
      percentage: 0,
      type: ProgressTypes.STEPPING,
    });
  });
  expect(container).toMatchSnapshot();
  act(() => {
    eventEmitter.emit('UPDATE_PROGRESS', 'get_log1', {
      percentage: 100,
    });
  });
  expect(container).toMatchSnapshot();
  act(() => {
    eventEmitter.emit('UPDATE_PROGRESS', 'get_log', {
      percentage: 100,
    });
  });
  expect(container).toMatchSnapshot();
  act(() => {
    eventEmitter.emit('UPDATE_PROGRESS', 'check-status', {
      message: 'prepared',
    });
  });
  expect(container).toMatchSnapshot();
  act(() => {
    // type: 'SHOW_POPUP_INFO' + button type: 'YES_NO'
    eventEmitter.emit('POP_UP', {
      buttonType: AlertConstants.YES_NO,
      message: 'File already exists, do you want to replace it?',
      onYes: jest.fn(),
      type: AlertConstants.SHOW_POPUP_INFO,
    });
  });
  act(() => {
    // type: 'SHOW_POPUP_WARNING' + default button type + NO button labels
    eventEmitter.emit('POP_UP', {
      callbacks: jest.fn(),
      checkbox: {
        callbacks: jest.fn(),
        text: "Don't Show this next time.",
      },
      message:
        'Some texts were changed to other Fonts when parsing texts to paths and some character may not converted normally.',
      type: AlertConstants.SHOW_POPUP_WARNING,
    });
  });
  act(() => {
    // type: 'SHOW_POPUP_ERROR' + button type: 'RETRY_CANCEL'
    eventEmitter.emit('POP_UP', {
      buttonType: AlertConstants.RETRY_CANCEL,
      id: 'monitor-reconnect',
      message: 'The connection with the machine has broken. Do you want to reconnect?',
      onRetry: jest.fn(),
      type: AlertConstants.SHOW_POPUP_ERROR,
    });
  });
  act(() => {
    // default type + button type: 'CONFIRM_CANCEL'
    eventEmitter.emit('POP_UP', {
      buttonType: AlertConstants.CONFIRM_CANCEL,
      message:
        'This will load arrangement of presets and replacing customized parameters set in the file, are you sure to proceed?',
      onConfirm: jest.fn(),
    });
  });
  act(() => {
    // default type + button type: 'CUSTOM_CANCEL'
    eventEmitter.emit('POP_UP', {
      buttonLabels: ['UPDATE'],
      buttonType: AlertConstants.CUSTOM_CANCEL,
      callbacks: jest.fn(),
      caption: 'Machine firmware Update',
      id: 'latest-firmware',
      message: 'You have the latest Machine firmware',
      onCancel: jest.fn(),
    });
  });
  act(() => {
    // has buttons
    eventEmitter.emit('POP_UP', {
      buttons: [
        {
          className: 'btn-default primary',
          label: 'Set Connection',
          onClick: jest.fn(),
        },
        {
          className: 'btn-default primary',
          label: 'Retry',
          onClick: jest.fn(),
        },
      ],
      message: 'Unable to find machine ',
    });
  });
  act(() => {
    // type: 'SHOW_POPUP_INFO' + default button type + has button labels
    eventEmitter.emit('POP_UP', {
      buttonLabels: ['Test Network', 'OK'],
      callbacks: [jest.fn(), jest.fn()],
      caption: 'abcde',
      id: 'machine-info',
      message: 'abcde: 111.222.333.444',
      primaryButtonIndex: 1,
      type: AlertConstants.SHOW_POPUP_INFO,
    });
  });

  expect(container).toMatchSnapshot();
  act(() => {
    eventEmitter.emit('POP_BY_ID', 'machine-info');
  });
  expect(container).toMatchSnapshot();

  const response = {
    idExist: false,
  };

  act(() => {
    eventEmitter.emit('CHECK_ID_EXIST', 'latest-firmware', response);
  });
  expect(response.idExist).toBeTruthy();
  act(() => {
    eventEmitter.emit('CHECK_ID_EXIST', 'check-status', response);
  });
  expect(response.idExist).toBeFalsy();
  act(() => {
    eventEmitter.emit('POP_LAST_PROGRESS');
  });
  expect(container).toMatchSnapshot();
  act(() => {
    eventEmitter.emit('OPEN_MESSAGE', { level: MessageLevel.INFO });
  });
  expect(mockMessageApi.info).toHaveBeenCalledTimes(1);

  unmount();
  expect(eventEmitter.eventNames().length).toBe(0);
});

test('emphasizes support codes only in error and warning toasts and preserves dismissal options', () => {
  render(
    <AlertProgressContextProvider messageApi={mockMessageApi as any}>
      <Children />
    </AlertProgressContextProvider>,
  );

  const content = '#805 Timed out';
  const options = { duration: 10, key: 'select-device', onClose: jest.fn() };

  act(() => {
    eventEmitter.emit('OPEN_MESSAGE', { ...options, content, level: MessageLevel.ERROR });
    eventEmitter.emit('OPEN_MESSAGE', { ...options, content, level: MessageLevel.WARNING });
    eventEmitter.emit('OPEN_MESSAGE', { content, level: MessageLevel.SUCCESS });
  });
  for (const fn of [mockMessageApi.error, mockMessageApi.warning]) {
    const [toast] = fn.mock.calls.at(-1)!;
    const { container } = render(toast.content);

    expect(toast).toMatchObject(options);
    expect(container.querySelector('strong')).toHaveTextContent('#805');
    expect(container).toHaveTextContent(content);
  }
  expect(mockMessageApi.success).toHaveBeenLastCalledWith({ content, level: MessageLevel.SUCCESS });
});

test('marks only the generated No / Cancel / lone OK as the button Esc presses', () => {
  let stack: React.ContextType<typeof AlertProgressContext>['alertProgressStack'] = [];
  const Spy = () => {
    stack = React.use(AlertProgressContext).alertProgressStack;

    return null;
  };
  const { unmount } = render(
    <AlertProgressContextProvider messageApi={mockMessageApi as any}>
      <Spy />
    </AlertProgressContextProvider>,
  );
  const popUp = (args: Record<string, unknown>) =>
    act(() => void eventEmitter.emit('POP_UP', { message: '', ...args }));
  const dismissLabels = () =>
    stack.map((entry) => ('buttons' in entry ? entry.buttons?.filter((b) => b.isDismiss).map((b) => b.label) : []));

  popUp({ buttonType: AlertConstants.YES_NO });
  popUp({ buttonType: AlertConstants.CONFIRM_CANCEL });
  popUp({ buttonType: AlertConstants.RETRY_CANCEL });
  popUp({ buttonLabels: ['UPDATE'], buttonType: AlertConstants.CUSTOM_CANCEL });
  popUp({});
  // an action behind a custom label must not run because the alert was dismissed
  popUp({ buttonLabels: ['Abort'], callbacks: [jest.fn()] });
  popUp({ buttonLabels: ['Ask each time', 'Always send'], callbacks: [jest.fn(), jest.fn()] });
  popUp({ buttons: [{ label: 'Retry', onClick: jest.fn() }] });

  expect(dismissLabels()).toEqual([['No'], ['Cancel'], ['Cancel'], ['Cancel'], ['OK'], [], [], []]);
  unmount();
});

test('keeps a caption passed to a warning and falls back to the default one', () => {
  let stack: Array<{ caption?: string }> = [];
  const Spy = () => {
    stack = React.use(AlertProgressContext).alertProgressStack;

    return null;
  };
  const { unmount } = render(
    <AlertProgressContextProvider messageApi={mockMessageApi as any}>
      <Spy />
    </AlertProgressContextProvider>,
  );
  const popUp = (args: Record<string, unknown>) =>
    act(() => void eventEmitter.emit('POP_UP', { message: '', ...args }));

  popUp({ caption: 'Custom', type: AlertConstants.SHOW_POPUP_WARNING });
  popUp({ type: AlertConstants.SHOW_POPUP_WARNING });

  expect(stack.map(({ caption }) => caption)).toEqual(['Custom', 'WARNING']);
  unmount();
});

describe('hidden progress', () => {
  let stack: Array<Record<string, any>> = [];
  let contextValue: React.ContextType<typeof AlertProgressContext>;
  const Spy = () => {
    contextValue = React.use(AlertProgressContext);
    stack = contextValue.alertProgressStack;

    return null;
  };
  const renderProvider = (children: React.ReactNode = null) =>
    render(
      <AlertProgressContextProvider messageApi={mockMessageApi as any}>
        <Spy />
        {children}
      </AlertProgressContextProvider>,
    );
  const openProgress = (id: string, type: number = ProgressTypes.NONSTOP) =>
    act(() => void eventEmitter.emit('OPEN_PROGRESS', { caption: id, id, isProgress: true, type }));
  const progressExists = (id: string) => {
    const response = { result: false };

    eventEmitter.emit('CHECK_PROGRESS_EXIST', id, response);

    return response.result;
  };
  const anyAlertProgress = () => {
    const response = { result: false };

    eventEmitter.emit('CHECK_ANY_ALERT_PROGRESS', response);

    return response.result;
  };

  it('keeps a hidden item in the stack and still counts it as open', () => {
    const { unmount } = renderProvider();

    openProgress('preparing-export');
    act(() => progressCaller.hideById('preparing-export'));

    expect(stack).toHaveLength(1);
    expect(stack[0]).toMatchObject({ hidden: true, id: 'preparing-export' });
    // the Go guard (progressCaller.checkIdExist) and the background-task checks (hasAnyModal) stay blocked
    expect(progressExists('preparing-export')).toBe(true);
    expect(progressCaller.checkIdExist('preparing-export')).toBe(true);
    expect(anyAlertProgress()).toBe(true);
    unmount();
  });

  it('hides only the progress with that id', () => {
    const { unmount } = renderProvider();

    openProgress('a');
    openProgress('b');
    act(() => progressCaller.hideById('a'));

    expect(stack.map(({ hidden, id }) => [id, !!hidden])).toEqual([
      ['a', true],
      ['b', false],
    ]);
    unmount();
  });

  it('updates and removes a hidden item as before', () => {
    const { unmount } = renderProvider();

    openProgress('fw', ProgressTypes.STEPPING);
    act(() => progressCaller.hideById('fw'));
    act(() => progressCaller.update('fw', { percentage: 50 }));
    expect(stack[0]).toMatchObject({ hidden: true, percentage: 50 });

    act(() => progressCaller.popById('fw'));
    expect(stack).toHaveLength(0);
    expect(progressExists('fw')).toBe(false);
    expect(anyAlertProgress()).toBe(false);

    openProgress('last', ProgressTypes.STEPPING);
    act(() => progressCaller.hideById('last'));
    act(() => progressCaller.popLastProgress());
    expect(stack).toHaveLength(0);
    unmount();
  });

  it('removes an item by its own key, leaving later items alone', () => {
    const { unmount } = renderProvider();

    act(() => void eventEmitter.emit('POP_UP', { id: 'earlier-alert', message: 'm' }));
    openProgress('later-progress');
    act(() => progressCaller.hideById('later-progress'));

    const alertKey = stack[0].key;

    act(() => contextValue.popByKey(alertKey));
    expect(stack.map(({ id }) => id)).toEqual(['later-progress']);
    unmount();
  });

  it('renders nothing for a hidden item, and an alert it exposes closes itself, not the hidden item', () => {
    const { baseElement, getByRole, unmount } = renderProvider(<AlertsAndProgress />);
    const onOk = jest.fn();

    act(() => void eventEmitter.emit('POP_UP', { callbacks: onOk, id: 'earlier-alert', message: 'Earlier alert' }));
    openProgress('later-progress');
    expect(baseElement.querySelectorAll('.ant-modal')).toHaveLength(2);

    act(() => progressCaller.hideById('later-progress'));
    expect(baseElement.querySelectorAll('.ant-modal')).toHaveLength(1);
    expect(baseElement).toHaveTextContent('Earlier alert');
    expect(baseElement).not.toHaveTextContent('later-progress');

    act(() => void fireEvent.click(getByRole('button', { name: 'OK' })));
    expect(onOk).toHaveBeenCalledTimes(1);
    expect(stack.map(({ id }) => id)).toEqual(['later-progress']);
    expect(progressExists('later-progress')).toBe(true);
    unmount();
  });
});

describe('focus return', () => {
  const makeOpener = (focusVisible: boolean) => {
    const button = document.createElement('button');

    button.textContent = 'About';
    document.body.appendChild(button);
    jest.spyOn(button, 'matches').mockImplementation((selector) => selector === ':focus-visible' && focusVisible);
    button.focus();

    return button;
  };
  const renderWithDialogs = () =>
    render(
      <AlertProgressContextProvider messageApi={mockMessageApi as any}>
        <AlertsAndProgress />
      </AlertProgressContextProvider>,
    );

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('returns focus to a keyboard opener when an alert closes, without activating it', () => {
    const opener = makeOpener(true);
    const onClick = jest.fn();

    opener.addEventListener('click', onClick);

    const { getByRole, unmount } = renderWithDialogs();

    act(() => void eventEmitter.emit('POP_UP', { id: 'about', message: 'Beam Studio' }));
    // the alert holds focus, as antd's Modal gives it on open
    getByRole('button', { name: 'OK' }).focus();
    act(() => void fireEvent.click(getByRole('button', { name: 'OK' })));

    expect(document.activeElement).toBe(opener);
    expect(onClick).not.toHaveBeenCalled();
    unmount();
  });

  it('leaves focus alone for a mouse user', () => {
    makeOpener(false);

    const { getByRole, unmount } = renderWithDialogs();

    act(() => void eventEmitter.emit('POP_UP', { id: 'about', message: 'Beam Studio' }));
    getByRole('button', { name: 'OK' }).focus();
    act(() => void fireEvent.click(getByRole('button', { name: 'OK' })));

    expect(document.activeElement).toBe(document.body);
    unmount();
  });

  it('returns focus when a progress closes by popById, and when the user hides it', () => {
    const opener = makeOpener(true);
    const { baseElement, unmount } = renderWithDialogs();

    act(() =>
      eventEmitter.emit('OPEN_PROGRESS', {
        caption: 'Working',
        id: 'p1',
        isProgress: true,
        type: ProgressTypes.NONSTOP,
      }),
    );
    (baseElement.querySelector('.ant-modal [tabindex]') as HTMLElement).focus();
    expect(document.activeElement).not.toBe(opener);
    act(() => progressCaller.popById('p1'));
    expect(document.activeElement).toBe(opener);

    act(() =>
      eventEmitter.emit('OPEN_PROGRESS', {
        caption: 'Working',
        id: 'p2',
        isProgress: true,
        type: ProgressTypes.NONSTOP,
      }),
    );
    (baseElement.querySelector('.ant-modal [tabindex]') as HTMLElement).focus();
    expect(document.activeElement).not.toBe(opener);
    act(() => progressCaller.hideById('p2'));
    expect(document.activeElement).toBe(opener);
    // the hidden progress is still pending; ending it later moves nothing
    opener.blur();
    act(() => progressCaller.popById('p2'));
    expect(document.activeElement).toBe(document.body);
    unmount();
  });
});

it('acknowledges every progress opened in a single React batch exactly once', () => {
  render(
    <AlertProgressContextProvider messageApi={mockMessageApi as any}>
      <Children />
    </AlertProgressContextProvider>,
  );

  const opened = jest.fn();

  act(() => {
    for (const file of ['A.svg', 'B.svg']) {
      eventEmitter.emit('OPEN_PROGRESS', { id: 'loading_image' }, () => opened(file));
    }
  });
  act(() => progressCaller.popById('loading_image'));
  expect(opened.mock.calls).toEqual([['A.svg'], ['B.svg']]);
});
