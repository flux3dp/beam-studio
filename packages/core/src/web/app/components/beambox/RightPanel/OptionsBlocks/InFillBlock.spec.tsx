import React from 'react';

import { act, fireEvent, render, screen } from '@testing-library/react';

import { useScreenStore } from '@core/app/stores/screenStore';
import i18n from '@core/helpers/i18n';
import { queryRequired } from '@mocks/queryRequired';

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

describe('should render correctly', () => {
  test('omits a private hidden text guide even if its outline is closed', () => {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');

    const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');

    group.setAttribute('data-textpath-g', '1');
    group.appendChild(path);
    path.setAttribute('display', 'none');
    isElemFillable.mockReturnValue(true);

    const { container } = render(<InFillBlock elems={[path]} label="Path Infill" variant="text" />);

    expect(container).toBeEmptyDOMElement();
    expect(calcElemFilledInfo).not.toHaveBeenCalled();
  });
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

    const { container } = render(<InFillBlock elems={[queryRequired(document, '#flux')]} />);

    expect(container).toMatchSnapshot();
    expect(isElemFillable).toHaveBeenCalledTimes(1);
    expect(isElemFillable).toHaveBeenNthCalledWith(1, queryRequired(document, '#flux'));
    expect(calcElemFilledInfo).not.toHaveBeenCalled();
  });

  test('is fillable', () => {
    isElemFillable.mockReturnValue(true);
    calcElemFilledInfo.mockReturnValue({
      isAllFilled: false,
      isAnyFilled: false,
    });
    document.body.innerHTML = '<div id="flux" />';

    const { container } = render(<InFillBlock elems={[queryRequired(document, '#flux')]} />);

    expect(container).toMatchSnapshot();

    const switchBtn = screen.getByRole('switch');

    fireEvent.click(switchBtn);
    expect(container).toMatchSnapshot();
    expect(setElemsUnfill).not.toHaveBeenCalled();
    expect(setElemsFill).toHaveBeenCalledTimes(1);
    expect(setElemsFill).toHaveBeenNthCalledWith(1, [queryRequired(document, '#flux')]);

    fireEvent.click(switchBtn);
    expect(container).toMatchSnapshot();
    expect(setElemsUnfill).toHaveBeenCalledTimes(1);
    expect(setElemsUnfill).toHaveBeenNthCalledWith(1, [queryRequired(document, '#flux')]);
    expect(setElemsFill).toHaveBeenCalledTimes(1);
  });

  test('with multiple elements (not fillable)', () => {
    isElemFillable.mockImplementation(({ id }) => id === 'flux2');
    calcElemFilledInfo.mockImplementation(({ id }) => ({
      isAllFilled: id === 'flux1',
      isAnyFilled: true,
    }));
    document.body.innerHTML = '<div id="flux1" /><div id="flux2" />';

    const elem1 = queryRequired(document, '#flux1');
    const elem2 = queryRequired(document, '#flux2');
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

    const elem1 = queryRequired(document, '#flux');
    const elem2 = queryRequired(document, '#flux2');
    const { container } = render(<InFillBlock elems={[elem1, elem2]} />);

    expect(container).toMatchSnapshot();
    expect(isElemFillable).toHaveBeenCalledTimes(2);
    expect(isElemFillable).toHaveBeenNthCalledWith(1, elem1);
    expect(isElemFillable).toHaveBeenNthCalledWith(2, elem2);
    expect(calcElemFilledInfo).toHaveBeenCalledTimes(2);
    expect(calcElemFilledInfo).toHaveBeenNthCalledWith(1, elem1);
    expect(calcElemFilledInfo).toHaveBeenNthCalledWith(2, elem2);

    const switchBtn = screen.getByRole('checkbox');

    expect(switchBtn).toHaveAttribute('aria-checked', 'mixed');

    // partial -> unfill
    fireEvent.click(switchBtn);
    expect(switchBtn).not.toBeChecked();
    expect(setElemsUnfill).toHaveBeenCalledTimes(1);
    expect(setElemsUnfill).toHaveBeenNthCalledWith(1, [elem1, elem2]);
    expect(setElemsFill).not.toHaveBeenCalled();

    // unfill -> fill
    fireEvent.click(switchBtn);
    expect(switchBtn).toBeChecked();
    expect(setElemsUnfill).toHaveBeenCalledTimes(1);
    expect(setElemsFill).toHaveBeenCalledTimes(1);
    expect(setElemsFill).toHaveBeenNthCalledWith(1, [elem1, elem2]);
  });

  test.each([
    ['div', { isAllFilled: true, isAnyFilled: true }, 'true'],
    ['div', { isAllFilled: false, isAnyFilled: false }, 'false'],
    ['g', { isAllFilled: false, isAnyFilled: true }, 'mixed'],
  ])('switch on a %s reports its fill state %j', (tagName, filledInfo, expected) => {
    isElemFillable.mockReturnValue(true);
    calcElemFilledInfo.mockReturnValue(filledInfo);
    document.body.innerHTML = `<svg><${tagName} id="flux" /></svg>`;

    const { getByRole } = render(<InFillBlock elems={[queryRequired(document, '#flux')]} />);

    expect(getByRole(expected === 'mixed' ? 'checkbox' : 'switch', { name: tOption.fill })).toHaveAttribute(
      'aria-checked',
      expected,
    );
  });

  test('the switch explains infill in a tooltip instead of a native title', async () => {
    isElemFillable.mockReturnValue(true);
    calcElemFilledInfo.mockReturnValue({ isAllFilled: false, isAnyFilled: false });
    document.body.innerHTML = '<div id="flux" />';

    render(<InFillBlock elems={[queryRequired(document, '#flux')]} />);

    const button = screen.getByRole('switch', { name: tOption.fill });

    expect(button).not.toHaveAttribute('title');
    expect(button).toHaveAttribute('aria-description', tOption.fill_desc);
    fireEvent.mouseEnter(button);
    expect(await screen.findByRole('tooltip')).toHaveTextContent(tOption.fill_desc);
  });

  test('horizontal switch keys change infill without reaching the canvas shortcuts', () => {
    isElemFillable.mockReturnValue(true);
    calcElemFilledInfo.mockReturnValue({ isAllFilled: false, isAnyFilled: false });

    const onKeyDown = jest.fn();
    const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');

    render(
      <div onKeyDown={onKeyDown} role="group">
        <InFillBlock elems={[rect]} />
      </div>,
    );

    const control = screen.getByRole('switch');

    fireEvent.keyDown(control, { key: 'ArrowRight', keyCode: 39 });
    expect(setElemsFill).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(control, { key: 'ArrowLeft', keyCode: 37 });
    expect(onKeyDown).not.toHaveBeenCalled();
    fireEvent.keyDown(control, { key: 'Escape' });
    expect(onKeyDown).toHaveBeenCalledTimes(1);
  });

  test('the tooltip also opens on keyboard focus', async () => {
    isElemFillable.mockReturnValue(true);
    calcElemFilledInfo.mockReturnValue({ isAllFilled: true, isAnyFilled: true });
    document.body.innerHTML = '<div id="flux" />';

    render(<InFillBlock elems={[queryRequired(document, '#flux')]} />);
    fireEvent.focus(screen.getByRole('switch', { name: tOption.fill }));
    expect(await screen.findByRole('tooltip')).toHaveTextContent(tOption.fill_desc);
  });

  test('a labelled switch is named by its label and explains infill', async () => {
    isElemFillable.mockReturnValue(true);
    calcElemFilledInfo.mockReturnValue({ isAllFilled: true, isAnyFilled: true });
    document.body.innerHTML = '<div id="flux" />';

    render(<InFillBlock elems={[queryRequired(document, '#flux')]} label={tOption.text_infill} />);

    const switchBtn = screen.getByRole('switch', { name: tOption.text_infill });

    expect(switchBtn).toBeChecked();
    expect(switchBtn).toHaveAttribute('aria-description', tOption.fill_desc);
    fireEvent.mouseEnter(switchBtn);
    expect(await screen.findByRole('tooltip')).toHaveTextContent(tOption.fill_desc);
  });

  test('with label', () => {
    isElemFillable.mockReturnValue(true);
    calcElemFilledInfo.mockReturnValue({
      isAllFilled: false,
      isAnyFilled: false,
    });
    document.body.innerHTML = '<div id="flux" />';

    const { container } = render(<InFillBlock elems={[queryRequired(document, '#flux')]} label="Infill" />);

    expect(container).toMatchSnapshot();

    const switchBtn = screen.getByRole('switch');

    fireEvent.click(switchBtn);
    expect(container).toMatchSnapshot();
    expect(setElemsUnfill).not.toHaveBeenCalled();
    expect(setElemsFill).toHaveBeenCalledTimes(1);
    expect(setElemsFill).toHaveBeenNthCalledWith(1, [queryRequired(document, '#flux')]);

    fireEvent.click(switchBtn);
    expect(container).toMatchSnapshot();
    expect(setElemsUnfill).toHaveBeenCalledTimes(1);
    expect(setElemsUnfill).toHaveBeenNthCalledWith(1, [queryRequired(document, '#flux')]);
    expect(setElemsFill).toHaveBeenCalledTimes(1);
  });
});

