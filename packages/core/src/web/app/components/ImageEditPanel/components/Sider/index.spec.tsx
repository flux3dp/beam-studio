import React from 'react';

import { render } from '@testing-library/react';

jest.mock('./Eraser', () => () => <div>eraser-content</div>);
jest.mock('./MagicWand', () => () => <div>magic-wand-content</div>);
jest.mock('./CornerRadius', () => () => <div>corner-radius-content</div>);

import Sider from './index';

describe('ImageEditPanel Sider', () => {
  it('gives every tool tab an accessible name', () => {
    const { getByRole } = render(
      <Sider
        handleComplete={jest.fn()}
        mode="eraser"
        onClose={jest.fn()}
        setMode={jest.fn()}
        setOperation={jest.fn()}
      />,
    );

    expect(getByRole('tab', { name: 'Eraser' })).toBeInTheDocument();
    expect(getByRole('tab', { name: 'Magic Wand' })).toBeInTheDocument();
    expect(getByRole('tab', { name: 'Rounded Corner' })).toBeInTheDocument();
  });
});
