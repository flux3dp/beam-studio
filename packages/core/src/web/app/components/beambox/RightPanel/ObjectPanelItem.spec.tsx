import React from 'react';

import { fireEvent, render, waitFor } from '@testing-library/react';

import { useScreenStore } from '@core/app/stores/screenStore';
import { ObjectPanelContextProvider } from './contexts/ObjectPanelContext';

const mockOnClick1 = jest.fn();
const mockOnClick2 = jest.fn();
const mockUpdateValue = jest.fn();

const getSVGAsync = jest.fn();

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync,
}));

const distHori = jest.fn();
const distVert = jest.fn();
const groupSelectedElements = jest.fn();
const ungroupSelectedElement = jest.fn();

getSVGAsync.mockImplementation((callback) => {
  callback({
    Editor: {
      distHori,
      distVert,
      groupSelectedElements,
      ungroupSelectedElement,
    },
  });
});

const mockActions = [
  { icon: <span>mock icon 1</span>, label: 'mock action 1', onClick: mockOnClick1 },
  { disabled: true, icon: <span>mock icon 2</span>, label: 'mock action 2', onClick: mockOnClick2 },
];

const mockUseStorageStore = jest.fn();
const mockStorage = { isInch: false };

jest.mock('@core/app/stores/storageStore', () => ({
  useStorageStore: mockUseStorageStore,
}));

import ObjectPanelItem from './ObjectPanelItem';

const MockNumberItem = ({
  decimal,
  id,
  unit,
  ...optIns
}: Pick<React.ComponentProps<typeof ObjectPanelItem.Number>, 'hint' | 'step' | 'suffix' | 'valueText'> & {
  decimal?: number;
  id: string;
  unit?: string;
}) => {
  const [value, setValue] = React.useState(1);

  return (
    <ObjectPanelContextProvider>
      <ObjectPanelItem.Mask />
      <ObjectPanelItem.Number
        {...optIns}
        decimal={decimal}
        id={id}
        label="mock-label"
        max={50}
        unit={unit}
        updateValue={(val) => {
          mockUpdateValue(val);
          setValue(val);
        }}
        value={value}
      />
    </ObjectPanelContextProvider>
  );
};

const MockSelect = ({
  description,
  options,
}: {
  description?: string;
  options: Array<{
    description?: string;
    disabled?: boolean;
    label: React.JSX.Element | string;
    value: number | string;
  }>;
}) => {
  const [value, setValue] = React.useState<number | string>(1);

  return (
    <ObjectPanelContextProvider>
      <ObjectPanelItem.Mask />
      <ObjectPanelItem.Select
        description={description}
        id="mock-select"
        label="mock-label"
        onChange={(val) => {
          mockUpdateValue(val);
          setValue(val);
        }}
        options={options}
        selected={{ label: `display label ${value}`, value }}
      />
    </ObjectPanelContextProvider>
  );
};

