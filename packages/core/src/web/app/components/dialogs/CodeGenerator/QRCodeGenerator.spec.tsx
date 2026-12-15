import React from 'react';

import { fireEvent, render, screen } from '@testing-library/react';

import i18n from '@core/helpers/i18n';

import QRCodeGenerator from './QRCodeGenerator';
import { readQrMatrixSize } from './qrMatrixSize';

const mockOpen = jest.fn();

jest.mock('@core/implementations/browser', () => ({
  open: (...args: any) => mockOpen(...args),
}));

const mockInsertImage = jest.fn();

jest.mock('@core/app/actions/beambox/svgeditor-function-wrapper', () => ({
  insertImage: (...props: any) => mockInsertImage(...props),
}));

// the real input, so typing and blur reach the field
jest.mock('@core/app/widgets/UnitInput', () => jest.requireActual('@core/app/widgets/UnitInput'));

describe('test QRCodeGenerator', () => {
  it('starts at 15% error correction and labels Q 25%', () => {
    render(<QRCodeGenerator isInvert={false} setIsInvert={jest.fn()} setText={jest.fn()} text="" />);

    expect(screen.getByRole('radio', { checked: true }).closest('label')).toHaveTextContent('15%');
    expect(screen.getByText('25%')).toBeInTheDocument();
    expect(screen.queryByText('20%')).not.toBeInTheDocument();
  });

  it('shows the side length and reports what is typed in mm', () => {
    const onSideLengthChange = jest.fn();

    render(
      <QRCodeGenerator
        isInvert={false}
        maxSideLength={210}
        onSideLengthChange={onSideLengthChange}
        setIsInvert={jest.fn()}
        setText={jest.fn()}
        sideLength={30}
        text=""
      />,
    );

    const input = screen.getByLabelText('Side length');

    expect(input).toHaveValue('30');
    fireEvent.input(input, { target: { value: '45' } });
    expect(onSideLengthChange).toHaveBeenLastCalledWith(45);
    fireEvent.input(input, { target: { value: 'abc' } });
    expect(onSideLengthChange).toHaveBeenLastCalledWith(null);
  });

  it('reports inches as mm', () => {
    const onSideLengthChange = jest.fn();

    render(
      <QRCodeGenerator
        isInch
        isInvert={false}
        maxSideLength={210}
        onSideLengthChange={onSideLengthChange}
        setIsInvert={jest.fn()}
        setText={jest.fn()}
        sideLength={30}
        text=""
      />,
    );

    const input = screen.getByLabelText('Side length');

    expect(input).toHaveValue('1.1811');
    fireEvent.input(input, { target: { value: '1' } });
    expect(onSideLengthChange).toHaveBeenLastCalledWith(25.4);
  });

  it('keeps an out-of-range value and explains the range after blur', () => {
    render(
      <QRCodeGenerator
        isInvert={false}
        isSideLengthValid={false}
        maxSideLength={210}
        onSideLengthChange={jest.fn()}
        setIsInvert={jest.fn()}
        setText={jest.fn()}
        sideLength={400}
        text=""
      />,
    );

    const input = screen.getByLabelText('Side length');

    expect(screen.queryByText('Enter a value from 5 to 210 mm.')).not.toBeInTheDocument();
    fireEvent.input(input, { target: { value: '400' } });
    fireEvent.blur(input);
    expect(input).toHaveValue('400');
    expect(screen.getByText('Enter a value from 5 to 210 mm.')).toBeInTheDocument();
    expect(input).toHaveAccessibleDescription('Enter a value from 5 to 210 mm.');
  });

  it('should behave correctly', () => {
    const [isInvert, setIsInvert] = [false, jest.fn()];
    const [text, setText] = ['', jest.fn()];
    const { baseElement } = render(
      <QRCodeGenerator isInvert={isInvert} setIsInvert={setIsInvert} setText={setText} text={text} />,
    );

    const input = baseElement.querySelector('textarea');

    expect(input).toHaveValue('');
    expect(baseElement).toMatchSnapshot();

    fireEvent.click(baseElement.querySelector('.label .anticon'));
    expect(mockOpen).toHaveBeenCalledTimes(1);
    expect(mockOpen).toHaveBeenCalledWith(i18n.lang.qr_code_generator.error_tolerance_link);
  });
});

