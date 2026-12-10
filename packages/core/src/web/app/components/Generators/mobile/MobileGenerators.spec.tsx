import React from 'react';

import { fireEvent, render } from '@testing-library/react';

const mockSetDrawerMode = jest.fn();
const mockOnClick = jest.fn();

jest.mock('@core/app/stores/canvas/canvasStore', () => ({
  useCanvasStore: () => ({ setDrawerMode: mockSetDrawerMode }),
}));

jest.mock('@core/app/widgets/FloatingPanel', () => ({ children, title }: any) => (
  <div>
    <h2>{title}</h2>
    {children}
  </div>
));

const mockGetGenerators = jest.fn();

jest.mock('../generators.config', () => ({
  getGenerators: (...args: unknown[]) => mockGetGenerators(...args),
}));

import MobileGenerators from './MobileGenerators';

describe('MobileGenerators', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetGenerators.mockReturnValue([
      { descriptionKey: 'box', icon: <span>BoxIcon</span>, id: 'box', onClick: mockOnClick, titleKey: 'box_generator' },
      {
        descriptionKey: 'stamp',
        icon: <span>StampIcon</span>,
        id: 'stamp',
        onClick: mockOnClick,
        titleKey: 'stamp_generator',
      },
    ]);
  });

  it('asks for the mobile list', () => {
    render(<MobileGenerators />);

    expect(mockGetGenerators).toHaveBeenCalledWith(expect.objectContaining({ isMobile: true }));
  });

  it('describes each generator under its title, wired for assistive technology', () => {
    const { container, getByRole } = render(<MobileGenerators />);
    const stamp = getByRole('button', { name: 'Stamp Generator' });

    expect(stamp).toHaveAccessibleDescription('Customize the text and border of a stamp template.');
    expect(getByRole('button', { name: 'Box Generator' })).toHaveAccessibleDescription(
      'Set dimensions and joints for a box.',
    );
    expect(stamp.querySelector('[aria-hidden="true"]')).toHaveTextContent('StampIcon');
    expect(container).toMatchSnapshot();
  });

  it('closes the sheet and opens the generator once on Enter', () => {
    const { getByRole } = render(<MobileGenerators />);

    fireEvent.keyDown(getByRole('button', { name: 'Box Generator' }), { key: 'Enter' });

    expect(mockSetDrawerMode).toHaveBeenCalledWith('none');
    expect(mockOnClick).toHaveBeenCalledTimes(1);
  });
});
