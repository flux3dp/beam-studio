import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import { useScreenStore } from '@core/app/stores/screenStore';

jest.mock('@core/app/components/beambox/RightPanel/ObjectPanelItem');

import StartOffsetBlock from './StartOffsetBlock';

describe('test StartOffsetBlock', () => {
  test('should render correctly', () => {
    const onValueChange = jest.fn();
    const { container, getByText } = render(<StartOffsetBlock onValueChange={onValueChange} value={0} />);

    expect(container).toMatchSnapshot();
    // the offset is a percentage of the path length
    expect(getByText('unit: %')).toBeInTheDocument();

    fireEvent.click(container.querySelector('div.option-block'));
    expect(container).toMatchSnapshot();

    fireEvent.change(container.querySelector('input'), { target: { value: 100 } });
    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(onValueChange).toHaveBeenNthCalledWith(1, 100);
    expect(container).toMatchSnapshot();
  });

  test('should render correctly with multiple values', () => {
    const onValueChange = jest.fn();
    const { container } = render(<StartOffsetBlock hasMultiValue onValueChange={onValueChange} value={0} />);

    expect(container).toMatchSnapshot();
  });

  test('should render correctly in mobile', () => {
    useScreenStore.setState({ isMobile: true });

    const onValueChange = jest.fn();
    const { container } = render(<StartOffsetBlock onValueChange={onValueChange} value={0} />);

    expect(container).toMatchSnapshot();
    expect(container).toHaveTextContent('unit:%');

    fireEvent.change(container.querySelector('input'), { target: { value: 100 } });
    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(onValueChange).toHaveBeenNthCalledWith(1, 100);
  });

  test('should render correctly with multiple values in mobile', () => {
    useScreenStore.setState({ isMobile: true });

    const onValueChange = jest.fn();
    const { container } = render(<StartOffsetBlock hasMultiValue onValueChange={onValueChange} value={0} />);

    expect(container).toMatchSnapshot();
  });
});
