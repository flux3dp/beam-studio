import React from 'react';

import { act, fireEvent, render } from '@testing-library/react';

let mockProviderProps: any = null;

jest.mock('@core/app/contexts/ElementPanelContext', () => ({
  ElementPanelProvider: (props: any) => {
    mockProviderProps = props;

    return props.children;
  },
}));

let mockContentProps: any = null;

jest.mock('@core/app/components/dialogs/ElementPanel/ElementPanelContent', () => (props: any) => {
  mockContentProps = props;

  return <div>browser</div>;
});

jest.mock('./PresetSelector', () => ({ onMore }: { onMore: () => void }) => (
  <button onClick={onMore} type="button">
    more
  </button>
));

import ElementPicker from './index';

describe('ElementPicker', () => {
  test('a pick updates the generator and always closes the browser', async () => {
    const onChange = jest.fn();
    const { getByText, queryByText } = render(<ElementPicker onChange={onChange} options={[]} selectedKey="" />);

    getByText('more').focus();
    fireEvent.click(getByText('more'));
    expect(getByText('browser')).toBeInTheDocument();
    expect(mockProviderProps.closeOnSelect).toBe(true);
    // icons only: no Templates or other project sections in a generator's slot
    expect(mockContentProps.sections).toBeUndefined();

    mockProviderProps.onElementSelect('basic/icon-circle');
    expect(onChange).toHaveBeenCalledWith('basic/icon-circle');

    act(() => mockProviderProps.onClose());
    expect(queryByText('browser')).not.toBeInTheDocument();
    expect(getByText('more')).toHaveFocus();
  });
});
