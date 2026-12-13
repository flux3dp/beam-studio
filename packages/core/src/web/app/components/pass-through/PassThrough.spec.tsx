import React from 'react';

import { render } from '@testing-library/react';

jest.mock('@core/app/stores/screenStore', () => ({ useIsMobile: () => false }));
jest.mock('@core/app/widgets/FullWindowPanel/FullWindowPanel', () => ({ renderContents }: any) => (
  <div>{renderContents()}</div>
));
jest.mock('@core/app/widgets/FullWindowPanel/Sider', () => ({ children }: any) => <div>{children}</div>);
jest.mock('@core/app/widgets/FullWindowPanel/Header', () => ({ title }: any) => <h1>{title}</h1>);
jest.mock('@core/app/widgets/FullWindowPanel/BackButton', () => ({ children }: any) => <button>{children}</button>);
jest.mock('@core/app/widgets/FullWindowPanel/Footer', () => ({ children }: any) => (
  <div data-testid="footer">{children}</div>
));
jest.mock('./Canvas', () => () => <div />);
jest.mock('./Controls', () => () => <div />);
jest.mock('./PassThroughContext', () => {
  const { createContext } = jest.requireActual('react');

  return { PassThroughContext: createContext({ handleExport: jest.fn() }) };
});

import PassThrough from './PassThrough';

describe('PassThrough', () => {
  test('explains the split above the primary button', () => {
    const { getByRole, getByTestId, getByText } = render(<PassThrough onClose={jest.fn()} />);

    expect(getByText('Passthrough')).toBeInTheDocument();

    const hint = getByText('Design layers are split by section on the canvas. Undo restores the original layers.');
    const button = getByRole('button', { name: 'Split into Sections' });

    expect(getByTestId('footer')).toContainElement(hint);
    expect(button).toHaveAttribute('aria-describedby', hint.id);

    expect(hint.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
