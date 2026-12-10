import React, { act, use } from 'react';

import { render } from '@testing-library/react';

import { DialogContext, DialogContextProvider, eventEmitter } from './DialogContext';

const Children = () => {
  const { dialogComponents } = use(DialogContext);

  return (
    <>
      {dialogComponents.map(({ component, id }) => (
        <div id={id} key={id}>
          {component}
        </div>
      ))}
    </>
  );
};

describe('should render correctly', () => {
  beforeEach(() => {
    jest.resetAllMocks();
  });

  test('desktop version', () => {
    const { container, unmount } = render(
      <DialogContextProvider>
        <Children />
      </DialogContextProvider>,
    );

    expect(container).toMatchSnapshot();
    expect(eventEmitter.eventNames().length).toBe(5);

    act(() => {
      eventEmitter.emit('ADD_DIALOG_COMPONENT', '12345', <div>Hello World</div>);
      eventEmitter.emit('ADD_DIALOG_COMPONENT', '67890', <span>Hello Flux</span>);
      eventEmitter.emit('ADD_DIALOG_COMPONENT', 'flux-id-login', <span>Flux Login</span>);
    });
    expect(container).toMatchSnapshot();

    const response = {
      isIdExist: false,
    };

    eventEmitter.emit('CHECK_ID_EXIST', '12345', response);
    expect(response.isIdExist).toBeTruthy();
    eventEmitter.emit('CHECK_ID_EXIST', '123456', response);
    expect(response.isIdExist).toBeFalsy();
    act(() => eventEmitter.emit('POP_DIALOG_BY_ID', '67890'));
    expect(container).toMatchSnapshot();
    act(() => eventEmitter.emit('CLEAR_ALL_DIALOG_COMPONENTS'));
    expect(container).toMatchSnapshot();

    unmount();
    expect(eventEmitter.eventNames().length).toBe(0);
  });
});

describe('focus return', () => {
  const renderProvider = () =>
    render(
      <DialogContextProvider>
        <Children />
      </DialogContextProvider>,
    );
  const makeOpener = (focusVisible: boolean) => {
    const button = document.createElement('button');

    button.textContent = 'Document Settings';
    document.body.appendChild(button);
    jest.spyOn(button, 'matches').mockImplementation((selector) => selector === ':focus-visible' && focusVisible);
    button.focus();

    return button;
  };
  const clickSpy = jest.fn();

  afterEach(() => {
    document.body.innerHTML = '';
    clickSpy.mockReset();
  });

  it('puts focus back on the control a keyboard user opened the dialog from, without activating it', () => {
    const { unmount } = renderProvider();
    const opener = makeOpener(true);

    opener.addEventListener('click', clickSpy);
    act(() => void eventEmitter.emit('ADD_DIALOG_COMPONENT', 'doc-settings', <button type="button">Inside</button>));
    // the dialog took focus, then unmounts with it
    (document.querySelector('#doc-settings button') as HTMLElement).focus();
    act(() => void eventEmitter.emit('POP_DIALOG_BY_ID', 'doc-settings'));

    expect(document.activeElement).toBe(opener);
    expect(clickSpy).not.toHaveBeenCalled();
    unmount();
  });

  it('leaves focus alone for a mouse user', () => {
    const { unmount } = renderProvider();

    makeOpener(false);
    act(() => void eventEmitter.emit('ADD_DIALOG_COMPONENT', 'doc-settings', <button type="button">Inside</button>));
    (document.querySelector('#doc-settings button') as HTMLElement).focus();
    act(() => void eventEmitter.emit('POP_DIALOG_BY_ID', 'doc-settings'));

    expect(document.activeElement).toBe(document.body);
    unmount();
  });

  it('does not take focus from something that already holds it, such as the next dialog', () => {
    const { unmount } = renderProvider();

    makeOpener(true);
    act(() => void eventEmitter.emit('ADD_DIALOG_COMPONENT', 'first', <button type="button">First</button>));

    const elsewhere = document.createElement('input');

    document.body.appendChild(elsewhere);
    elsewhere.focus();
    act(() => void eventEmitter.emit('POP_DIALOG_BY_ID', 'first'));

    expect(document.activeElement).toBe(elsewhere);
    unmount();
  });

  it('does not throw when the opener is gone, and clearing all restores nothing', () => {
    const { unmount } = renderProvider();
    const opener = makeOpener(true);

    act(() => void eventEmitter.emit('ADD_DIALOG_COMPONENT', 'a', <button type="button">A</button>));
    opener.remove();
    expect(() => act(() => void eventEmitter.emit('POP_DIALOG_BY_ID', 'a'))).not.toThrow();
    expect(document.activeElement).toBe(document.body);

    const opener2 = makeOpener(true);

    act(() => void eventEmitter.emit('ADD_DIALOG_COMPONENT', 'b', <button type="button">B</button>));
    (document.querySelector('#b button') as HTMLElement).focus();
    act(() => void eventEmitter.emit('CLEAR_ALL_DIALOG_COMPONENTS'));
    expect(document.activeElement).not.toBe(opener2);
    unmount();
  });
});
