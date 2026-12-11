import React from 'react';

import { render } from '@testing-library/react';

import MachineModelIcon, { GenericMachineIcon, hasMachineModelIcon } from './MachineModelIcon';

describe('MachineModelIcon', () => {
  it('draws the family silhouette for a known model', () => {
    const { container } = render(<MachineModelIcon model="fbm2" />);

    expect(container.querySelector('[data-model="fbm2"]')).not.toBeNull();
  });

  it('renders the fallback for a model without a drawing', () => {
    const { container, getByText } = render(<MachineModelIcon fallback={<i>generic</i>} model="flv1" />);

    expect(getByText('generic')).toBeInTheDocument();
    expect(container.querySelector('[data-model]')).toBeNull();
  });

  it('renders nothing without a model and without a fallback', () => {
    const { container } = render(<MachineModelIcon model={undefined} />);

    expect(container).toBeEmptyDOMElement();
  });

  it('draws the generic machine in the same box, as a fallback', () => {
    const { container } = render(
      <MachineModelIcon fallback={<GenericMachineIcon className="row-icon" />} model="fuv1" />,
    );
    const icon = container.querySelector('[data-model-generic]');

    expect(icon).toHaveClass('icon', 'row-icon');
    expect(icon).toHaveAttribute('aria-hidden');
    expect(container.querySelector('[data-model]')).toBeNull();
  });

  it('reports which models have a drawing', () => {
    expect(hasMachineModelIcon('fhx2rf')).toBe(true);
    expect(hasMachineModelIcon('beamgo')).toBe(true);
    expect(hasMachineModelIcon('fuv1')).toBe(false);
    expect(hasMachineModelIcon(null)).toBe(false);
  });
});
