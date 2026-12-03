import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import { getTagCorners, getTagOuterCorners, TAG_PATHS } from '@core/helpers/device/promark/calibration-tags';

import PromarkTagFigure from './PromarkTagFigure';

describe('PromarkTagFigure', () => {
  test.each([70, 220])(
    'draws the %i mm sheet: each tag where it is engraved, a numbered ring on each outer corner',
    (width) => {
      const { container } = render(<PromarkTagFigure width={width} />);
      const tags = container.querySelectorAll('path');
      const rings = container.querySelectorAll('g');

      getTagCorners(width).forEach(({ corners: [[x, y]], id }, i) => {
        expect(tags[i].getAttribute('d')).toBe(TAG_PATHS[id]);
        expect(tags[i].getAttribute('transform')).toMatch(`translate(${x} ${y})`);
      });
      getTagOuterCorners(width).forEach(([x, y], i) => {
        const circle = rings[i].querySelector('circle')!;

        expect([circle.getAttribute('cx'), circle.getAttribute('cy')]).toEqual([`${x}`, `${y}`]);
        expect(rings[i]).toHaveTextContent(`${i}`);
      });
    },
  );

  test('as an indicator: the tags in grey, only the point being dragged in red, a click picks a point', () => {
    const onSelect = jest.fn();
    const { container } = render(<PromarkTagFigure onSelect={onSelect} selectedIndex={2} width={110} />);
    const rings = container.querySelectorAll('g');

    expect(container.querySelector('path')).toHaveAttribute('fill', '#bfbfbf');
    expect([...rings].map((g) => g.getAttribute('stroke'))).toEqual(['#8c8c8c', '#8c8c8c', '#e53935', '#8c8c8c']);

    fireEvent.click(rings[3]);
    expect(onSelect).toHaveBeenCalledWith(3);
  });
});
