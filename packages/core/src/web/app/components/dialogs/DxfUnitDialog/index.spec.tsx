import React from 'react';

import { act, fireEvent, render } from '@testing-library/react';

import i18n from '@core/helpers/i18n';

import DxfUnitDialog from '.';
import { inspectEndpoints } from './inspectEndpoints';
import { parseScale } from './utils';

const t = i18n.lang.beambox.popup.import_dxf;
const bbox = { height: 1, width: 2 };

const renderDialog = (insunits?: number, size: null | typeof bbox = bbox) => {
  const onOk = jest.fn();
  const onCancel = jest.fn();
  const utils = render(<DxfUnitDialog bbox={size} insunits={insunits} onCancel={onCancel} onOk={onOk} />);
  const okButton = () => utils.getByRole('button', { name: i18n.lang.alert.ok });
  const chooseUnit = (label: string) => {
    act(() => fireEvent.mouseDown(utils.getByRole('combobox', { name: t.drawing_unit })));
    fireEvent.click(utils.baseElement.querySelector(`.rc-virtual-list [title="${label}"]`)!);
  };

  return { ...utils, chooseUnit, okButton, onCancel, onOk };
};

describe('test DxfUnitDialog', () => {
  it.each([
    [1, t.in, '50.8 × 25.4'],
    [2, t.ft, '609.6 × 304.8'],
    [4, t.mm, '2 × 1'],
    [5, t.cm, '20 × 10'],
    [6, t.m, '2,000 × 1,000'],
  ])('starts $INSUNITS %s on its unit and previews the size', (insunits, label, size) => {
    const { getByRole, getByText, queryByText } = renderDialog(insunits);

    expect(getByRole('dialog')).toHaveTextContent(t.title);
    expect(getByText(label, { selector: '.ant-select-selection-item' })).toBeInTheDocument();
    expect(getByText(`Size after import (width × height): ${size} mm`)).toBeInTheDocument();
    expect(queryByText(t.check_unit)).not.toBeInTheDocument();
  });

  it.each([
    [8, '0.0000254'],
    [9, '0.0254'],
    [10, '914.4'],
    [11, '0.0000001'],
    [12, '0.000001'],
    [13, '0.001'],
    [14, '100'],
  ])('offers an editable millimetre conversion for $INSUNITS %s', (insunits, scale) => {
    const { getByLabelText, okButton, onOk, queryByText } = renderDialog(insunits);

    expect(getByLabelText(t.custom_scale)).toHaveValue(scale);
    expect(queryByText(t.check_unit)).not.toBeInTheDocument();
    fireEvent.click(okButton());
    expect(onOk).toHaveBeenCalledWith({ factor: Number(scale), omitCenterlines: false });
  });

  it('shows 1000 mils as 25.4 mm while allowing a different scale', () => {
    const { getByLabelText, getByText, okButton, onOk } = renderDialog(9, { height: 500, width: 1000 });

    expect(getByText('Size after import (width × height): 25.4 × 12.7 mm')).toBeInTheDocument();
    fireEvent.change(getByLabelText(t.custom_scale), { target: { value: '0.5' } });
    fireEvent.click(okButton());
    expect(onOk).toHaveBeenCalledWith({ factor: 0.5, omitCenterlines: false });
  });

  it.each([undefined, 0, 3])('starts on millimetres with the unit check hint for $INSUNITS %s', (insunits) => {
    const { chooseUnit, getByRole, getByText, queryByText } = renderDialog(insunits);
    const select = getByRole('combobox', { name: t.drawing_unit });

    expect(getByText(t.mm, { selector: '.ant-select-selection-item' })).toBeInTheDocument();
    expect(getByText('Size after import (width × height): 2 × 1 mm')).toBeInTheDocument();
    expect(select).toHaveAccessibleDescription(t.check_unit);

    chooseUnit(t.mm);
    expect(queryByText(t.check_unit)).not.toBeInTheDocument();
  });

  it('focuses the unit picker first', () => {
    const { getByRole } = renderDialog(4);

    expect(getByRole('combobox', { name: t.drawing_unit })).toHaveFocus();
  });

  it('keeps all lines by default and previews the optional smaller drawing at the chosen scale', () => {
    const onOk = jest.fn();
    const { getByRole, getByText } = render(
      <DxfUnitDialog
        bbox={{ height: 10, width: 30 }}
        centerlines={{ bbox, count: 2 }}
        insunits={5}
        onCancel={jest.fn()}
        onOk={onOk}
      />,
    );
    const toggle = getByRole('checkbox');

    expect(toggle).not.toBeChecked();
    expect(getByText('Size after import (width × height): 300 × 100 mm')).toBeInTheDocument();
    fireEvent.click(toggle);
    expect(getByText('Size after import (width × height): 20 × 10 mm')).toBeInTheDocument();
    fireEvent.click(getByRole('button', { name: i18n.lang.alert.ok }));
    expect(onOk).toHaveBeenCalledWith({ factor: 10, omitCenterlines: true });
  });

  it('previews the selected combination of text, centerlines and drawing units', () => {
    const onOk = jest.fn();
    const { getByRole, getByText } = render(
      <DxfUnitDialog
        bbox={{ height: 5, width: 30 }}
        centerlines={{ bbox, count: 2 }}
        excluded="VIEWPORT × 1"
        insunits={5}
        onCancel={jest.fn()}
        onOk={onOk}
        text={{ bbox: { height: 7, width: 30 }, count: 3, reduced: { height: 7, width: 3 } }}
      />,
    );
    const text = getByRole('checkbox', { name: /Import visible text and attributes \(3\)/ });
    const centerlines = getByRole('checkbox', { name: /Exclude centerlines/ });

    expect(text).not.toBeChecked();
    expect(getByText(/VIEWPORT × 1/)).toBeInTheDocument();
    expect(getByText(/300 × 50 mm/)).toBeInTheDocument();
    fireEvent.click(text);
    expect(getByText(/300 × 70 mm/)).toBeInTheDocument();
    fireEvent.click(centerlines);
    expect(getByText(/30 × 70 mm/)).toBeInTheDocument();
    fireEvent.click(getByRole('button', { name: i18n.lang.alert.ok }));
    expect(onOk).toHaveBeenCalledWith({ factor: 10, includeText: true, omitCenterlines: true });
  });

  it('offers exclusion only while the labels would leave measurable artwork', () => {
    const onOk = jest.fn();
    const { getByRole, queryByRole } = render(
      <DxfUnitDialog
        bbox={bbox}
        centerlines={{ count: 1 }}
        onCancel={jest.fn()}
        onOk={onOk}
        text={{ bbox, count: 1, reduced: { height: 1, width: 1 } }}
      />,
    );
    const exclude = () => queryByRole('checkbox', { name: /Exclude centerlines/ });
    const labels = getByRole('checkbox', { name: /Import visible/ });

    expect(exclude()).toBeNull();
    fireEvent.click(labels);
    fireEvent.click(exclude()!);
    fireEvent.click(labels);
    expect(exclude()).toBeNull();
    fireEvent.click(getByRole('button', { name: i18n.lang.alert.ok }));
    expect(onOk).toHaveBeenCalledWith({ factor: 1, includeText: false, omitCenterlines: false });
  });

  it('keeps labels selected in a text-only drawing', () => {
    const onOk = jest.fn();
    const { getByRole, getByText } = render(
      <DxfUnitDialog bbox={null} onCancel={jest.fn()} onOk={onOk} text={{ bbox, count: 1 }} />,
    );

    expect(getByRole('checkbox')).toBeChecked();
    expect(getByRole('checkbox')).toBeDisabled();
    expect(getByText(/2 × 1 mm/)).toBeInTheDocument();
    fireEvent.click(getByRole('button', { name: i18n.lang.alert.ok }));
    expect(onOk).toHaveBeenCalledWith({ factor: 1, includeText: true, omitCenterlines: false });
  });

  it('resolves the chosen factor once on OK', () => {
    const { chooseUnit, okButton, onCancel, onOk } = renderDialog(4);

    chooseUnit(t.in);
    fireEvent.click(okButton());
    fireEvent.click(okButton());
    expect(onOk).toHaveBeenCalledTimes(1);
    expect(onOk).toHaveBeenCalledWith({ factor: 25.4, omitCenterlines: false });
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('resolves cancel once', () => {
    const { getByRole, onCancel, onOk } = renderDialog(4);

    fireEvent.click(getByRole('button', { name: i18n.lang.alert.cancel }));
    fireEvent.click(getByRole('button', { name: i18n.lang.alert.cancel }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onOk).not.toHaveBeenCalled();
  });

  describe('custom scale', () => {
    it('prefills the previous factor, previews and resolves the unrounded value', () => {
      const { chooseUnit, getByLabelText, getByText, okButton, onOk } = renderDialog(1);

      chooseUnit(t.custom);

      const input = getByLabelText(t.custom_scale);

      expect(input).toHaveValue('25.4');
      fireEvent.change(input, { target: { value: '2.5' } });
      expect(getByText('Size after import (width × height): 5 × 2.5 mm')).toBeInTheDocument();
      fireEvent.change(input, { target: { value: '0.1234567' } });
      fireEvent.click(okButton());
      expect(onOk).toHaveBeenCalledWith({ factor: 0.1234567, omitCenterlines: false });
    });

    it.each([
      ['empty', ''],
      ['zero', '0'],
      ['negative', '-1'],
      ['text', 'abc'],
      ['malformed', '1.2.3'],
      ['overflowing', '9'.repeat(400)],
    ])('disables OK, hides the size and shows the error for %s input', (_, value) => {
      const { chooseUnit, getByLabelText, getByText, okButton, onOk, queryByText } = renderDialog(4);

      chooseUnit(t.custom);

      const input = getByLabelText(t.custom_scale);

      fireEvent.change(input, { target: { value } });
      expect(okButton()).toBeDisabled();
      expect(queryByText(/Size after import/)).not.toBeInTheDocument();
      expect(input).toHaveAttribute('aria-invalid', 'true');
      expect(input).toHaveAccessibleDescription(t.invalid_scale);
      expect(getByText(t.invalid_scale)).toBeInTheDocument();
      fireEvent.click(okButton());
      expect(onOk).not.toHaveBeenCalled();

      fireEvent.change(input, { target: { value: '3' } });
      expect(okButton()).toBeEnabled();
      expect(getByText('Size after import (width × height): 6 × 3 mm')).toBeInTheDocument();
    });

    it('keeps the custom value when switching away and back', () => {
      const { chooseUnit, getByLabelText, queryByLabelText } = renderDialog(4);

      chooseUnit(t.custom);
      fireEvent.change(getByLabelText(t.custom_scale), { target: { value: '7' } });
      chooseUnit(t.cm);
      expect(queryByLabelText(t.custom_scale)).not.toBeInTheDocument();
      chooseUnit(t.custom);
      expect(getByLabelText(t.custom_scale)).toHaveValue('7');
    });
  });

  it('shows one zero dimension for a straight line', () => {
    const { getByText } = renderDialog(4, { height: 0, width: 2 });

    expect(getByText('Size after import (width × height): 2 × 0 mm')).toBeInTheDocument();
  });

  it('allows OK without a preview when the drawing could not be measured', () => {
    const { okButton, onOk, queryByText } = renderDialog(4, null);

    expect(queryByText(/Size after import/)).not.toBeInTheDocument();
    fireEvent.click(okButton());
    expect(onOk).toHaveBeenCalledWith({ factor: 1, omitCenterlines: false });
  });
});

describe('test parseScale', () => {
  it('accepts the locale decimal separator and a dot', () => {
    expect(parseScale('2,5', ',')).toBe(2.5);
    expect(parseScale('2.5', ',')).toBe(2.5);
    expect(parseScale(' .5 ', '.')).toBe(0.5);
  });

  it('rejects malformed, zero, negative and overflowing values', () => {
    expect(parseScale('2,5', '.')).toBeNull();
    expect(parseScale('0', '.')).toBeNull();
    expect(parseScale('-2', '.')).toBeNull();
    expect(parseScale('1e3', '.')).toBeNull();
    expect(parseScale('9'.repeat(400), '.')).toBeNull();
  });
});

test('editing a custom scale hides stale gaps without discarding endpoint inspection and zoom', async () => {
  const endpoints = inspectEndpoints({
    entities: [
      {
        type: 'LWPOLYLINE',
        vertices: [
          { x: 0, y: 0 },
          { x: 2, y: 0 },
        ],
      },
    ],
  });
  const { findByRole, getByLabelText, getByRole, getByText, queryByRole } = render(
    <DxfUnitDialog bbox={bbox} endpoints={endpoints} insunits={9} onCancel={jest.fn()} onOk={jest.fn()} />,
  );

  fireEvent.click(getByText(/Check endpoints/));
  fireEvent.click(await findByRole('button', { name: i18n.lang.topbar.menu.zoom_in }));

  const scale = getByLabelText(t.custom_scale);

  fireEvent.change(scale, { target: { value: '' } });
  expect(queryByRole('img', { name: /mm/ })).toBeNull();
  fireEvent.change(scale, { target: { value: '3' } });
  expect(getByRole('img', { name: /6.00 mm/ }).closest('details')).toHaveProperty('open', true);
  expect(getByRole('button', { name: i18n.lang.topbar.menu.zoom_out })).toHaveAttribute('aria-pressed', 'true');
});
