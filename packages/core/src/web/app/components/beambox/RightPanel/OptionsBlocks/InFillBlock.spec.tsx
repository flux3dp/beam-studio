import React from 'react';

import { act, fireEvent, render, screen } from '@testing-library/react';

import { useScreenStore } from '@core/app/stores/screenStore';
import i18n from '@core/helpers/i18n';

const isElemFillable = jest.fn();
const calcElemFilledInfo = jest.fn();
const setElemsUnfill = jest.fn();
const setElemsFill = jest.fn();

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (callback) => {
    callback({
      Canvas: {
        calcElemFilledInfo: (...args) => calcElemFilledInfo(...args),
        isElemFillable: (...args) => isElemFillable(...args),
        setElemsFill: (...args) => setElemsFill(...args),
        setElemsUnfill: (...args) => setElemsUnfill(...args),
      },
    });
  },
}));

const mockCheckVector = jest.fn();

jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  checkVector: () => mockCheckVector(),
}));

import InFillBlock from './InFillBlock';

const tOption = i18n.lang.beambox.right_panel.object_panel.option_panel;

const hover = async (elem: Element) => {
  await act(async () => {
    fireEvent.mouseEnter(elem);
    await new Promise((resolve) => setTimeout(resolve, 200));
  });
};

describe('should render correctly', () => {
  afterEach(() => {
    jest.resetAllMocks();
  });

  test('is not fillable', () => {
    isElemFillable.mockReturnValue(false);
    calcElemFilledInfo.mockReturnValue({
      isAllFilled: false,
      isAnyFilled: true,
    });
    document.body.innerHTML = '<div id="flux" />';

    const { container } = render(<InFillBlock elems={[document.getElementById('flux')]} />);

    expect(container).toMatchSnapshot();
    expect(isElemFillable).toHaveBeenCalledTimes(1);
    expect(isElemFillable).toHaveBeenNthCalledWith(1, document.getElementById('flux'));
    expect(calcElemFilledInfo).not.toHaveBeenCalled();
  });

  test('is fillable', () => {
    isElemFillable.mockReturnValue(true);
    calcElemFilledInfo.mockReturnValue({
      isAllFilled: false,
      isAnyFilled: false,
    });
    document.body.innerHTML = '<div id="flux" />';

    const { container } = render(<InFillBlock elems={[document.getElementById('flux')]} />);

    expect(container).toMatchSnapshot();

    const switchBtn = container.querySelector('button');

    fireEvent.click(switchBtn);
    expect(container).toMatchSnapshot();
    expect(setElemsUnfill).not.toHaveBeenCalled();
    expect(setElemsFill).toHaveBeenCalledTimes(1);
    expect(setElemsFill).toHaveBeenNthCalledWith(1, [document.getElementById('flux')]);

    fireEvent.click(switchBtn);
    expect(container).toMatchSnapshot();
    expect(setElemsUnfill).toHaveBeenCalledTimes(1);
    expect(setElemsUnfill).toHaveBeenNthCalledWith(1, [document.getElementById('flux')]);
    expect(setElemsFill).toHaveBeenCalledTimes(1);
  });

  test('with multiple elements (not fillable)', () => {
    isElemFillable.mockImplementation(({ id }) => id === 'flux2');
    calcElemFilledInfo.mockImplementation(({ id }) => ({
      isAllFilled: id === 'flux1',
      isAnyFilled: true,
    }));
    document.body.innerHTML = '<div id="flux1" /><div id="flux2" />';

    const elem1 = document.getElementById('flux1');
    const elem2 = document.getElementById('flux2');
    const { container } = render(<InFillBlock elems={[elem1, elem2]} />);

    expect(container).toMatchSnapshot();
    expect(isElemFillable).toHaveBeenCalledTimes(1);
    expect(isElemFillable).toHaveBeenNthCalledWith(1, elem1);
    expect(calcElemFilledInfo).not.toHaveBeenCalled();
  });

  test('with multiple elements (fillable)', () => {
    isElemFillable.mockReturnValue(true);
    calcElemFilledInfo.mockImplementation(({ id }) => ({
      isAllFilled: id === 'flux',
      isAnyFilled: true,
    }));
    document.body.innerHTML = '<div id="flux" /><div id="flux2" />';

    const elem1 = document.getElementById('flux');
    const elem2 = document.getElementById('flux2');
    const { container } = render(<InFillBlock elems={[elem1, elem2]} />);

    expect(container).toMatchSnapshot();
    expect(isElemFillable).toHaveBeenCalledTimes(2);
    expect(isElemFillable).toHaveBeenNthCalledWith(1, elem1);
    expect(isElemFillable).toHaveBeenNthCalledWith(2, elem2);
    expect(calcElemFilledInfo).toHaveBeenCalledTimes(2);
    expect(calcElemFilledInfo).toHaveBeenNthCalledWith(1, elem1);
    expect(calcElemFilledInfo).toHaveBeenNthCalledWith(2, elem2);

    const switchBtn = container.querySelector('button');

    expect(switchBtn).not.toHaveClass('filled');

    // partial -> unfill
    fireEvent.click(switchBtn);
    expect(switchBtn).not.toHaveClass('filled');
    expect(setElemsUnfill).toHaveBeenCalledTimes(1);
    expect(setElemsUnfill).toHaveBeenNthCalledWith(1, [elem1, elem2]);
    expect(setElemsFill).not.toHaveBeenCalled();

    // unfill -> fill
    fireEvent.click(switchBtn);
    expect(switchBtn).toHaveClass('filled');
    expect(setElemsUnfill).toHaveBeenCalledTimes(1);
    expect(setElemsFill).toHaveBeenCalledTimes(1);
    expect(setElemsFill).toHaveBeenNthCalledWith(1, [elem1, elem2]);
  });

  test.each([
    ['div', { isAllFilled: true, isAnyFilled: true }, 'true'],
    ['div', { isAllFilled: false, isAnyFilled: false }, 'false'],
    ['g', { isAllFilled: false, isAnyFilled: true }, 'mixed'],
  ])('icon button on a %s reports its fill state %j as aria-pressed', (tagName, filledInfo, expected) => {
    isElemFillable.mockReturnValue(true);
    calcElemFilledInfo.mockReturnValue(filledInfo);
    document.body.innerHTML = `<svg><${tagName} id="flux" /></svg>`;

    const { getByRole } = render(<InFillBlock elems={[document.getElementById('flux')]} />);

    expect(getByRole('button', { name: i18n.lang.beambox.right_panel.object_panel.option_panel.fill })).toHaveAttribute(
      'aria-pressed',
      expected,
    );
  });

  test('the icon button explains infill in a tooltip instead of a native title', async () => {
    isElemFillable.mockReturnValue(true);
    calcElemFilledInfo.mockReturnValue({ isAllFilled: false, isAnyFilled: false });
    document.body.innerHTML = '<div id="flux" />';

    render(<InFillBlock elems={[document.getElementById('flux')]} />);

    const button = screen.getByRole('button', { name: tOption.fill });

    expect(button).not.toHaveAttribute('title');
    expect(button).toHaveAttribute('aria-description', tOption.fill_desc);
    await hover(button.parentElement!);
    expect(await screen.findByRole('tooltip')).toHaveTextContent(tOption.fill_desc);
  });

  test('the tooltip also opens on keyboard focus', async () => {
    isElemFillable.mockReturnValue(true);
    calcElemFilledInfo.mockReturnValue({ isAllFilled: true, isAnyFilled: true });
    document.body.innerHTML = '<div id="flux" />';

    render(<InFillBlock elems={[document.getElementById('flux')]} />);
    await act(async () => {
      fireEvent.focus(screen.getByRole('button', { name: tOption.fill }));
      await new Promise((resolve) => setTimeout(resolve, 200));
    });
    expect(await screen.findByRole('tooltip')).toHaveTextContent(tOption.fill_desc);
  });

  test('a labelled switch is named by its label and explains infill', async () => {
    isElemFillable.mockReturnValue(true);
    calcElemFilledInfo.mockReturnValue({ isAllFilled: true, isAnyFilled: true });
    document.body.innerHTML = '<div id="flux" />';

    render(<InFillBlock elems={[document.getElementById('flux')]} label={tOption.text_infill} />);

    const switchBtn = screen.getByRole('switch', { name: tOption.text_infill });

    expect(switchBtn).toBeChecked();
    expect(switchBtn).toHaveAttribute('aria-description', tOption.fill_desc);
    await hover(switchBtn.parentElement!);
    expect(await screen.findByRole('tooltip')).toHaveTextContent(tOption.fill_desc);
  });

  test('with label', () => {
    isElemFillable.mockReturnValue(true);
    calcElemFilledInfo.mockReturnValue({
      isAllFilled: false,
      isAnyFilled: false,
    });
    document.body.innerHTML = '<div id="flux" />';

    const { container } = render(<InFillBlock elems={[document.getElementById('flux')]} label="Infill" />);

    expect(container).toMatchSnapshot();

    const switchBtn = container.querySelector('button');

    fireEvent.click(switchBtn);
    expect(container).toMatchSnapshot();
    expect(setElemsUnfill).not.toHaveBeenCalled();
    expect(setElemsFill).toHaveBeenCalledTimes(1);
    expect(setElemsFill).toHaveBeenNthCalledWith(1, [document.getElementById('flux')]);

    fireEvent.click(switchBtn);
    expect(container).toMatchSnapshot();
    expect(setElemsUnfill).toHaveBeenCalledTimes(1);
    expect(setElemsUnfill).toHaveBeenNthCalledWith(1, [document.getElementById('flux')]);
    expect(setElemsFill).toHaveBeenCalledTimes(1);
  });
});

