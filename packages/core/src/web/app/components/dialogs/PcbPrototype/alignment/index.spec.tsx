import { useState } from 'react';

import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { AlignmentPanel } from './index';
import { defaultAlignment } from './registration';

const bounds = { height: 24, width: 36, x: 0, y: 0 };
const references = [
  { x: 2, y: 2 },
  { x: 34, y: 2 },
  { x: 3, y: 22 },
];
const measured = references.map(({ x, y }) => ({ x: 36 - x, y }));
const holes = references.map((point) => ({ ...point, diameter: 1, intent: 'NPTH' as const, tool: 'T1' }));

function Fixture({ blank = false, zh = false }) {
  const [value, setValue] = useState(blank ? defaultAlignment() : { ...defaultAlignment(), measured, references });

  return <AlignmentPanel alignment={value} bounds={bounds} holes={holes} onChange={setValue} zh={zh} />;
}

describe('PCB registration panel', () => {
  it('shows all residuals and invalidates readings when the flip changes', () => {
    render(<Fixture />);

    expect(screen.getAllByText('Residual 0.0000 mm')).toHaveLength(3);
    expect(screen.getByText(/Max error 0.0000 mm/)).toBeInTheDocument();
    fireEvent.click(screen.getByText('Top / bottom'));
    expect(screen.getByLabelText('F1 Measured X')).toHaveValue('');
    expect(screen.getByLabelText('F1 CAD X')).toHaveValue('2.00');
    expect(screen.getByText('Enter three measured points after the flip.')).toBeInTheDocument();
  });

  it('clears previous measurements if a CAD point changes', () => {
    render(<Fixture />);
    fireEvent.change(screen.getByLabelText('F2 CAD X'), { target: { value: '22' } });
    expect(screen.getByLabelText('F1 Measured X')).toHaveValue('');
    expect(screen.getByLabelText('F3 Measured Y')).toHaveValue('');
  });

  it('distinguishes design-only references from real readings in Chinese', () => {
    render(<Fixture blank zh />);
    fireEvent.click(screen.getByText('假設精確翻面（僅限圖稿）'));
    expect(screen.getByText('僅供設計檢視，未進行實體對位或相機量測。')).toBeInTheDocument();
    expect(screen.getByLabelText('F1 實測 X')).toHaveValue('');
    expect(screen.getByLabelText('F1 CAD X')).not.toHaveValue('');
    fireEvent.change(screen.getByLabelText('F1 實測 X'), { target: { value: '19' } });
    expect(screen.getByText('翻面後請輸入三個實測點。')).toBeInTheDocument();
  });

  it('replaces nominal mode with measured values only after reading a complete CSV', async () => {
    render(<Fixture />);

    const nominalButton = screen.getByRole('button', { name: 'Assume ideal flip (drawings only)' });
    const input = screen.getByLabelText('Import measured CSV');
    const upload = (text: string) =>
      fireEvent.change(input, {
        target: { files: [new File([text], 'fixture.csv', { type: 'text/csv' })] },
      });

    expect(
      nominalButton.compareDocumentPosition(screen.getByLabelText('F1 CAD X')) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    fireEvent.click(nominalButton);
    upload('F1,34,2\nF2,2,2');
    expect(await screen.findByText(/Readings unchanged/)).toBeInTheDocument();
    expect(screen.getByText('Design only. No physical registration or camera readings.')).toBeInTheDocument();
    expect(screen.getByLabelText('F1 Measured X')).toHaveValue('');

    upload('F2,2,2\nF3,33,22\nF1,34,2');
    expect(await screen.findByText('Three points within tolerance')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText('F1 Measured X')).toHaveValue('34.00'));
    expect(screen.queryByText(/Readings unchanged/)).toBeNull();
  });
});
