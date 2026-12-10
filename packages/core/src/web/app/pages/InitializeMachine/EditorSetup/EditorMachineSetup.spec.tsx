import React from 'react';

import { act, fireEvent, render } from '@testing-library/react';

import type { IDeviceInfo } from '@core/interfaces/IDevice';

const mockExitScope = jest.fn();
const mockEnterScope = jest.fn(() => mockExitScope);

jest.mock('@core/helpers/shortcuts', () => ({ enterScope: () => mockEnterScope() }));

const mockOpenRoutedSetup = jest.fn();

jest.mock('./openMachineSetup', () => ({
  openRoutedSetup: (...args: unknown[]) => mockOpenRoutedSetup(...args),
}));

/**
 * Stand-ins for the setup pages: each shows what it was given and moves on by hash, the way the real
 * pages do (their own specs cover their content).
 */
const mockPage = (name: string, links: Record<string, string>) => () => {
  const { useEditorSetupFlow, useSetupNavigate } = jest.requireActual('../flow/SetupFlowContext');
  const { useSearchParams } = jest.requireActual('react-router');
  const navigate = useSetupNavigate();
  const flow = useEditorSetupFlow();
  const [searchParams] = useSearchParams();

  return (
    <div>
      <h1>{name}</h1>
      <span data-testid="search">{flow.search}</span>
      <span data-testid="router-model">{searchParams.get('model')}</span>
      <span data-testid="typed-ip">{flow.typedIp}</span>
      {Object.entries(links).map(([label, hash]) => (
        <button key={label} onClick={() => navigate(hash)} type="button">
          {label}
        </button>
      ))}
      <button onClick={() => flow.setTypedIp('192.168.1.34')} type="button">
        type
      </button>
      <button onClick={() => flow.review(mockDevice)} type="button">
        verified
      </button>
      <button onClick={() => flow.continueInRoutedSetup('#/initialize/connect/connect-usb?model=fpm1')} type="button">
        promark
      </button>
      <button onClick={flow.cancel} type="button">
        cancel
      </button>
    </div>
  );
};

const mockDevice = { ipaddr: '192.168.1.34', model: 'fbb2', name: 'Classroom B', uuid: 'uuid-b' } as IDeviceInfo;

jest.mock('../SelectMachineModel', () =>
  mockPage('chooser', { 'pick beambox ii': '#/initialize/connect/select-connection-type?model=fbb2' }),
);
jest.mock('../SelectConnectionType', () =>
  mockPage('connection types', {
    back: '#/initialize/connect/select-machine-model',
    'wi-fi': '#/initialize/connect/connect-wi-fi?model=fbb2',
  }),
);
jest.mock('../ConnectWiFi', () =>
  mockPage('wi-fi guide', {
    back: '#/initialize/connect/select-connection-type?model=fbb2',
    next: '#/initialize/connect/connect-machine-ip?model=fbb2&via=wi-fi&wired=0',
  }),
);
jest.mock('../ConnectWired', () => mockPage('wired guide', {}));
jest.mock('../ConnectEthernet', () => mockPage('ethernet guide', {}));
jest.mock('../ConnectUsb', () => mockPage('usb guide', {}));
jest.mock('../ConnectMachineIp', () => mockPage('test', { back: '#/initialize/connect/connect-wi-fi?model=fbb2' }));

const mockReviewProps = jest.fn();

jest.mock('./ReviewMachine', () => (props: any) => {
  const flow = jest.requireActual('../flow/SetupFlowContext').useEditorSetupFlow();

  mockReviewProps(props);

  return (
    <div>
      <button onClick={flow.cancel} type="button">
        review cancel
      </button>
      <h1>review {props.device.name}</h1>
      <button onClick={props.onBack} type="button">
        review back
      </button>
      <button onClick={() => props.onCommitChange(true)} type="button">
        start switching
      </button>
      <button onClick={props.onDone} type="button">
        used
      </button>
    </div>
  );
});

import { useInitializeMachineStore } from '../store';

import EditorMachineSetup from './EditorMachineSetup';

const heading = (container: HTMLElement) => container.querySelector('h1')?.textContent;

