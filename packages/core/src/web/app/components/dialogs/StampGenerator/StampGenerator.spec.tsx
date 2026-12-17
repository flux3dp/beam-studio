import React from 'react';

import { fireEvent, render, screen } from '@testing-library/react';

const mockStore = {
  defaults: { text: 'Jacky' },
  resetState: jest.fn(),
  state: { text: 'Jacky' },
};

const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({ popUp: (...args: unknown[]) => mockPopUp(...args) }));
jest.mock('@core/app/widgets/DraggableModal', () => ({ footer }: { footer: React.ReactNode }) => <div>{footer}</div>);
jest.mock('./components/OptionsPanel', () => () => null);
jest.mock('./components/Preview', () => () => null);
jest.mock('./components/TemplatePicker', () => () => null);
jest.mock('./components/ScrollableTabs', () => () => null);
jest.mock('./components/CategoryIcon', () => () => null);
jest.mock('./exportToCanvas', () => ({}));
jest.mock('./templates', () => ({ getVisibleTemplates: () => [] }));
jest.mock('./useStampStore', () => (selector: (state: unknown) => unknown) => selector(mockStore));

import StampGenerator from './StampGenerator';

test('resets custom lettering only after confirmation', () => {
  const { rerender } = render(<StampGenerator onClose={jest.fn()} />);
  const reset = screen.getByRole('button', { name: 'Reset to default' });

  expect(reset).toBeDisabled();
  mockStore.state = { text: 'ALICE' };
  rerender(<StampGenerator onClose={jest.fn()} />);
  fireEvent.click(reset);
  expect(mockStore.resetState).not.toHaveBeenCalled();

  const [{ buttons }] = mockPopUp.mock.calls[0];

  buttons[0].onClick();
  expect(mockStore.resetState).not.toHaveBeenCalled();
  fireEvent.click(reset);
  mockPopUp.mock.calls[1][0].buttons[1].onClick();
  expect(mockStore.resetState).toHaveBeenCalledTimes(1);
});
