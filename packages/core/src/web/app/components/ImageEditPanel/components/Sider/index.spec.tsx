import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import { useImageEditPanelStore } from '../../store';

jest.mock('./Eraser', () => () => <div>eraser-content</div>);
jest.mock('./MagicWand', () => () => <div>magic-wand-content</div>);
jest.mock('./CornerRadius', () => () => <div>corner-radius-content</div>);

import Sider from './index';

describe('ImageEditPanel Sider', () => {
  it('disables export during a wand preview and cancels it when changing tools', () => {
    const setMode = jest.fn();

    useImageEditPanelStore.getState().setWandPreview({ all: true });

    const { getByRole } = render(
      <Sider handleComplete={jest.fn()} mode="magicWand" onClose={jest.fn()} setMode={setMode} />,
    );

    expect(getByRole('button', { name: 'OK' })).toBeDisabled();
    fireEvent.click(getByRole('tab', { name: 'Eraser' }));
    expect(setMode).toHaveBeenCalledWith('eraser');
    expect(useImageEditPanelStore.getState().wandPreview).toBeNull();
    expect(getByRole('button', { name: 'OK' })).toBeEnabled();
  });

  it('gives every tool tab an accessible name', () => {
    const { getByRole } = render(
      <Sider handleComplete={jest.fn()} mode="eraser" onClose={jest.fn()} setMode={jest.fn()} />,
    );

    expect(getByRole('tab', { name: 'Eraser' })).toBeInTheDocument();
    expect(getByRole('tab', { name: 'Magic Wand' })).toBeInTheDocument();
    expect(getByRole('tab', { name: 'Rounded Corner' })).toBeInTheDocument();
  });
});
