import React from 'react';

import { act, fireEvent, render } from '@testing-library/react';

import type { ITutorialDialog } from '@core/interfaces/ITutorial';

import Tutorial from './Tutorial';

jest.mock('@core/app/actions/alert-caller', () => ({
  popUp: jest.fn(),
}));

jest.mock('@core/app/components/beambox/RightPanel/contexts/RightPanelController', () => ({
  setPanelType: jest.fn(),
}));

jest.mock('@core/app/svgedit/selection', () => ({
  clearSelection: jest.fn(),
  selectOnly: jest.fn(),
}));

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: jest.fn(),
}));

jest.mock('@core/app/widgets/Dialog-Box', () => ({ content }: { content: React.ReactNode }) => <div>{content}</div>);

const steps: ITutorialDialog[] = [
  { dialogBoxStyles: { position: { left: 0, top: 0 } }, text: 'Step one' },
  { dialogBoxStyles: { position: { left: 0, top: 0 } }, text: 'Step two' },
];

describe('test Tutorial', () => {
  it('should label the last step Done and close when it is clicked', async () => {
    const onClose = jest.fn();
    const { getByText, queryByText } = render(
      <Tutorial dialogStylesAndContents={steps} end_alert="end" hasNextButton onClose={onClose} />,
    );

    expect(getByText('Next')).toBeInTheDocument();
    expect(queryByText('Done')).not.toBeInTheDocument();

    await act(async () => fireEvent.click(getByText('Next')));
    expect(getByText(/Step two/)).toBeInTheDocument();
    expect(getByText('Done')).toBeInTheDocument();
    expect(queryByText('Next')).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();

    await act(async () => fireEvent.click(getByText('Done')));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('should show no button when hasNextButton is false', () => {
    const { queryByText } = render(
      <Tutorial dialogStylesAndContents={steps} end_alert="end" hasNextButton={false} onClose={jest.fn()} />,
    );

    expect(queryByText('Next')).not.toBeInTheDocument();
    expect(queryByText('Done')).not.toBeInTheDocument();
  });

  it('should use Done as the OK text of the last step without a dialog box', () => {
    const { getByText } = render(
      <Tutorial dialogStylesAndContents={[{ text: 'Only step' }]} end_alert="end" hasNextButton onClose={jest.fn()} />,
    );

    expect(getByText('Done')).toBeInTheDocument();
  });
});
