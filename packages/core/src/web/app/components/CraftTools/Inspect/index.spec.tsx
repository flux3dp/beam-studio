import React from 'react';

import { fireEvent, render, screen } from '@testing-library/react';

import Inspect from './index';

const piece = {
  d: 'M10 10h40v40h-40z M25 10.5h10v5h-10z',
  height: 40,
  id: 'cut',
  layer: 'Cuts',
  selected: true,
  width: 40,
  x: 10,
  y: 10,
};
const props = {
  bed: { height: 100, width: 100 },
  onApply: jest.fn(),
  onSample: jest.fn(),
  onTrial: jest.fn(),
  pieces: [piece],
  zh: false,
};

it('samples the original, previews and undoes a correction, applies only on explicit copy', () => {
  render(<Inspect {...props} />);
  fireEvent.click(screen.getByText('Sample source'));
  expect(props.onSample).toHaveBeenCalledWith(expect.objectContaining({ height: 16, id: 'cut', y: 2.25 }));
  fireEvent.click(screen.getByText(/^Move hole inward/));
  expect(screen.getByText(/No loose islands/)).toBeTruthy();
  fireEvent.click(screen.getByText('Undo'));
  expect(screen.getByText('0.50 mm')).toBeTruthy();
  fireEvent.click(screen.getByText(/^Move hole inward/));
  expect(props.onApply).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText(/^Create design copy/));
  expect(props.onApply).toHaveBeenCalledWith({ cut: expect.any(String) });
});

it('does not show a clean result for an open path', () => {
  render(<Inspect {...props} pieces={[{ ...piece, d: 'M0 0L5 5' }]} zh />);
  expect(screen.getByText(/未檢查/)).toBeTruthy();
});

