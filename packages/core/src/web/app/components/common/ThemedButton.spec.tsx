import React from 'react';

import { render, screen } from '@testing-library/react';

import WelcomeThemedButton from '@core/app/components/welcome/ThemedButton';

import ThemedButton from './ThemedButton';

describe('ThemedButton', () => {
  test('passes the caller type through', () => {
    render(
      <>
        <ThemedButton theme="yellow" type="primary">
          primary
        </ThemedButton>
        <ThemedButton theme="yellow" type="dashed">
          dashed
        </ThemedButton>
      </>,
    );

    expect(screen.getByRole('button', { name: 'primary' })).toHaveClass('ant-btn-primary', 'yellow');
    expect(screen.getByRole('button', { name: 'dashed' })).toHaveClass('ant-btn-dashed');
  });

  test('welcome adapter: outline is a default button, yellow a primary one', () => {
    render(
      <>
        <WelcomeThemedButton className="extra" theme="outline">
          outline
        </WelcomeThemedButton>
        <WelcomeThemedButton theme="yellow">yellow</WelcomeThemedButton>
      </>,
    );

    const outline = screen.getByRole('button', { name: 'outline' });

    expect(outline).toHaveClass('ant-btn-default', 'extra', 'outline');
    expect(outline).not.toHaveClass('ant-btn-primary');
    expect(screen.getByRole('button', { name: 'yellow' })).toHaveClass('ant-btn-primary', 'yellow');
  });
});
