import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import i18n from '@core/helpers/i18n';

const mockExitSetup = jest.fn();
const mockIsFirstRun = jest.fn();

jest.mock('@core/app/pages/InitializeMachine/utils/exitSetup', () => ({
  exitSetup: (...args: any[]) => mockExitSetup(...args),
  isFirstRun: () => mockIsFirstRun(),
}));

import type { EditorSetupFlow } from '../flow/SetupFlowContext';
import { SetupFlowContext } from '../flow/SetupFlowContext';

import SetupPageLayout from './SetupPageLayout';

describe('test SetupPageLayout', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsFirstRun.mockReturnValue(true);
  });

  test('renders only the content and its buttons by default', () => {
    const onClick = jest.fn();
    const { container, getByText, queryByText } = render(
      <SetupPageLayout buttons={[{ label: 'Next', onClick, primary: true }]}>
        <h1>Title</h1>
      </SetupPageLayout>,
    );

    expect(container).toMatchSnapshot();
    expect(queryByText('Back')).not.toBeInTheDocument();
    expect(queryByText('Set Up Later')).not.toBeInTheDocument();
    expect(container.querySelector('ol')).not.toBeInTheDocument();

    fireEvent.click(getByText('Next'));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  test('renders the step indicator, Back and the way out when asked', () => {
    const onBack = jest.fn();
    const { container, getByText } = render(
      <SetupPageLayout
        buttons={[{ label: 'Next', onClick: jest.fn(), primary: true }]}
        onBack={onBack}
        showExit
        step="connect"
      >
        <h1>Title</h1>
      </SetupPageLayout>,
    );

    expect(container).toMatchSnapshot();
    expect(container.querySelector('[aria-current="step"]')).toHaveTextContent('Connect');

    fireEvent.click(getByText('Back'));
    expect(onBack).toHaveBeenCalledTimes(1);

    fireEvent.click(getByText('Set Up Later'));
    expect(mockExitSetup).toHaveBeenCalledTimes(1);
  });

  test('lists the Promark stage only when the machine has one', () => {
    const getSteps = (container: HTMLElement) =>
      Array.from(container.querySelectorAll('ol > li')).map((step) => step.textContent);
    const { container, rerender } = render(
      <SetupPageLayout step="connect">
        <h1>Title</h1>
      </SetupPageLayout>,
    );

    // A finished stage shows a tick instead of its number
    expect(getSteps(container)).toEqual(['Select Machine', '2Connect', '3Done']);

    rerender(
      <SetupPageLayout hasPromarkStep step="connect">
        <h1>Title</h1>
      </SetupPageLayout>,
    );
    expect(getSteps(container)).toEqual(['Select Machine', '2Connect', '3Promark Settings', '4Done']);
    expect(container.querySelector('[aria-current="step"]')).toHaveTextContent('Connect');

    // Being on that stage is enough to list it
    rerender(
      <SetupPageLayout step="promark">
        <h1>Title</h1>
      </SetupPageLayout>,
    );
    expect(getSteps(container)).toEqual(['Select Machine', 'Connect', '3Promark Settings', '4Done']);
    expect(container.querySelector('[aria-current="step"]')).toHaveTextContent('Promark Settings');
  });

  describe('as a dialog over another page', () => {
    const renderDialog = (onClose = jest.fn()) => {
      const opener = document.createElement('button');

      document.body.appendChild(opener);
      opener.focus();

      const view = render(
        <SetupPageLayout
          buttons={[{ label: 'Next', onClick: jest.fn(), primary: true }]}
          dialogLabel="Guide"
          isDialog
          onBack={jest.fn()}
          onClose={onClose}
        >
          <div>Step</div>
        </SetupPageLayout>,
      );

      return { ...view, onClose, opener };
    };

    afterEach(() => {
      document.body.innerHTML = '';
    });

    test('is a named modal dialog that takes focus', () => {
      const { getByRole } = renderDialog();
      const dialog = getByRole('dialog', { name: 'Guide' });

      expect(dialog).toHaveAttribute('aria-modal', 'true');
      expect(dialog).toHaveFocus();
    });

    test('closes on Escape', () => {
      const { getByRole, onClose } = renderDialog();

      fireEvent.keyDown(getByRole('dialog'), { key: 'Escape' });
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    test('keeps Tab inside', () => {
      const { getByRole, getByText } = renderDialog();
      const dialog = getByRole('dialog');
      const back = getByText('Back');
      const next = getByText('Next');

      fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: true });
      expect(next).toHaveFocus();

      fireEvent.keyDown(next, { key: 'Tab' });
      expect(back).toHaveFocus();

      fireEvent.keyDown(back, { key: 'Tab', shiftKey: true });
      expect(next).toHaveFocus();
    });

    test('still answers Escape and Tab after focus dropped out to the document', () => {
      const { getByText, onClose } = renderDialog();

      (document.activeElement as HTMLElement).blur();
      expect(document.body).toHaveFocus();

      fireEvent.keyDown(document.body, { key: 'Tab' });
      expect(getByText('Back')).toHaveFocus();

      (document.activeElement as HTMLElement).blur();
      fireEvent.keyDown(document.body, { key: 'Tab', shiftKey: true });
      expect(getByText('Next')).toHaveFocus();

      (document.activeElement as HTMLElement).blur();
      fireEvent.keyDown(document.body, { key: 'Escape' });
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    test('leaves keys alone while something outside it has focus', () => {
      const { onClose, opener } = renderDialog();

      opener.focus();
      fireEvent.keyDown(opener, { key: 'Escape' });
      expect(onClose).not.toHaveBeenCalled();
    });

    test('hands focus back to what opened it', () => {
      const { opener, unmount } = renderDialog();

      expect(opener).not.toHaveFocus();
      unmount();
      expect(opener).toHaveFocus();
    });
  });

  test('is not a dialog otherwise', () => {
    const { queryByRole } = render(
      <SetupPageLayout>
        <h1>Title</h1>
      </SetupPageLayout>,
    );

    expect(queryByRole('dialog')).not.toBeInTheDocument();
  });

  test('names the way out Cancel once first run is over', () => {
    mockIsFirstRun.mockReturnValue(false);

    const { getByText, queryByText } = render(
      <SetupPageLayout showExit>
        <h1>Title</h1>
      </SetupPageLayout>,
    );

    expect(queryByText('Set Up Later')).not.toBeInTheDocument();
    expect(getByText('Cancel')).toBeInTheDocument();
  });

  test('keeps focus on the main button when its label changes or it gains a neighbour', () => {
    const renderWith = (...labels: string[]) => (
      <SetupPageLayout buttons={labels.map((label) => ({ label, onClick: jest.fn() }))}>
        <h1>Title</h1>
      </SetupPageLayout>
    );
    const { getByText, rerender } = render(renderWith('Test Connection'));

    getByText('Test Connection').focus();
    rerender(renderWith('Stop Test'));
    expect(getByText('Stop Test')).toHaveFocus();

    rerender(renderWith('Contact Us', 'Done'));
    expect(getByText('Done')).toHaveFocus();
  });

  test('does not run a disabled button', () => {
    const onClick = jest.fn();
    const { getByText } = render(
      <SetupPageLayout buttons={[{ disabled: true, label: 'Next', onClick }]}>
        <h1>Title</h1>
      </SetupPageLayout>,
    );

    expect(getByText('Next')).toBeDisabled();
    fireEvent.click(getByText('Next'));
    expect(onClick).not.toHaveBeenCalled();
  });

  test('moves focus to the page heading', () => {
    const { getByText } = render(
      <SetupPageLayout>
        <h1>Title</h1>
      </SetupPageLayout>,
    );

    expect(getByText('Title')).toHaveFocus();
  });

  test('leaves focus alone when the page placed it itself', () => {
    const { getByRole } = render(
      <SetupPageLayout>
        <h1>Title</h1>
        <input autoFocus />
      </SetupPageLayout>,
    );

    expect(getByRole('textbox')).toHaveFocus();
  });

  test('a header row and a custom back label are opt-in', () => {
    const onBack = jest.fn();
    const { container, getByText, queryByText } = render(
      <SetupPageLayout backLabel="Close" headerRow={<span>Step 1 / 6</span>} onBack={onBack}>
        <h1>Title</h1>
      </SetupPageLayout>,
    );

    expect(getByText('Step 1 / 6')).toBeInTheDocument();
    expect(queryByText('Back')).not.toBeInTheDocument();
    // no arrow next to a label that is not "Back"
    expect(container.querySelector('.anticon-left')).not.toBeInTheDocument();

    fireEvent.click(getByText('Close'));
    expect(onBack).toHaveBeenCalledTimes(1);
  });
  describe('as a step of the setup dialog over the editor', () => {
    const flow = {
      cancel: jest.fn(),
      continueInRoutedSetup: jest.fn(),
      navigate: jest.fn(),
      review: jest.fn(),
      search: '',
      setTypedIp: jest.fn(),
      typedIp: '',
    } satisfies EditorSetupFlow;

    const renderStep = () => {
      const opener = document.createElement('button');

      document.body.appendChild(opener);
      opener.focus();

      const result = render(
        <SetupFlowContext value={flow}>
          <SetupPageLayout buttons={[{ label: 'Next', onClick: jest.fn(), primary: true }]} showExit step="machine">
            <h1>Title</h1>
          </SetupPageLayout>
        </SetupFlowContext>,
      );

      return { ...result, opener };
    };

    test('is the named modal dialog, bounded, without the window bar of the full page', () => {
      const { container, getByRole } = renderStep();
      // named after the menu command that opened it
      const dialog = getByRole('dialog', { name: i18n.lang.topbar.menu.add_new_machine });

      expect(dialog).toHaveAttribute('aria-modal', 'true');
      expect(dialog).toHaveClass('bounded');
      expect(container.querySelector('.container .container')).not.toBeInTheDocument();
    });

    test('Cancel, even on first run, and Escape close it instead of leaving setup', () => {
      mockIsFirstRun.mockReturnValue(true);

      const { getByRole, getByText, queryByText } = renderStep();

      expect(queryByText('Set Up Later')).not.toBeInTheDocument();
      fireEvent.click(getByText('Cancel'));
      fireEvent.keyDown(getByRole('dialog'), { key: 'Escape' });
      expect(flow.cancel).toHaveBeenCalledTimes(2);
      expect(mockExitSetup).not.toHaveBeenCalled();
    });

    test('starts at the step heading and leaves handing focus back to the dialog that holds the steps', () => {
      const { getByRole, opener, unmount } = renderStep();

      expect(document.activeElement).toBe(getByRole('heading', { name: 'Title' }));
      unmount();
      // the next step takes focus, or the dialog returns it once it closes: not each step in between
      expect(document.activeElement).not.toBe(opener);
      opener.remove();
    });
  });
});
