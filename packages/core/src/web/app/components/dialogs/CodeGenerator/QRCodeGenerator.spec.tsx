import React from 'react';

import { fireEvent, render, screen } from '@testing-library/react';

import i18n from '@core/helpers/i18n';

import QRCodeGenerator from './QRCodeGenerator';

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