describe('QR module estimate', () => {
  const props = {
    isInvert: false,
    maxSideLength: 210,
    setIsInvert: jest.fn(),
    setText: jest.fn(),
    sideLength: 30,
    text: 'https://flux3dp.com',
  };

  it('reads the real matrix at each error level and uses the import side in document units', () => {
    const { rerender } = render(<QRCodeGenerator {...props} />);

    expect(screen.getByRole('radiogroup', { name: 'Error Tolerance' })).toHaveAccessibleDescription(
      /Module size ≈ 1\.20 mm · 25 × 25/,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Test scan at the final size.');
    fireEvent.click(screen.getByText('7%'));
    expect(screen.getByRole('status')).toHaveTextContent('1.20 mm · 25 × 25');
    rerender(<QRCodeGenerator {...props} sideLength={60} />);
    expect(screen.getByRole('status')).toHaveTextContent('2.40 mm · 25 × 25');
    rerender(<QRCodeGenerator {...props} isInch sideLength={25.4} />);
    expect(screen.getByRole('status')).toHaveTextContent('0.0400 in · 25 × 25');
    rerender(<QRCodeGenerator {...props} isInvert />);
    fireEvent.click(screen.getByText('25%'));
    expect(screen.getByRole('status')).toHaveTextContent('1.20 mm · 25 × 25');
    fireEvent.click(screen.getByText('30%'));
    expect(screen.getByRole('status')).toHaveTextContent('1.03 mm · 29 × 29');
    rerender(<QRCodeGenerator {...props} errorLevel="L" text={'測試·😀'.repeat(18)} />);
    expect(screen.getByRole('status')).toHaveTextContent('0.57 mm · 53 × 53');
    // This matrix has a fully light row between its finder patterns and content.
    rerender(<QRCodeGenerator {...props} text="1" />);
    expect(screen.getByRole('status')).toHaveTextContent('1.43 mm · 21 × 21');
  });

  it('clears stale estimates for variable content, empty input and invalid lengths', () => {
    const { rerender } = render(<QRCodeGenerator {...props} />);

    for (const change of [
      { isVariable: true },
      { text: '' },
      { sideLength: null },
      { sideLength: Number.NaN },
      { sideLength: 4 },
      { sideLength: 211 },
      { isSideLengthValid: false },
    ]) {
      expect(screen.getByRole('status')).toHaveTextContent('1.20 mm · 25 × 25');
      rerender(<QRCodeGenerator {...props} {...change} />);
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
      rerender(<QRCodeGenerator {...props} />);
    }
  });

  it('omits the estimate when the SVG format changes or its bounds include a margin', () => {
    const { container } = render(<QRCodeGenerator {...props} />);
    const svg = container.querySelector('svg')!;

    expect(readQrMatrixSize(svg, false)).toBe(25);
    svg.setAttribute('viewBox', '0 0 29 29');
    svg.children[0].setAttribute('d', 'M0,0 h29v29H0z');
    expect(readQrMatrixSize(svg, false)).toBeNull();
    svg.setAttribute('viewBox', '0 0 25 25');
    svg.children[0].setAttribute('d', 'M0,0 h25v25H0z');
    svg.children[1].setAttribute('transform', 'scale(0.9)');
    expect(readQrMatrixSize(svg, false)).toBeNull();
    svg.children[1].removeAttribute('transform');
    svg.children[1].setAttribute('d', 'M0 0h25v25H0z');
    expect(readQrMatrixSize(svg, false)).toBeNull();
    svg.children[1].remove();
    expect(readQrMatrixSize(svg, false)).toBeNull();
  });
});
