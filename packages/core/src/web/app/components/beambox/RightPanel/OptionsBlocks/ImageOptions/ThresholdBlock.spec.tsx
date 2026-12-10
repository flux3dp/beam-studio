import React from 'react';

import { fireEvent, render, waitFor } from '@testing-library/react';

import { ObjectPanelContext } from '@core/app/components/beambox/RightPanel/contexts/ObjectPanelContext';
import { useScreenStore } from '@core/app/stores/screenStore';

jest.mock('../OptionsInput', () => ({ 'aria-describedby': describedBy }: { 'aria-describedby'?: string }) => (
  <input aria-describedby={describedBy} data-testid="threshold-input" />
));

import ThresholdBlock from './ThresholdBlock';

const description =
  'Pixels darker than the threshold become black and are engraved. Raise the threshold to include lighter areas.';

const mockChangeAttribute = jest.fn();
const mockGenerateImageData = jest.fn();

const renderBlock = (activeKey: null | string = null) =>
  render(
    <ObjectPanelContext value={{ activeKey, updateActiveKey: jest.fn() } as any}>
      <ThresholdBlock changeAttribute={mockChangeAttribute} generateImageData={mockGenerateImageData} threshold={128} />
    </ObjectPanelContext>,
  );

describe('test ThresholdBlock', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should show the help on desktop and describe the input and slider with it', async () => {
    useScreenStore.setState({ isMobile: false });

    const { getByRole, getByTestId } = renderBlock();
    const help = getByRole('button', { name: 'About Threshold brightness' });

    fireEvent.click(help);
    await waitFor(() => expect(document.querySelector('.ant-popover')).toHaveTextContent(description));
    expect(mockChangeAttribute).not.toHaveBeenCalled();

    const describedBy = getByTestId('threshold-input').getAttribute('aria-describedby');

    expect(describedBy).toBeTruthy();
    expect(document.getElementById(describedBy!)).toHaveTextContent(description);
    expect(getByRole('slider')).toHaveAttribute('aria-describedby', describedBy);
  });

  it('should show the description in the mobile popover', () => {
    useScreenStore.setState({ isMobile: true });

    const { getByText } = renderBlock('threshold');

    expect(getByText(description)).toBeInTheDocument();
  });
});
