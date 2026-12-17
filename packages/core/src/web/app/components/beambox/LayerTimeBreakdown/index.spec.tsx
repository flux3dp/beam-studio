import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import LayerTimeBreakdown, { LayerTimeDetails } from './index';

const label = 'Time by layer';
const layers = [
  { color: '#cc1144', name: 'Engrave', seconds: 62 },
  { name: 'Cut', seconds: 186 },
];

describe('LayerTimeBreakdown', () => {
  test('pairs each layer with its duration and share in processing order', () => {
    const { container, getAllByRole, getByRole } = render(<LayerTimeBreakdown label={label} layers={layers} />);

    expect(getByRole('list', { name: label })).toHaveAttribute('tabindex', '0');

    const [engrave, cut] = getAllByRole('listitem');

    expect(engrave).toHaveTextContent('Engrave1:02');
    expect(cut).toHaveTextContent('Cut3:06');
    expect(container).toMatchSnapshot();
  });

  test('distinguishes sub-second, zero and hour-long times even with repeated names', () => {
    const rows = [0.2, 0, 3661].map((seconds) => ({ name: 'Cut', seconds }));
    const { getAllByRole } = render(<LayerTimeBreakdown label={label} layers={rows} />);

    expect(getAllByRole('listitem').map((row) => row.textContent)).toEqual(['Cut<0:01', 'Cut0:00', 'Cut1:01:01']);
  });

  test('omits the list and disclosure without layer times', () => {
    const { container } = render(
      <>
        <LayerTimeBreakdown label={label} layers={[]} />
        <LayerTimeDetails label={label} layers={[]} />
      </>,
    );

    expect(container).toBeEmptyDOMElement();
  });

  test('keeps the preview collapsed until opened and preserves it across playback updates', () => {
    const { getByText, rerender } = render(<LayerTimeDetails label={label} layers={layers} />);

    expect(getByText('Cut')).not.toBeVisible();
    fireEvent.click(getByText(label));
    rerender(<LayerTimeDetails label={label} layers={[...layers]} />);
    expect(getByText('Cut')).toBeVisible();
    fireEvent.click(getByText(label));
    expect(getByText('Cut')).not.toBeVisible();
  });
});
