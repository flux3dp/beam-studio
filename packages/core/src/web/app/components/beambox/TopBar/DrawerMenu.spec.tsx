import React from 'react';

import { fireEvent, render } from '@testing-library/react';

jest.mock('./useMenuData', () => () => []);

import DrawerMenu from './DrawerMenu';

describe('DrawerMenu', () => {
  test('the trigger is named Main menu and reports whether the drawer is open', () => {
    const { getByRole } = render(<DrawerMenu />);
    const trigger = getByRole('button', { name: 'Main menu' });

    expect(trigger).toHaveAttribute('aria-haspopup', 'dialog');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
  });
});
