import React from 'react';

import { fireEvent, render } from '@testing-library/react';

const mockOpen = jest.fn();

jest.mock('@core/implementations/browser', () => ({ open: (...args: unknown[]) => mockOpen(...args) }));
jest.mock('@core/helpers/is-flux-plus-active', () => true);

import FreeFileQuota from './FreeFileQuota';

describe('test FreeFileQuota', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should say how many of the free files are used', () => {
    const { container, getByText } = render(<FreeFileQuota used={3} />);

    expect(getByText('3 of 5 free files used')).toBeInTheDocument();
    expect(container.querySelector('.full')).not.toBeInTheDocument();
  });

  it('should warn when the allowance is used up and lead to the upgrade', () => {
    const { container, getByText } = render(<FreeFileQuota used={5} />);

    expect(container.querySelector('.full')).toHaveTextContent('5 of 5 free files used');
    fireEvent.click(getByText('Upgrade'));
    expect(mockOpen).toHaveBeenCalledTimes(1);
  });

  it('should not invent a number while the list is unknown', () => {
    const { getByText } = render(<FreeFileQuota used={undefined} />);

    expect(getByText('– of 5 free files used')).toBeInTheDocument();
  });
});