it('locates duplicate cuts across parts without exposing unsafe output actions', () => {
  const d = 'M0 0H20V20H0Z M2 2h3v3h-3Z M2 2h3v3h-3Z M30 0h10v10h-10Z M30 0h10v10h-10Z';

  render(<Inspect {...props} pieces={[{ ...piece, d }]} zh />);
  expect(screen.getByText('全圖有 2 處重複切線')).toBeTruthy();
  expect(screen.getByText(/Cuts #2、Cuts #3/)).toBeTruthy();
  expect(screen.queryByText(/建立設計副本/)).toBeNull();
  expect(screen.queryByText('原稿取樣')).toBeNull();
  fireEvent.click(screen.getByText('下一處'));
  expect(screen.getByText(/Cuts #4、Cuts #5/)).toBeTruthy();
  expect(screen.getByText('顯示整件')).toBeTruthy();
});

it('identifies an actual crossing by layer, contour number and location', () => {
  render(<Inspect {...props} pieces={[{ ...piece, d: 'M0 0L10 10L0 10L10 0Z' }]} zh />);
  expect(screen.getByText(/同一輪廓自交/)).toBeTruthy();
  expect(screen.getByText('Cuts #1 · X 5.00 mm · Y 5.00 mm')).toBeTruthy();
});

it('shows the actual open path and lets the user locate each endpoint without closing it', () => {
  const d = 'M10 12L48 29';

  render(<Inspect {...props} pieces={[{ ...piece, d }]} />);

  const svg = screen.getByLabelText('Contour issue');
  const full = svg.getAttribute('viewBox');

  expect(svg.querySelector('path')?.getAttribute('d')).toBe(d);
  expect(svg.querySelectorAll('circle')).toHaveLength(2);
  fireEvent.click(screen.getByText('Show end'));
  expect(screen.getByText('X 48.00 mm · Y 29.00 mm')).toBeTruthy();
  expect(svg.getAttribute('viewBox')).not.toBe(full);
  fireEvent.click(screen.getByText('Fit drawing'));
  expect(svg.getAttribute('viewBox')).toBe(full);
  expect(screen.queryByText(/Create design copy/)).toBeNull();
});

it('checks an oversized sheet selection only after explicit opt-in, always read-only', () => {
  const large = { ...piece, d: 'M0 0H2V2H0Z'.repeat(129), id: 'complex', selected: false };

  render(<Inspect {...props} pieces={[piece, large]} />);
  expect(screen.getByText(/Not checked/)).toBeTruthy();
  expect(screen.queryByText('0.50 mm')).toBeNull();
  fireEvent.click(screen.getByText('Inspect selection only (1)'));
  expect(screen.getByText(/Excluded paths · 1/)).toBeTruthy();
  expect(screen.getByText('0.50 mm')).toBeTruthy();
  expect(screen.queryByText(/Create design copy/)).toBeNull();
  expect(screen.queryByText(/^Move hole inward/)).toBeNull();
  expect(screen.queryByText('Sample source')).toBeNull();
});

it('offers one-click removal or a cancelable comparison starting at the selected duplicate', () => {
  const onApply = jest.fn();
  const d = 'M0 0h3v3h-3z M0 0h3v3h-3z M30 0h2v2h-2z M30 0h2v2h-2z';

  render(<Inspect {...props} onApply={onApply} pieces={[{ ...piece, d }]} zh />);
  fireEvent.click(screen.getByText('下一處'));
  fireEvent.click(screen.getByText('預覽差異'));
  expect(screen.getByText('保留 · Cuts #3')).toBeInTheDocument();
  expect(screen.getByText('移除 · Cuts #4')).toBeInTheDocument();
  fireEvent.click(screen.getByText('返回檢查'));
  expect(onApply).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('移除重複切線 · 2 條'));
  expect(onApply).toHaveBeenCalledTimes(1);
  expect(onApply.mock.calls[0][0].cut.match(/M/g)).toHaveLength(2);
});

it('previews a micro-loop without writing until confirmation, and preserves the detail view on cancel', () => {
  const onApply = jest.fn();
  const d = 'M0 0H10.07L10 -0.04V10H0Z';

  render(<Inspect {...props} onApply={onApply} pieces={[{ ...piece, d }]} zh />);
  fireEvent.click(screen.getByText('放大此處'));
  fireEvent.click(screen.getByText('預覽自動修復'));
  fireEvent.click(screen.getByText('返回檢查'));
  expect(screen.getByText('顯示全部')).toBeInTheDocument();
  expect(onApply).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('預覽自動修復'));
  fireEvent.click(screen.getByText('套用到副本'));
  expect(onApply).toHaveBeenCalledTimes(1);
  expect(onApply.mock.calls[0][0].cut).not.toEqual(d);
});

it('applies only the selected duplicate group through the original canvas menu', async () => {
  const d = 'M0 0h10v10h-10Z M0 0h10v10h-10Z M12 0h10v10h-10Z M12 0h10v10h-10Z';
  const onApply = jest.fn();
  const onApplyOriginal = jest.fn();

  render(<Inspect {...props} onApply={onApply} onApplyOriginal={onApplyOriginal} pieces={[{ ...piece, d }]} zh />);
  fireEvent.click(screen.getByText('預覽差異'));
  fireEvent.click(screen.getByRole('checkbox', { name: /選取 2 / }));
  fireEvent.click(screen.getByRole('button', { name: '其他套用方式' }));
  fireEvent.click(await screen.findByText('套用到原畫布'));
  expect(onApply).not.toHaveBeenCalled();
  expect(onApplyOriginal).toHaveBeenCalledTimes(1);
  expect(onApplyOriginal.mock.calls[0][0].cut.match(/M/g)).toHaveLength(3);
});

it('counts finished pieces in a shared cut network without offering repairs', () => {
  render(<Inspect {...props} pieces={[{ ...piece, d: 'M0 0H100V60H0Z M50 0V60 M0 30H100' }]} zh />);
  expect(screen.getByText('已辨識 4 件成品')).toBeInTheDocument();
  expect(screen.queryByText('預覽自動修復')).toBeNull();
  expect(screen.queryByText('未檢查')).toBeNull();
});
