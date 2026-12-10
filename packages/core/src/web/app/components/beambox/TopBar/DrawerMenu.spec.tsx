import React from 'react';

import { fireEvent, render, waitFor } from '@testing-library/react';

jest.mock('@core/helpers/is-web', () => () => true);
jest.mock('@core/implementations/browser', () => ({ open: jest.fn() }));
jest.mock('./useMenuData', () => () => []);

import DrawerMenu from './DrawerMenu';

describe('test DrawerMenu', () => {
  test('trigger and close buttons are named', async () => {
    const { getByRole, getByTestId } = render(<DrawerMenu />);
    const trigger = getByRole('button', { name: 'Main menu' });

    expect(trigger).toBe(getByTestId('drawer-menu-trigger'));
    expect(trigger.querySelector('img')).toHaveAttribute('alt', '');

    fireEvent.click(trigger);

    const closeButton = await waitFor(() => getByRole('button', { name: 'Close' }));

    expect(document.querySelector('.ant-drawer-open')).toBeInTheDocument();

    fireEvent.click(closeButton);
    await waitFor(() => expect(document.querySelector('.ant-drawer-open')).not.toBeInTheDocument());
  });
});
