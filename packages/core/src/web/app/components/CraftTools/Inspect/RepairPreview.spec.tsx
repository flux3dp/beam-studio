import React from 'react';

import { fireEvent, render, screen } from '@testing-library/react';

import type { RepairPlan } from './repair';
import RepairPreview from './RepairPreview';

const outline = 'M10 10h4v4h-4z';
const duplicate = {
  dropped: ['Cut #8'],
  from: outline,
  kept: 'Cut #7',
  kind: 'duplicates' as const,
  removed: outline,
  size: 4,
  to: outline,
  x: 12,
  y: 12,
};

it('reviews each duplicate at the same scale before and after, without applying during navigation', () => {
  const plan: Omit<RepairPlan, 'selected'> = {
    after: 2,
    before: 5,
    changes: {},
    kind: 'duplicates',
    sites: [duplicate, { ...duplicate, dropped: ['Cut #10', 'Cut #11'], kept: 'Cut #9', x: 24 }],
  };
  const onApply = jest.fn();
  const onCancel = jest.fn();

  render(<RepairPreview onApply={onApply} onCancel={onCancel} plan={plan} zh />);

  expect(screen.getByText('套用選取的 2 項')).toBeInTheDocument();
  expect(screen.getByText('全圖輪廓 5 → 2')).toBeInTheDocument();

  const before = screen.getByRole('img', { name: /重合 2 條/ });
  const after = screen.getByRole('img', { name: /保留 1 條/ });
  const first = before.getAttribute('viewBox');

  expect(after.getAttribute('viewBox')).toBe(first);
  expect(before.querySelector('path[stroke-dasharray]')).toHaveAttribute('d', outline);
  expect(after.querySelector('path[stroke-dasharray]')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: '下一處' }));
  expect(screen.getByText('重合 3 條')).toBeInTheDocument();
  expect(screen.getByText('移除 · Cut #10、Cut #11')).toBeInTheDocument();
  expect(after.getAttribute('viewBox')).not.toBe(first);
  fireEvent.click(screen.getByRole('button', { name: '上一處' }));
  expect(screen.getByText('保留 · Cut #7')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: '返回檢查' }));
  expect(onCancel).toHaveBeenCalledTimes(1);
  expect(onApply).not.toHaveBeenCalled();
});

it('magnifies the crossing on both sides and overlays only the loop to be removed', () => {
  const removed = 'M12 12l.07 .02v.05z';
  const to = 'M10 10L12 12L16 10Z';
  const plan: Omit<RepairPlan, 'selected'> = {
    after: 1,
    before: 1,
    changes: { cut: to },
    kind: 'self',
    sites: [
      {
        ...duplicate,
        dropped: [],
        from: 'M10 10L12 12l.07 .02v.05L12 12L16 10Z',
        kind: 'self',
        removed,
        size: 0.07,
        to,
      },
    ],
  };
  const onApply = jest.fn();

  render(<RepairPreview onApply={onApply} onCancel={jest.fn()} plan={plan} zh={false} />);

  const before = screen.getByRole('img', { name: /0.07 mm/ });
  const after = screen.getByRole('img', { name: /Loop removed/ });
  const viewBox = before.getAttribute('viewBox')!;

  expect(after.getAttribute('viewBox')).toBe(viewBox);

  const [x, y, width, height] = viewBox.split(' ').map(Number);

  expect(x + width / 2).toBeCloseTo(12);
  expect(y + height / 2).toBeCloseTo(12);
  expect(width).toBeLessThan(0.2);
  expect(width).toBeGreaterThan(0.14);
  expect(before.querySelector('g path')).toHaveAttribute('d', removed);
  expect(after.querySelector('path')).toHaveAttribute('d', to);
  expect(after.querySelector('g path')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Next location' })).not.toBeInTheDocument();

  const include = screen.getByRole('checkbox', { name: 'Include this repair' });

  fireEvent.click(include);
  expect(screen.getByRole('button', { name: 'Apply to copy' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'More apply options' })).toBeDisabled();
  fireEvent.click(include);
  fireEvent.click(screen.getByRole('button', { name: 'Apply to copy' }));
  expect(onApply).toHaveBeenCalledWith([0], false);
});

const mixed: Omit<RepairPlan, 'selected'> = {
  after: 4,
  before: 5,
  changes: {},
  kind: 'mixed',
  sites: [
    duplicate,
    { ...duplicate, dropped: [], kept: 'Cut #9', kind: 'close', removed: 'M10 10h0.02', size: 0.02 },
    { ...duplicate, dropped: [], kept: 'Cut #10', kind: 'trim', removed: 'M10 10h0.04', size: 0.04 },
    { ...duplicate, center: { x: 15, y: 14 }, dropped: [], kept: 'Cut #11', kind: 'separate', size: 0.15, span: 12 },
  ],
};

it('keeps preview navigation separate from selection and applies only checked locations in source order', () => {
  const onApply = jest.fn();

  render(<RepairPreview initialIndex={1} onApply={onApply} onCancel={jest.fn()} plan={mixed} zh={false} />);

  const before = screen.getByRole('img', { name: /Gap · 0.02 mm/ });
  const after = screen.getByRole('img', { name: /Gap closed/ });

  expect(before.querySelector('g path')).toBeNull();
  expect(after.querySelector('g path')).toHaveAttribute('d', mixed.sites[1].removed);
  fireEvent.click(screen.getByRole('button', { name: 'Clear all' }));
  expect(screen.getByRole('button', { name: 'Apply to copy' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'More apply options' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: /Trim excess line/ }));
  expect(before.querySelector('g path')).toHaveAttribute('d', mixed.sites[2].removed);
  expect(after.querySelector('g path')).toBeNull();
  expect(screen.getByText('Select a repair to apply')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('checkbox', { name: /Cut #10/ }));
  fireEvent.click(screen.getByRole('checkbox', { name: /Cut #7/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Apply to copy' }));
  expect(onApply).toHaveBeenCalledWith([0, 2], false);
  fireEvent.click(screen.getByText('Select all'));
  expect(screen.getByText('4 selected')).toBeInTheDocument();
});

it('compares separated parts at matching local and full scales and offers an explicit in-place action', async () => {
  const onApply = jest.fn();

  render(<RepairPreview initialIndex={3} onApply={onApply} onCancel={jest.fn()} plan={mixed} zh />);

  const before = screen.getByRole('img', { name: /零件交疊/ });
  const after = screen.getByRole('img', { name: /平移/ });
  const local = before.getAttribute('viewBox');

  expect(after.getAttribute('viewBox')).toBe(local);
  fireEvent.click(screen.getByText('顯示整件'));

  const [left, top, width, height] = before.getAttribute('viewBox')!.split(' ').map(Number);

  expect(left + width / 2).toBeCloseTo(15);
  expect(top + height / 2).toBeCloseTo(14);
  expect(width).toBeGreaterThan(12);
  expect(before.getAttribute('viewBox')).not.toBe(local);
  expect(after.getAttribute('viewBox')).toBe(before.getAttribute('viewBox'));
  fireEvent.click(screen.getByText('局部放大'));
  expect(after.getAttribute('viewBox')).toBe(local);
  fireEvent.click(screen.getByText('全不選'));
  fireEvent.click(screen.getByRole('checkbox', { name: /Cut #11/ }));
  expect(screen.getByText('未選項目會保留')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: '其他套用方式' }));
  expect(await screen.findByText(/使用「復原」還原/)).toBeInTheDocument();
  expect(onApply).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('套用到原畫布'));
  expect(onApply).toHaveBeenCalledWith([3], true);
});
