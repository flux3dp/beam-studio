import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import { useDocumentStore } from '@core/app/stores/documentStore';

const mockOpen = jest.fn();

jest.mock('@core/implementations/browser', () => ({
  open: mockOpen,
}));

jest.mock('@core/app/components/welcome/GridGuide', () => ({ guide }: { guide: { name: string } }) => (
  <div data-testid="guide">{guide.name}</div>
));

import TabHelpCenter from './TabHelpCenter';

describe('test TabHelpCenter', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useDocumentStore.setState({ workarea: 'fbm2' });
  });

  it('should render correctly', () => {
    const { container, getByText } = render(<TabHelpCenter />);

    expect(container).toMatchSnapshot();

    fireEvent.click(getByText('Visit Help Center'));
    expect(mockOpen).toHaveBeenNthCalledWith(1, 'https://support.flux3dp.com/hc/en-us');
    fireEvent.click(getByText('Contact Support'));
    expect(mockOpen).toHaveBeenNthCalledWith(2, 'https://support.flux3dp.com/hc/en-us/requests/new');
  });

  it('should list the software guide and the guide of the current machine first', () => {
    const { getAllByTestId } = render(<TabHelpCenter />);
    const names = getAllByTestId('guide').map((el) => el.textContent);

    expect(names.slice(0, 4)).toEqual(['Beam Studio', 'beamo II', 'HEXA RF', 'Beambox II']);
    expect(names).toHaveLength(11);
  });

  it('should open the help center search for what was typed', () => {
    const { getByPlaceholderText } = render(<TabHelpCenter />);
    const input = getByPlaceholderText('Search help articles, e.g. focus, connection');

    fireEvent.change(input, { target: { value: '  auto focus ' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(mockOpen).toHaveBeenCalledWith('https://support.flux3dp.com/hc/en-us/search?query=auto%20focus');
  });

  it('should not search for nothing', () => {
    const { getByPlaceholderText } = render(<TabHelpCenter />);

    fireEvent.keyDown(getByPlaceholderText('Search help articles, e.g. focus, connection'), { key: 'Enter' });
    expect(mockOpen).not.toHaveBeenCalled();
  });
});
