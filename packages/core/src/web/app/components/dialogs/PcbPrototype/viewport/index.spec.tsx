import { fireEvent, render, screen } from '@testing-library/react';

import type { Geometry, Hole } from '../types';

import Viewport from './index';
import { rectangle } from './projection';

const board = [rectangle({ x: 0, y: 0 }, { x: 36, y: 24 })];
const geometry: Geometry = {
  board,
  bounds: { height: 24, width: 36, x: 0, y: 0 },
  bridges: [],
  copper: board,
  issues: [],
  keep: board,
  removal: [],
};
const holes: Hole[] = [4, 32].map((x) => ({ diameter: 0.8, intent: 'PTH', tool: 'T01', x, y: 6 }));

const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

describe('PCB preview interactions', () => {
  beforeEach(() => {
    jest.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(472);
    jest.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(372);
    window.ResizeObserver = jest.fn().mockImplementation(() => ({ disconnect: jest.fn(), observe: jest.fn() }));
  });

  afterEach(() => jest.restoreAllMocks());

  it('measures hole centers and saves protected areas in CAD coordinates across previews', () => {
    const add = jest.fn();

    const preview = (drills: Hole[]) => (
      <Viewport
        flip="x"
        geometry={geometry}
        highlight={[]}
        holes={drills}
        onAddZone={add}
        onSide={jest.fn()}
        opposite={geometry}
        side="bottom"
        sides={['top', 'bottom']}
        zh={false}
        zones={[]}
      />
    );
    const { rerender } = render(preview(holes));

    const svg = screen.getByRole('img', { name: 'Bottom · Copper left' });
    const point = (clientX: number, clientY: number) =>
      fireEvent(svg, new MouseEvent('pointerdown', { bubbles: true, clientX, clientY }));

    const hover = () => fireEvent(svg, new MouseEvent('pointermove', { bubbles: true, clientX: 375, clientY: 244 }));

    fireEvent.wheel(svg, { deltaX: 25, deltaY: 0 });
    expect(screen.getByText('100%')).toBeInTheDocument();
    hover();
    expect(screen.getByText('X 4.100 Y 6.200 mm')).toBeInTheDocument();
    click('Measure');
    hover();
    expect(screen.getByText('X 4.000 Y 6.000 mm')).toBeInTheDocument();
    point(375, 244);
    point(100, 247);
    expect(screen.getByText('Centers 28.000 mm · Clearance 27.200 mm')).toBeInTheDocument();

    rerender(preview([{ ...holes[0], x: 8 }, holes[1]]));
    expect(screen.queryByText(/Centers 28/)).not.toBeInTheDocument();
    rerender(preview(holes));
    click('Protect');
    point(376, 246);
    svg.focus();
    expect(svg).toHaveFocus();
    fireEvent.keyDown(svg, { key: 'Escape' });
    expect(screen.queryByText('Click the opposite corner')).not.toBeInTheDocument();
    expect(add).not.toHaveBeenCalled();
    click('Protect');
    point(376, 246);
    point(326, 226);
    expect(add).toHaveBeenCalledWith(rectangle({ x: 4, y: 6 }, { x: 9, y: 8 }));

    click('After flip');
    hover();
    expect(screen.getByText('X 31.900 Y 6.200 mm')).toBeInTheDocument();
    click('Protect');
    point(96, 246);
    point(146, 226);
    expect(add.mock.calls[1]).toEqual(add.mock.calls[0]);
    click('Overlay');
    click('Source');
    click('Removal');
    click('Show holes');
    expect(add).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('img', { name: 'Bottom · Removal' })).toBeInTheDocument();
  });

  it('labels and measures the output frame independently of the board, without a second flip', () => {
    render(
      <Viewport
        geometry={{ ...geometry, bounds: { height: 70, width: 70, x: -17, y: -23 } }}
        highlight={[]}
        holes={holes}
        onAddZone={jest.fn()}
        onSide={jest.fn()}
        output
        side="bottom"
        sides={['top', 'bottom']}
        zh
        zones={[]}
      />,
    );

    expect(screen.getByText('匯出範圍 · mm')).toBeInTheDocument();
    expect(screen.getByText('底層 · 已套用翻面')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '翻板後' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '保護區' })).not.toBeInTheDocument();
    click('放大');
    expect(screen.getByText('125%')).toBeInTheDocument();
    expect(screen.getAllByText('70.00 mm')).toHaveLength(2);
    click('符合視窗');
    expect(screen.getByText('100%')).toBeInTheDocument();
  });
});
