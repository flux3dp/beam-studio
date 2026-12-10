import React from 'react';

import { fireEvent, render } from '@testing-library/react';

const mockShowInnerEngravingSettings = jest.fn();

jest.mock('@core/app/components/dialogs/InnerEngravingSettings', () => ({
  showInnerEngravingSettings: (...args: any[]) => mockShowInnerEngravingSettings(...args),
}));

import InnerEngravingBlock from './InnerEngravingBlock';

describe('test InnerEngravingBlock', () => {
  test('the settings gear is a named button that opens the material settings', () => {
    const { getByRole } = render(
      <InnerEngravingBlock
        innerEngraving={false}
        isCurveEngraving={false}
        renderWarningIcon={() => null}
        setInnerEngraving={jest.fn()}
        show
        workarea="fpm1"
      />,
    );

    fireEvent.click(getByRole('button', { name: 'Inner Engraving Material' }));
    expect(mockShowInnerEngravingSettings).toHaveBeenCalledWith('fpm1');
  });
});