describe('text variant', () => {
  afterEach(() => {
    jest.resetAllMocks();
    useScreenStore.setState({ isMobile: false });
  });

  test.each([
    [{ isAllFilled: false, isAnyFilled: false }, 'false'],
    [{ isAllFilled: true, isAnyFilled: true }, 'true'],
    [{ isAllFilled: false, isAnyFilled: true }, 'mixed'],
  ])('ordinary text keeps the bucket button alone (%j)', (filledInfo, pressed) => {
    isElemFillable.mockReturnValue(true);
    calcElemFilledInfo.mockReturnValue(filledInfo);
    document.body.innerHTML = '<div id="flux" />';

    render(<InFillBlock elems={[queryRequired(document, '#flux')]} variant="text" />);

    const button = screen.getByRole('button', { name: tOption.fill });

    expect(button).toHaveAttribute('aria-pressed', pressed);
    expect(screen.queryByRole('switch')).toBeNull();
    // no visible label beside the bucket: it shares its row with the spacing controls
    expect(screen.queryByText(tOption.fill)).toBeNull();

    fireEvent.click(button);
    expect(pressed === 'false' ? setElemsFill : setElemsUnfill).toHaveBeenCalledTimes(1);
  });

  test('a text path keeps its labelled switches, without the bucket', () => {
    isElemFillable.mockReturnValue(true);
    calcElemFilledInfo.mockReturnValue({ isAllFilled: true, isAnyFilled: true });
    document.body.innerHTML = '<div id="flux" />';

    const { container } = render(
      <InFillBlock elems={[queryRequired(document, '#flux')]} label={tOption.path_infill} variant="text" />,
    );

    expect(screen.getByRole('switch', { name: tOption.path_infill })).toBeChecked();
    expect(container.querySelector('svg')).toBeNull();
  });

  test('mobile keeps the panel item', () => {
    useScreenStore.setState({ isMobile: true });
    isElemFillable.mockReturnValue(true);
    calcElemFilledInfo.mockReturnValue({ isAllFilled: false, isAnyFilled: false });
    document.body.innerHTML = '<div id="flux" />';

    const { container } = render(<InFillBlock elems={[queryRequired(document, '#flux')]} variant="text" />);

    expect(container.querySelector('#infill')).toHaveTextContent(tOption.fill);
    fireEvent.click(queryRequired(container, '#infill'));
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

    const { container } = render(<InFillBlock elems={[queryRequired(document, '#flux')]} id="mock-infill-id" />);

    expect(container).toMatchSnapshot();
  });

  test('is not fillable', () => {
    isElemFillable.mockReturnValue(false);
    calcElemFilledInfo.mockReturnValue({
      isAllFilled: false,
      isAnyFilled: true,
    });
    document.body.innerHTML = '<div id="flux" />';

    const { container } = render(<InFillBlock elems={[queryRequired(document, '#flux')]} />);

    expect(container).toMatchSnapshot();
    expect(isElemFillable).toHaveBeenCalledTimes(1);
    expect(isElemFillable).toHaveBeenNthCalledWith(1, queryRequired(document, '#flux'));
    expect(calcElemFilledInfo).not.toHaveBeenCalled();
  });

  test('is fillable', () => {
    isElemFillable.mockReturnValue(true);
    calcElemFilledInfo.mockReturnValue({
      isAllFilled: false,
      isAnyFilled: false,
    });
    document.body.innerHTML = '<div id="flux" />';

    const { container } = render(<InFillBlock elems={[queryRequired(document, '#flux')]} />);

    expect(container).toMatchSnapshot();

    const switchBtn = screen.getByRole('switch');

    fireEvent.click(switchBtn);
    expect(container).toMatchSnapshot();
    expect(setElemsUnfill).not.toHaveBeenCalled();
    expect(setElemsFill).toHaveBeenCalledTimes(1);
    expect(setElemsFill).toHaveBeenNthCalledWith(1, [queryRequired(document, '#flux')]);

    fireEvent.click(switchBtn);
    expect(container).toMatchSnapshot();
    expect(setElemsUnfill).toHaveBeenCalledTimes(1);
    expect(setElemsUnfill).toHaveBeenNthCalledWith(1, [queryRequired(document, '#flux')]);
    expect(setElemsFill).toHaveBeenCalledTimes(1);
  });

  test('no tooltip on mobile', () => {
    isElemFillable.mockReturnValue(true);
    calcElemFilledInfo.mockReturnValue({ isAllFilled: false, isAnyFilled: false });
    document.body.innerHTML = '<div id="flux" />';

    const { container } = render(<InFillBlock elems={[queryRequired(document, '#flux')]} />);

    jest.useFakeTimers();
    try {
      fireEvent.mouseEnter(queryRequired(container, '.row'));
      act(() => jest.advanceTimersByTime(200));
      expect(screen.queryByRole('tooltip')).toBeNull();
      expect(screen.queryByText(tOption.fill_desc)).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });
});
