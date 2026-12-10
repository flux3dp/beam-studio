import React from 'react';

import { act, fireEvent, render, waitFor } from '@testing-library/react';

import { ObjectPanelContext } from '@core/app/components/beambox/RightPanel/contexts/ObjectPanelContext';
import { useScreenStore } from '@core/app/stores/screenStore';

const mockCheckGradient = jest.fn();

jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  checkGradient: () => mockCheckGradient(),
}));

import GradientBlock from './GradientBlock';

const description =
  'Turn Gradient on to keep shades of gray in a photo. Turn it off for black and white, then adjust the threshold.';

const mockChangeAttribute = jest.fn();
const mockGenerateImageData = jest.fn();
const mockUpdateActiveKey = jest.fn();

const renderBlock = () =>
  render(
    <ObjectPanelContext value={{ activeKey: null, updateActiveKey: mockUpdateActiveKey } as any}>
      <GradientBlock changeAttribute={mockChangeAttribute} generateImageData={mockGenerateImageData} isGradient />
    </ObjectPanelContext>,
  );

describe('test GradientBlock', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGenerateImageData.mockResolvedValue('data:image/png;base64,MOCK');
  });

  describe('desktop', () => {
    beforeEach(() => {
      useScreenStore.setState({ isMobile: false });
    });

    it('should show the help on click without changing the setting', async () => {
      const { getByRole } = renderBlock();
      const help = getByRole('button', { name: 'About Gradient' });

      expect(help).toHaveAttribute('aria-expanded', 'false');
      fireEvent.click(help);
      await waitFor(() => expect(document.querySelector('.ant-popover')).toHaveTextContent(description));
      expect(help).toHaveAttribute('aria-expanded', 'true');
      expect(mockChangeAttribute).not.toHaveBeenCalled();
      expect(mockGenerateImageData).not.toHaveBeenCalled();
    });

    it('should toggle with Enter and close with Escape', () => {
      const { getByRole } = renderBlock();
      const help = getByRole('button', { name: 'About Gradient' });

      fireEvent.keyDown(help, { key: 'Enter' });
      expect(help).toHaveAttribute('aria-expanded', 'true');
      fireEvent.keyDown(help, { key: 'Escape' });
      expect(help).toHaveAttribute('aria-expanded', 'false');
      fireEvent.keyDown(help, { key: ' ' });
      expect(help).toHaveAttribute('aria-expanded', 'true');
      fireEvent.keyDown(help, { key: ' ' });
      expect(help).toHaveAttribute('aria-expanded', 'false');
    });

    it('should describe the switch with the help text', async () => {
      const { getByRole } = renderBlock();
      const describedBy = getByRole('switch').getAttribute('aria-describedby');

      expect(describedBy).toBeTruthy();
      expect(document.getElementById(describedBy!)).toHaveTextContent(description);

      fireEvent.click(getByRole('switch'));
      await waitFor(() => expect(mockChangeAttribute).toHaveBeenCalledTimes(1));
      expect(mockChangeAttribute).toHaveBeenCalledWith({
        'data-shading': false,
        'data-threshold': 128,
        'xlink:href': 'data:image/png;base64,MOCK',
      });
    });
  });

  describe('mobile', () => {
    beforeEach(() => {
      useScreenStore.setState({ isMobile: true });
    });

    it('should open the help without toggling the switch or the toolbar item', async () => {
      const { getByRole } = renderBlock();

      fireEvent.click(getByRole('button', { name: 'About Gradient' }));
      await waitFor(() => expect(document.querySelector('.ant-popover')).toHaveTextContent(description));
      expect(mockUpdateActiveKey).not.toHaveBeenCalled();
      expect(mockGenerateImageData).not.toHaveBeenCalled();
      expect(mockChangeAttribute).not.toHaveBeenCalled();
    });

    it('should toggle the switch once when the item is tapped', async () => {
      const { container } = renderBlock();

      await act(async () => {
        fireEvent.click(container.querySelector('#gradient')!);
      });
      expect(mockGenerateImageData).toHaveBeenCalledTimes(1);
      expect(mockGenerateImageData).toHaveBeenCalledWith(false, 128);
    });
  });
});