describe('should render correctly', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    useScreenStore.setState({ isMobile: true });
    mockUseStorageStore.mockImplementation((selector?) => (selector ? selector(mockStorage) : mockStorage));
    mockStorage.isInch = false;
  });

  test('divider', () => {
    const { container } = render(<ObjectPanelItem.Divider />);

    expect(container).toMatchSnapshot();
  });

  describe('basic item', () => {
    test('disabled', () => {
      const { container } = render(
        <ObjectPanelItem.Item
          content={<div>mock content</div>}
          disabled
          id="mock-item"
          label="mock-label"
          onClick={mockOnClick1}
        />,
      );

      expect(container).toMatchSnapshot();
    });

    test('not disabled', () => {
      const { container } = render(
        <ObjectPanelContextProvider>
          <ObjectPanelItem.Item
            content={<div>mock content</div>}
            id="mock-item"
            label="mock-label"
            onClick={mockOnClick1}
          />
        </ObjectPanelContextProvider>,
      );

      expect(container).toMatchSnapshot();
      expect(mockOnClick1).toHaveBeenCalledTimes(0);
      fireEvent.click(container.querySelector('div.object-panel-item'));
      expect(mockOnClick1).toHaveBeenCalledTimes(1);
      expect(container.querySelector('div.object-panel-item')).toHaveClass('active');
    });
  });

  describe('action list', () => {
    test('disabled', () => {
      const { container } = render(
        <ObjectPanelItem.ActionList
          actions={mockActions}
          content={<div>mock content</div>}
          disabled
          id="mock-action-list"
          label="mock-label"
        />,
      );

      expect(container).toMatchSnapshot();
    });

    test('not disabled', async () => {
      const { baseElement, container, getByText } = render(
        <ObjectPanelContextProvider>
          <ObjectPanelItem.ActionList
            actions={mockActions}
            content={<div>mock content</div>}
            id="mock-action-list"
            label="mock-label"
          />
        </ObjectPanelContextProvider>,
      );

      fireEvent.click(container.querySelector('div.object-panel-item'));
      expect(baseElement).toMatchSnapshot();
      expect(mockOnClick1).toHaveBeenCalledTimes(0);
      fireEvent.click(getByText('mock action 1'));
      expect(mockOnClick1).toHaveBeenCalledTimes(1);
      expect(baseElement.querySelector('div.action')).toHaveClass('active');
      await waitFor(() => expect(baseElement.querySelector('div.action')).not.toHaveClass('active'), { timeout: 2000 });
      fireEvent.click(getByText('mock action 2'));
      expect(mockOnClick2).toHaveBeenCalledTimes(0);
      expect(baseElement.querySelectorAll('div.action')[1]).not.toHaveClass('active');
    });
  });

  describe('number item', () => {
    test('when unit is mm', async () => {
      const { baseElement, container, getByText } = render(<MockNumberItem id="mock-number-item-mm" />);

      expect(container).toMatchSnapshot();

      const mask = baseElement.querySelector('div.mask');
      const objectPanelItem = baseElement.querySelector('div.object-panel-item');
      const displayBtn = baseElement.querySelector('button.number-item');

      expect(mask).toHaveClass('hide');
      expect(displayBtn).toHaveTextContent('1');
      expect(objectPanelItem).not.toHaveClass('active');
      fireEvent.click(objectPanelItem);
      expect(mask).not.toHaveClass('hide');
      expect(objectPanelItem).toHaveClass('active');
      expect(baseElement).toMatchSnapshot();
      expect(mockUpdateValue).toHaveBeenCalledTimes(0);

      fireEvent.click(baseElement.querySelectorAll('.step-buttons button')[1]);
      expect(mockUpdateValue).toHaveBeenCalledTimes(1);
      expect(mockUpdateValue).toHaveBeenNthCalledWith(1, 2);
      expect(displayBtn).toHaveTextContent('2');

      fireEvent.click(getByText('8'));
      expect(mockUpdateValue).toHaveBeenCalledTimes(2);
      expect(mockUpdateValue).toHaveBeenNthCalledWith(2, 28);
      expect(displayBtn).toHaveTextContent('28');

      fireEvent.click(getByText('.'));
      expect(mockUpdateValue).toHaveBeenCalledTimes(3);
      expect(mockUpdateValue).toHaveBeenNthCalledWith(3, 28);
      expect(displayBtn).toHaveTextContent('28.');
      expect(getByText('.').parentElement).toHaveClass('adm-button-disabled');

      fireEvent.click(getByText('5'));
      expect(mockUpdateValue).toHaveBeenCalledTimes(4);
      expect(mockUpdateValue).toHaveBeenNthCalledWith(4, 28.5);
      expect(displayBtn).toHaveTextContent('28.5');

      fireEvent.click(getByText('3'));
      expect(mockUpdateValue).toHaveBeenCalledTimes(5);
      expect(mockUpdateValue).toHaveBeenNthCalledWith(5, 28.53);
      expect(displayBtn).toHaveTextContent('28.53');
      expect(getByText('1').parentElement).toHaveClass('adm-button-disabled');

      fireEvent.click(baseElement.querySelectorAll('.step-buttons button')[0]);
      expect(mockUpdateValue).toHaveBeenCalledTimes(6);
      expect(mockUpdateValue).toHaveBeenNthCalledWith(6, 27.53);
      expect(displayBtn).toHaveTextContent('27.53');

      fireEvent.click(baseElement.querySelectorAll('.input-keys button')[11]);
      expect(mockUpdateValue).toHaveBeenCalledTimes(7);
      expect(mockUpdateValue).toHaveBeenNthCalledWith(7, 27.5);
      expect(displayBtn).toHaveTextContent('27.5');

      fireEvent.click(mask);
      expect(mask).toHaveClass('hide');
      expect(baseElement.querySelector('.adm-popover')).toHaveClass('adm-popover-hidden');
      expect(objectPanelItem).not.toHaveClass('active');
      expect(displayBtn).toHaveTextContent('27.5');
    });

    test('when unit is inch', async () => {
      mockStorage.isInch = true;

      const { baseElement, container, getByText } = render(<MockNumberItem id="mock-number-item-inch" />);

      expect(container).toMatchSnapshot();

      const mask = baseElement.querySelector('div.mask');
      const objectPanelItem = baseElement.querySelector('div.object-panel-item');
      const displayBtn = baseElement.querySelector('button.number-item');

      expect(mask).toHaveClass('hide');
      expect(displayBtn).toHaveTextContent('0.0394');
      expect(objectPanelItem).not.toHaveClass('active');
      fireEvent.click(objectPanelItem);
      expect(mask).not.toHaveClass('hide');
      expect(objectPanelItem).toHaveClass('active');
      expect(mockUpdateValue).toHaveBeenCalledTimes(0);

      expect(getByText('.').parentElement).toHaveClass('adm-button-disabled');
      expect(getByText('1').parentElement).toHaveClass('adm-button-disabled');
      fireEvent.click(baseElement.querySelectorAll('.input-keys button')[11]);
      expect(mockUpdateValue).toHaveBeenCalledTimes(1);
      expect(mockUpdateValue).toHaveBeenNthCalledWith(1, 0.9906);
      expect(displayBtn).toHaveTextContent('0.039');
      expect(getByText('.').parentElement).toHaveClass('adm-button-disabled');
      expect(getByText('1').parentElement).not.toHaveClass('adm-button-disabled');

      fireEvent.click(baseElement.querySelectorAll('.step-buttons button')[1]);
      expect(mockUpdateValue).toHaveBeenCalledTimes(2);
      expect(mockUpdateValue).toHaveBeenNthCalledWith(2, 26.3906);
      expect(displayBtn).toHaveTextContent('1.039');

      fireEvent.click(getByText('0'));
      expect(mockUpdateValue).toHaveBeenCalledTimes(3);
      expect(mockUpdateValue).toHaveBeenNthCalledWith(3, 26.3906);
      expect(displayBtn).toHaveTextContent('1.0390');
      expect(getByText('1').parentElement).toHaveClass('adm-button-disabled');

      fireEvent.click(mask);
      expect(mask).toHaveClass('hide');
      expect(baseElement.querySelector('.adm-popover')).toHaveClass('adm-popover-hidden');
      expect(objectPanelItem).not.toHaveClass('active');
      expect(displayBtn).toHaveTextContent('1.0390');
    });

    test('when unit is degree', async () => {
      mockStorage.isInch = true;

      const { baseElement, container } = render(<MockNumberItem id="mock-number-item-angle" unit="degree" />);

      expect(container).toMatchSnapshot();

      const mask = baseElement.querySelector('div.mask');
      const objectPanelItem = baseElement.querySelector('div.object-panel-item');
      const displayBtn = baseElement.querySelector('button.number-item');

      expect(mask).toHaveClass('hide');
      expect(displayBtn).toHaveTextContent('1°');
      expect(objectPanelItem).not.toHaveClass('active');
      fireEvent.click(objectPanelItem);
      expect(mask).not.toHaveClass('hide');
      expect(objectPanelItem).toHaveClass('active');
      expect(mockUpdateValue).toHaveBeenCalledTimes(0);

      fireEvent.click(baseElement.querySelectorAll('.step-buttons button')[1]);
      expect(mockUpdateValue).toHaveBeenCalledTimes(1);
      expect(mockUpdateValue).toHaveBeenNthCalledWith(1, 2);
      expect(displayBtn).toHaveTextContent('2°');

      fireEvent.click(mask);
      expect(mask).toHaveClass('hide');
      expect(baseElement.querySelector('.adm-popover')).toHaveClass('adm-popover-hidden');
      expect(objectPanelItem).not.toHaveClass('active');
      expect(displayBtn).toHaveTextContent('2°');
    });

    test('without opt-in suffix', () => {
      const { baseElement } = render(<MockNumberItem id="mock-number-item-plain" />);
      const displayBtn = baseElement.querySelector('button.number-item');

      expect(displayBtn).toHaveTextContent(/^1$/);
      expect(displayBtn).not.toHaveAttribute('aria-label');
    });

    test('with opt-in suffix', () => {
      const { baseElement, rerender } = render(<MockNumberItem id="mock-number-item-suffix" suffix="em" unit="em" />);
      const displayBtn = baseElement.querySelector('button.number-item');

      expect(displayBtn).toHaveTextContent('1em');
      expect(displayBtn.querySelector('[aria-hidden]')).toHaveTextContent('em');
      expect(displayBtn).toHaveAttribute('aria-label', 'mock-label 1 em');

      rerender(<MockNumberItem id="mock-number-item-suffix" suffix="×" unit="" valueText={(val) => `${val} times`} />);
      expect(baseElement.querySelector('button.number-item')).toHaveAttribute('aria-label', 'mock-label 1 times');
    });

    test('with opt-in step and hint', () => {
      const { baseElement, getByText, queryByText } = render(
        <MockNumberItem decimal={1} hint="mock-hint" id="mock-number-item-step" step={0.1} />,
      );
      const objectPanelItem = baseElement.querySelector('div.object-panel-item');
      const displayBtn = baseElement.querySelector('button.number-item');

      expect(queryByText('mock-hint')).toBeNull();
      fireEvent.click(objectPanelItem);
      expect(getByText('mock-hint')).toBeInTheDocument();

      fireEvent.click(baseElement.querySelectorAll('.step-buttons button')[1]);
      fireEvent.click(baseElement.querySelectorAll('.step-buttons button')[1]);
      expect(mockUpdateValue).toHaveBeenNthCalledWith(1, 1.1);
      expect(mockUpdateValue).toHaveBeenNthCalledWith(2, 1.2);
      expect(displayBtn).toHaveTextContent('1.2');

      fireEvent.click(baseElement.querySelectorAll('.step-buttons button')[0]);
      expect(mockUpdateValue).toHaveBeenNthCalledWith(3, 1.1);
    });

    test('when decimal is given', async () => {
      const { baseElement, getByText } = render(<MockNumberItem decimal={3} id="mock-number-item-integer" />);
      const mask = baseElement.querySelector('div.mask');
      const objectPanelItem = baseElement.querySelector('div.object-panel-item');
      const displayBtn = baseElement.querySelector('button.number-item');

      expect(mask).toHaveClass('hide');
      expect(displayBtn).toHaveTextContent('1');
      expect(objectPanelItem).not.toHaveClass('active');
      fireEvent.click(objectPanelItem);
      expect(mask).not.toHaveClass('hide');
      expect(objectPanelItem).toHaveClass('active');
      expect(getByText('.').parentElement).not.toHaveClass('adm-button-disabled');

      fireEvent.click(getByText('.'));
      expect(getByText('.').parentElement).toHaveClass('adm-button-disabled');
      fireEvent.click(getByText('1'));
      fireEvent.click(getByText('1'));
      expect(getByText('1').parentElement).not.toHaveClass('adm-button-disabled');
      fireEvent.click(getByText('1'));
      expect(displayBtn).toHaveTextContent('0.111');
      expect(mockUpdateValue).toHaveBeenCalledTimes(4);
      expect(getByText('1').parentElement).toHaveClass('adm-button-disabled');
    });

    test('when decimal is 0', async () => {
      const { baseElement, getByText } = render(<MockNumberItem decimal={0} id="mock-number-item-integer" />);
      const mask = baseElement.querySelector('div.mask');
      const objectPanelItem = baseElement.querySelector('div.object-panel-item');
      const displayBtn = baseElement.querySelector('button.number-item');

      expect(mask).toHaveClass('hide');
      expect(displayBtn).toHaveTextContent('1');
      expect(objectPanelItem).not.toHaveClass('active');
      fireEvent.click(objectPanelItem);
      expect(mask).not.toHaveClass('hide');
      expect(objectPanelItem).toHaveClass('active');
      expect(getByText('.').parentElement).toHaveClass('adm-button-disabled');
    });

    test('min&max should work', async () => {
      const { baseElement, getByText } = render(<MockNumberItem id="mock-number-item-integer" />);
      const mask = baseElement.querySelector('div.mask');
      const objectPanelItem = baseElement.querySelector('div.object-panel-item');
      const displayBtn = baseElement.querySelector('button.number-item');

      expect(mask).toHaveClass('hide');
      expect(displayBtn).toHaveTextContent('1');
      expect(objectPanelItem).not.toHaveClass('active');
      fireEvent.click(objectPanelItem);
      expect(mask).not.toHaveClass('hide');
      expect(objectPanelItem).toHaveClass('active');
      fireEvent.click(getByText('5'));
      fireEvent.click(getByText('1'));
      expect(displayBtn).toHaveTextContent('51');
      expect(mockUpdateValue).toHaveBeenCalledTimes(2);
      fireEvent.click(mask);
      expect(mask).toHaveClass('hide');
      expect(baseElement.querySelector('.adm-popover')).toHaveClass('adm-popover-hidden');
      expect(objectPanelItem).not.toHaveClass('active');
      expect(mockUpdateValue).toHaveBeenCalledTimes(3);
      expect(displayBtn).toHaveTextContent('50');
    });
    test('shows a note in the keypad', () => {
      const { baseElement, getByText } = render(
        <ObjectPanelContextProvider>
          <ObjectPanelItem.Mask />
          <ObjectPanelItem.Number id="mock-number-item-note" label="mock-label" note="mock note" value={0} />
        </ObjectPanelContextProvider>,
      );

      fireEvent.click(baseElement.querySelector('div.object-panel-item'));
      expect(getByText('mock note').closest('.note')).not.toBeNull();
    });
  });

  describe('select', () => {
    test('with only one option', () => {
      const { container } = render(<MockSelect options={[{ label: 'option-1', value: 1 }]} />);

      expect(container).toMatchSnapshot();
    });

    test('with multiple options', async () => {
      mockStorage.isInch = true;

      const { baseElement, container, getByText } = render(
        <MockSelect
          options={[
            { label: 'option-1', value: 1 },
            { label: 'option-2', value: 2 },
          ]}
        />,
      );

      expect(container).toMatchSnapshot();

      const mask = baseElement.querySelector('div.mask');
      const objectPanelItem = baseElement.querySelector('div.object-panel-item');
      const displayContent = baseElement.querySelector('.selected-content');

      expect(mask).toHaveClass('hide');
      expect(displayContent).toHaveTextContent('display label 1');
      expect(objectPanelItem).not.toHaveClass('active');
      fireEvent.click(objectPanelItem);
      expect(mask).not.toHaveClass('hide');
      expect(objectPanelItem).toHaveClass('active');
      expect(mockUpdateValue).toHaveBeenCalledTimes(0);
      expect(getByText('option-1').parentElement).toHaveClass('active');
      expect(getByText('option-2').parentElement).not.toHaveClass('active');

      fireEvent.click(getByText('option-2'));
      expect(mockUpdateValue).toHaveBeenCalledTimes(1);
      expect(mockUpdateValue).toHaveBeenNthCalledWith(1, 2);
      expect(displayContent).toHaveTextContent('display label 2');
      await waitFor(() => expect(objectPanelItem).not.toHaveClass('active'));
      expect(baseElement.querySelector('.adm-popover')).toHaveClass('adm-popover-hidden');
      expect(mask).toHaveClass('hide');

      fireEvent.click(objectPanelItem);
      expect(mask).not.toHaveClass('hide');
      expect(objectPanelItem).toHaveClass('active');
      expect(getByText('option-1').parentElement).not.toHaveClass('active');
      expect(getByText('option-2').parentElement).toHaveClass('active');
    });

    test('an opt-in description sits above the options and describes the button', () => {
      const { baseElement, getByText } = render(
        <MockSelect
          description="mock description"
          options={[
            { label: 'option-1', value: 1 },
            { label: 'option-2', value: 2 },
          ]}
        />,
      );

      fireEvent.click(baseElement.querySelector('div.object-panel-item'));

      const description = getByText('mock description');

      expect(description.nextElementSibling).toBe(getByText('option-1').parentElement);
      expect(baseElement.querySelector('.select-button')).toHaveAttribute('aria-describedby', description.id);
    });

    test('a disabled option shows its reason and cannot be chosen', () => {
      const { baseElement, getByText } = render(
        <MockSelect
          options={[
            { label: 'option-1', value: 1 },
            { description: 'mock reason', disabled: true, label: 'option-2', value: 2 },
          ]}
        />,
      );

      fireEvent.click(baseElement.querySelector('div.object-panel-item'));

      const option = getByText('option-2').parentElement;
      const reason = getByText('mock reason');

      expect(option).toHaveAttribute('aria-disabled', 'true');
      expect(option).toHaveAttribute('aria-describedby', reason.id);
      expect(option).toHaveClass('disabled');
      fireEvent.click(getByText('option-2'));
      expect(mockUpdateValue).not.toHaveBeenCalled();
      expect(getByText('option-1').parentElement).not.toHaveAttribute('aria-disabled');
    });
  });
});