describe('should render correctly in mobile', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    useScreenStore.setState({ isMobile: true });
  });

  test('id given', () => {
    isElemFillable.mockReturnValue(true);
    calcElemFilledInfo.mockReturnValue({
      isAllFilled: false,
      isAnyFilled: false,
    });
    document.body.innerHTML = '<div id="flux" />';

    const { container } = render(<InFillBlock elems={[document.getElementById('flux')]} id="mock-infill-id" />);

    expect(container).toMatchSnapshot();
  });

  test('is not fillable', () => {
    isElemFillable.mockReturnValue(false);
    calcElemFilledInfo.mockReturnValue({
      isAllFilled: false,
      isAnyFilled: true,
    });
    document.body.innerHTML = '<div id="flux" />';

    const { container } = render(<InFillBlock elems={[document.getElementById('flux')]} />);

    expect(container).toMatchSnapshot();
    expect(isElemFillable).toHaveBeenCalledTimes(1);
    expect(isElemFillable).toHaveBeenNthCalledWith(1, document.getElementById('flux'));
    expect(calcElemFilledInfo).not.toHaveBeenCalled();
  });

  test('is fillable', () => {
    isElemFillable.mockReturnValue(true);
    calcElemFilledInfo.mockReturnValue({
      isAllFilled: false,
      isAnyFilled: false,
    });
    document.body.innerHTML = '<div id="flux" />';

    const { container } = render(<InFillBlock elems={[document.getElementById('flux')]} />);

    expect(container).toMatchSnapshot();

    const switchBtn = container.querySelector('button');

    fireEvent.click(switchBtn);
    expect(container).toMatchSnapshot();
    expect(setElemsUnfill).not.toHaveBeenCalled();
    expect(setElemsFill).toHaveBeenCalledTimes(1);
    expect(setElemsFill).toHaveBeenNthCalledWith(1, [document.getElementById('flux')]);

    fireEvent.click(switchBtn);
    expect(container).toMatchSnapshot();
    expect(setElemsUnfill).toHaveBeenCalledTimes(1);
    expect(setElemsUnfill).toHaveBeenNthCalledWith(1, [document.getElementById('flux')]);
    expect(setElemsFill).toHaveBeenCalledTimes(1);
  });

  test('no tooltip on mobile', async () => {
    isElemFillable.mockReturnValue(true);
    calcElemFilledInfo.mockReturnValue({ isAllFilled: false, isAnyFilled: false });
    document.body.innerHTML = '<div id="flux" />';

    const { container } = render(<InFillBlock elems={[document.getElementById('flux')]} />);

    await hover(container.firstElementChild!);
    expect(screen.queryByRole('tooltip')).toBeNull();
    expect(screen.queryByText(tOption.fill_desc)).toBeNull();
  });
});