describe('EditorMachineSetup', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    window.location.hash = '#/studio/beambox';
    window.history.replaceState(null, '');
  });

  test('walks the setup steps inside the dialog, leaving the page where it is', () => {
    const onClose = jest.fn();
    const { container, getByTestId, getByText } = render(<EditorMachineSetup onClose={onClose} />);

    expect(container.querySelector('[data-editor-machine-setup]')).toBeInTheDocument();
    expect(heading(container)).toBe('chooser');

    fireEvent.click(getByText('pick beambox ii'));
    expect(heading(container)).toBe('connection types');
    // the step's parameters, for the pages reading the router and for those reading the flow
    expect(getByTestId('search')).toHaveTextContent('model=fbb2');
    expect(getByTestId('router-model')).toHaveTextContent('fbb2');

    fireEvent.click(getByText('wi-fi'));
    fireEvent.click(getByText('next'));
    expect(heading(container)).toBe('test');
    expect(window.location.hash).toBe('#/studio/beambox');
    expect(onClose).not.toHaveBeenCalled();
  });

  test('Back returns to the step actually seen before, and a typed address survives it', () => {
    const { container, getByTestId, getByText } = render(<EditorMachineSetup onClose={jest.fn()} />);

    fireEvent.click(getByText('pick beambox ii'));
    fireEvent.click(getByText('wi-fi'));
    fireEvent.click(getByText('next'));
    fireEvent.click(getByText('type'));
    fireEvent.click(getByText('back'));
    expect(heading(container)).toBe('wi-fi guide');

    fireEvent.click(getByText('next'));
    expect(getByTestId('typed-ip')).toHaveTextContent('192.168.1.34');

    fireEvent.click(getByText('back'));
    fireEvent.click(getByText('back'));
    fireEvent.click(getByText('back'));
    expect(heading(container)).toBe('chooser');
  });

  test('a verified machine is reviewed; its Back returns to the test, and using it closes the dialog', () => {
    const onClose = jest.fn();
    const { container, getByText } = render(<EditorMachineSetup onClose={onClose} />);

    fireEvent.click(getByText('verified'));
    expect(heading(container)).toBe('review Classroom B');
    expect(mockReviewProps).toHaveBeenLastCalledWith(expect.objectContaining({ device: mockDevice }));

    fireEvent.click(getByText('review back'));
    expect(heading(container)).toBe('chooser');

    fireEvent.click(getByText('verified'));
    fireEvent.click(getByText('used'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('Cancel closes it, except while the switch to the machine is under way', () => {
    const onClose = jest.fn();
    const { getByText } = render(<EditorMachineSetup onClose={onClose} />);

    fireEvent.click(getByText('cancel'));
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(getByText('verified'));
    fireEvent.click(getByText('start switching'));
    // Escape and Cancel of every step reach the flow's cancel
    fireEvent.click(getByText('review cancel'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test("the editor's shortcuts are off while it is open", () => {
    const { unmount } = render(<EditorMachineSetup onClose={jest.fn()} />);

    expect(mockEnterScope).toHaveBeenCalledTimes(1);
    expect(mockExitScope).not.toHaveBeenCalled();
    unmount();
    expect(mockExitScope).toHaveBeenCalledTimes(1);
  });

  test("the browser's Back goes back a step, and from the first one closes it, staying in the editor", () => {
    const onClose = jest.fn();
    const { container, getByText } = render(<EditorMachineSetup onClose={onClose} />);
    const pressBack = () =>
      act(() => {
        window.history.replaceState(null, '');
        window.dispatchEvent(new PopStateEvent('popstate'));
      });

    expect(window.history.state).toEqual({ editorMachineSetup: true });

    fireEvent.click(getByText('pick beambox ii'));
    pressBack();
    expect(heading(container)).toBe('chooser');
    // ready for the next Back
    expect(window.history.state).toEqual({ editorMachineSetup: true });
    expect(onClose).not.toHaveBeenCalled();

    pressBack();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(window.location.hash).toBe('#/studio/beambox');
  });

  test('closing takes its history entry away again', () => {
    const back = jest.spyOn(window.history, 'back').mockImplementation(() => {});
    const { unmount } = render(<EditorMachineSetup onClose={jest.fn()} />);

    unmount();
    expect(back).toHaveBeenCalledTimes(1);
    back.mockRestore();
  });

  test('a change of page beneath closes it', () => {
    const onClose = jest.fn();

    render(<EditorMachineSetup onClose={onClose} />);
    act(() => {
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('a Promark continues in the full-page setup, which asks about unsaved changes itself', () => {
    const back = jest.spyOn(window.history, 'back').mockImplementation(() => {});
    const onClose = jest.fn();
    const { getByText, unmount } = render(<EditorMachineSetup onClose={onClose} />);

    fireEvent.click(getByText('promark'));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(mockOpenRoutedSetup).toHaveBeenCalledWith('#/initialize/connect/connect-usb?model=fpm1');
    // the dialog's history entry is the editor's again, so going back from setup lands in the editor
    expect(window.history.state).toEqual({});
    unmount();
    expect(back).not.toHaveBeenCalled();
    back.mockRestore();
  });

  test('forgets the machine picked from the found list when it closes', () => {
    useInitializeMachineStore.getState().set('pickedDevice', { ipaddr: '192.168.1.34', uuid: 'uuid-b' });

    const { unmount } = render(<EditorMachineSetup onClose={jest.fn()} />);

    unmount();
    expect(useInitializeMachineStore.getState().pickedDevice).toBeNull();
  });
});
