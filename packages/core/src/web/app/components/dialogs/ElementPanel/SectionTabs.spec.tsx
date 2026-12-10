import React, { useState } from 'react';

import { fireEvent, render } from '@testing-library/react';

import SectionTabs from './SectionTabs';

const items = [
  { key: 'icons', label: 'Icons' },
  { key: 'templates', label: 'Templates' },
  { key: 'assets', label: 'My Assets' },
];

const Host = ({ onChange }: { onChange: (key: string) => void }) => {
  const [activeKey, setActiveKey] = useState('icons');

  return (
    <SectionTabs
      activeKey={activeKey}
      items={items}
      label="Elements"
      onChange={(key) => {
        onChange(key);
        setActiveKey(key);
      }}
    />
  );
};

describe('SectionTabs', () => {
  test('one tab stop, on the selected tab', () => {
    const { getByRole } = render(<Host onChange={jest.fn()} />);

    expect(getByRole('tablist', { name: 'Elements' })).toBeInTheDocument();
    expect(getByRole('tab', { name: 'Icons' })).toHaveAttribute('aria-selected', 'true');
    expect(getByRole('tab', { name: 'Icons' })).toHaveAttribute('tabindex', '0');
    expect(getByRole('tab', { name: 'Templates' })).toHaveAttribute('tabindex', '-1');
    expect(getByRole('tab', { name: 'Templates' })).toHaveAttribute(
      'aria-controls',
      'element-panel-section-templates-panel',
    );
  });

  test('arrow keys, Home and End select and focus a tab', () => {
    const onChange = jest.fn();
    const { getByRole } = render(<Host onChange={onChange} />);
    const tablist = getByRole('tablist');

    fireEvent.keyDown(tablist, { key: 'ArrowRight' });
    expect(onChange).toHaveBeenLastCalledWith('templates');
    expect(getByRole('tab', { name: 'Templates' })).toHaveFocus();
    expect(getByRole('tab', { name: 'Templates' })).toHaveAttribute('aria-selected', 'true');

    fireEvent.keyDown(tablist, { key: 'End' });
    expect(onChange).toHaveBeenLastCalledWith('assets');
    expect(getByRole('tab', { name: 'My Assets' })).toHaveFocus();

    // wraps around
    fireEvent.keyDown(tablist, { key: 'ArrowRight' });
    expect(onChange).toHaveBeenLastCalledWith('icons');

    fireEvent.keyDown(tablist, { key: 'ArrowLeft' });
    expect(onChange).toHaveBeenLastCalledWith('assets');

    fireEvent.keyDown(tablist, { key: 'Home' });
    expect(onChange).toHaveBeenLastCalledWith('icons');
    expect(getByRole('tab', { name: 'Icons' })).toHaveFocus();

    onChange.mockClear();
    fireEvent.keyDown(tablist, { key: 'a' });
    expect(onChange).not.toHaveBeenCalled();
  });

  test('a click selects a tab', () => {
    const onChange = jest.fn();
    const { getByRole } = render(<Host onChange={onChange} />);

    fireEvent.click(getByRole('tab', { name: 'Templates' }));
    expect(onChange).toHaveBeenCalledWith('templates');
    expect(getByRole('tab', { name: 'Templates' })).toHaveAttribute('aria-selected', 'true');
  });
});
