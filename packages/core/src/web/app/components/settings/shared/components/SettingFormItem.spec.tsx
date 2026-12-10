import React from 'react';

import { render } from '@testing-library/react';

const mockUseIsMobile = jest.fn();

jest.mock('@core/app/stores/screenStore', () => ({ useIsMobile: () => mockUseIsMobile() }));

import SettingFormItem from './SettingFormItem';
import SettingSelect from './SettingSelect';
import SettingSwitch from './SettingSwitch';

describe('SettingFormItem', () => {
  beforeEach(() => {
    mockUseIsMobile.mockReturnValue(false);
  });

  test('shows the description under the label with its own id', () => {
    const { container, getByText } = render(
      <SettingFormItem description="What it does." id="row" label="Setting">
        <input />
      </SettingFormItem>,
    );

    expect(getByText('What it does.')).toHaveAttribute('id', 'row-description');
    expect(getByText('Setting')).toHaveAttribute('id', 'row-text');
    expect(container.querySelector('.stacked')).toBeNull();
  });

  test('renders no description element without one', () => {
    const { container } = render(
      <SettingFormItem id="row" label="Setting">
        <input />
      </SettingFormItem>,
    );

    expect(container.querySelector('#row-description')).toBeNull();
    expect(container.querySelector('.description')).toBeNull();
  });

  test('the switch is named by the label and described by the description', () => {
    const { getByRole } = render(
      <SettingSwitch checked={false} description="What it does." id="sw" label="Setting" onChange={jest.fn()} />,
    );
    const control = getByRole('switch');

    expect(control).toHaveAttribute('aria-labelledby', 'sw-label-text');
    expect(control).toHaveAttribute('aria-describedby', 'sw-label-description');
    expect(control).toHaveAccessibleName('Setting');
    expect(control).toHaveAccessibleDescription('What it does.');
  });

  test('a switch without description has no aria-describedby', () => {
    const { getByRole } = render(<SettingSwitch checked={false} id="sw" label="Setting" onChange={jest.fn()} />);

    expect(getByRole('switch')).not.toHaveAttribute('aria-describedby');
  });

  test('the select is described by the description', () => {
    const { getByRole } = render(
      <SettingSelect
        defaultValue="a"
        description="What it does."
        id="sel"
        label="Setting"
        onChange={jest.fn()}
        options={[{ label: 'A', value: 'a' }]}
      />,
    );
    const control = getByRole('combobox');

    expect(control).toHaveAccessibleName('Setting');
    expect(control).toHaveAccessibleDescription('What it does.');
  });

  test('on mobile, rows with a description and select rows stack; plain switch rows do not', () => {
    mockUseIsMobile.mockReturnValue(true);

    const { container: described } = render(
      <SettingSwitch checked={false} description="What it does." id="a" label="A" onChange={jest.fn()} />,
    );
    const { container: plain } = render(<SettingSwitch checked={false} id="b" label="B" onChange={jest.fn()} />);
    const { container: select } = render(
      <SettingSelect defaultValue="a" id="c" label="C" onChange={jest.fn()} options={[{ label: 'A', value: 'a' }]} />,
    );

    expect(described.querySelector('.stacked')).not.toBeNull();
    expect(plain.querySelector('.stacked')).toBeNull();
    expect(select.querySelector('.stacked')).not.toBeNull();
    expect(select.querySelector('.ant-select')).toHaveStyle({ width: '100%' });
  });
});
