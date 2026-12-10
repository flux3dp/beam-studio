import React from 'react';

import { render } from '@testing-library/react';

import MockNumberBlock from '@mocks/@core/app/components/beambox/RightPanel/ConfigPanel/NumberBlock';

jest.mock('./NumberBlock', () => MockNumberBlock);

let mockRepeat = { hasMultiValue: false, value: 1 };

jest.mock('@core/app/stores/configPanel', () => ({
  useConfigPanelStore: (selector) => selector({ repeat: mockRepeat }),
}));

import RepeatBlock from './RepeatBlock';

describe('test RepeatBlock', () => {
  it('should render correctly', () => {
    const { container } = render(<RepeatBlock />);

    expect(container).toMatchSnapshot();
  });

  describe('zero pass hint', () => {
    const hint = 'warning: Layers with 0 passes will be skipped.';

    it('is shown when the pass count is 0', () => {
      mockRepeat = { hasMultiValue: false, value: 0 };

      const { getByText } = render(<RepeatBlock />);

      expect(getByText(hint)).toBeInTheDocument();
    });

    it('is not shown when the pass count is 1', () => {
      mockRepeat = { hasMultiValue: false, value: 1 };

      const { queryByText } = render(<RepeatBlock />);

      expect(queryByText(hint)).not.toBeInTheDocument();
    });

    it('is not shown when the layers disagree', () => {
      mockRepeat = { hasMultiValue: true, value: 0 };

      const { queryByText } = render(<RepeatBlock type="modal" />);

      expect(queryByText(hint)).not.toBeInTheDocument();
    });
  });
});
