import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import i18n from '@core/helpers/i18n';

import RadioSelectDialog from './RadioSelectDialog';

test('preserves selection and cancel behavior for callers without supplementary content', () => {
  const onOk = jest.fn();
  const onCancel = jest.fn();
  const { getByRole, queryByRole } = render(
    <RadioSelectDialog
      defaultValue="laser"
      onCancel={onCancel}
      onOk={onOk}
      options={[
        { label: 'Laser', value: 'laser' },
        { label: 'Printing', value: 'printing' },
      ]}
      title="Module"
    />,
  );

  expect(queryByRole('link')).not.toBeInTheDocument();
  expect(getByRole('radio', { name: 'Laser' })).toBeChecked();
  fireEvent.click(getByRole('radio', { name: 'Printing' }));
  fireEvent.click(getByRole('button', { name: i18n.lang.alert.cancel }));
  expect(onCancel).toHaveBeenCalledTimes(1);
  expect(onOk).not.toHaveBeenCalled();
});

test('renders no option descriptions and no group labelling for callers without them', () => {
  const { container, getByRole } = render(
    <RadioSelectDialog
      defaultValue="laser"
      onCancel={jest.fn()}
      onOk={jest.fn()}
      options={[
        { label: 'Laser', value: 'laser' },
        { label: 'Printing', value: 'printing' },
      ]}
      title="Module"
    />,
  );

  expect(getByRole('radio', { name: 'Laser' })).not.toHaveAttribute('aria-describedby');
  expect(document.querySelector('.ant-radio-group')).not.toHaveAttribute('aria-labelledby');
  expect(document.querySelector('.option-description')).toBeNull();
  expect(container).toBeInTheDocument();
});

test('explains each option under its label and starts on the selected one', () => {
  const onOk = jest.fn();
  const { getByRole } = render(
    <RadioSelectDialog
      defaultValue="color"
      onCancel={jest.fn()}
      onOk={onOk}
      options={[
        { description: 'Keep the layers of the file.', label: 'By source layer', value: 'layer' },
        { description: 'One layer per color.', label: 'By color', value: 'color' },
        { label: 'Single Layer', value: 'nolayer' },
      ]}
      title="Choose how to layer the artwork"
    />,
  );

  expect(getByRole('radiogroup', { name: 'Choose how to layer the artwork' })).toBeInTheDocument();
  expect(getByRole('radio', { name: 'By source layer' })).toHaveAccessibleDescription('Keep the layers of the file.');
  expect(getByRole('radio', { name: 'By color' })).toHaveAccessibleDescription('One layer per color.');
  expect(getByRole('radio', { name: 'Single Layer' })).not.toHaveAttribute('aria-describedby');
  expect(getByRole('radio', { name: 'By color' })).toHaveFocus();
  fireEvent.click(getByRole('radio', { name: 'By source layer' }));
  fireEvent.click(getByRole('button', { name: i18n.lang.alert.ok }));
  expect(onOk).toHaveBeenCalledTimes(1);
  expect(onOk).toHaveBeenCalledWith('layer');
});
