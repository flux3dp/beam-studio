import React, { useEffect, useRef, useState } from 'react';

import { DeleteFilled, PlusCircleFilled } from '@ant-design/icons';
import type { InputRef } from 'antd';
import { Button, InputNumber, Space, Table, theme } from 'antd';

import Alert from '@core/app/actions/alert-caller';
import AlertConstants from '@core/app/constants/alert-constants';
import type { ColorConfig } from '@core/app/constants/color-constants';
import { colorConfigMax, DefaultColorConfigs } from '@core/app/constants/color-constants';
import DraggableModal from '@core/app/widgets/DraggableModal';
import Input from '@core/app/widgets/Input';
import InputKeyWrapper from '@core/app/widgets/InputKeyWrapper';
import normalizeLayerColor from '@core/helpers/color/normalizeLayerColor';
import { PLAIN_NUMBER } from '@core/helpers/evaluateExpression';
import useI18n from '@core/helpers/useI18n';
import storage from '@core/implementations/storage';
import type { Storage } from '@core/interfaces/IStorage';

import AddColorConfigModal from './AddColorConfigModal';

type Palette = Storage['layer-color-config'];

interface Props {
  draft?: { config?: Palette; onDone: (config: Palette) => void };
  onClose: () => void;
}

interface EditableCellProps {
  borderColor: string;
  children: React.ReactNode;
  dataIndex: keyof ColorConfig;
  editable: boolean;
  handleSave: (record: DataType) => void;
  max: number;
  min: number;
  record: DataType;
  title: React.ReactNode;
  unit: string;
}

const parseCell = (raw: string, unit: string) => {
  const text = raw.trim();
  const value = unit && text.endsWith(unit) ? text.slice(0, -unit.length).trim() : text;

  return PLAIN_NUMBER.test(value) ? Number(value) : Number.NaN;
};

const PAGE_SIZE = 8;

const EditableCell = ({
  borderColor,
  children,
  dataIndex,
  editable,
  handleSave,
  max,
  min,
  record,
  title,
  unit,
  ...restProps
}: EditableCellProps) => {
  const [editing, setEditing] = useState(false);
  // Using InputRef for both Input and InputNumber as they share the focus() method
  const inputRef = useRef<InputRef>(null) as React.MutableRefObject<InputRef>;

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
    }
  }, [editing]);

  let childNode = children;

  if (editable) {
    if (!editing) {
      childNode = (
        <div
          aria-label={String(title)}
          className="editable-cell-value-wrap"
          onClick={() => setEditing(true)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' && event.key !== ' ') return;

            event.preventDefault();
            event.stopPropagation();
            setEditing(true);
          }}
          role="button"
          style={{ cursor: 'text', whiteSpace: 'nowrap' }}
          tabIndex={0}
        >
          {children}
          &nbsp;
          {unit}
        </div>
      );
    } else if (dataIndex === 'color') {
      // Enter and focus changes commit the same value exactly once.
      childNode = (
        <Input
          aria-label={String(title)}
          defaultValue={record.color}
          onBlur={(event) => {
            setEditing(false);
            handleSave({ ...record, color: event.target.value });
          }}
          onPressEnter={() => inputRef.current?.blur()}
          ref={inputRef}
          size="small"
        />
      );
    } else {
      childNode = (
        <InputNumber
          aria-label={String(title)}
          defaultValue={record[dataIndex]}
          formatter={(value, info) => (info.userTyping ? info.input : `${value} ${unit}`)}
          keyboard
          max={max}
          min={min}
          onBlur={(event) => {
            const value = parseCell(event.target.value, unit);

            setEditing(false);

            if (!Number.isFinite(value)) return;

            const bounded = Math.min(max, Math.max(min, value));

            handleSave({ ...record, [dataIndex]: dataIndex === 'repeat' ? Math.round(bounded) : bounded });
          }}
          onPressEnter={() => inputRef.current?.blur()}
          parser={(value) => parseCell(value ?? '', unit)}
          ref={inputRef as any}
          size="small"
        />
      );
    }
  }

  return (
    <td {...restProps}>
      <InputKeyWrapper inputRef={inputRef}>
        <div
          onKeyDown={(event) => {
            if (editing && event.key === 'Escape') {
              event.stopPropagation();
              setEditing(false);
            }
          }}
          style={{ alignItems: 'center', display: 'flex' }}
        >
          {dataIndex === 'color' && (
            <div
              aria-hidden
              style={{
                backgroundColor: normalizeLayerColor(record.color) ?? undefined,
                border: `1px solid ${borderColor}`,
                borderRadius: 4,
                flex: '0 0 14px',
                height: 14,
                marginInlineEnd: 8,
              }}
            />
          )}
          {childNode}
        </div>
      </InputKeyWrapper>
    </td>
  );
};

type DataType = ColorConfig & { key: React.Key };
type ColumnTypes = Exclude<Parameters<typeof Table<DataType>>[0]['columns'], undefined>;

const LayerColorConfigPanel = (props: Props): React.JSX.Element => {
  const {
    beambox: { layer_color_config_panel: t },
    buttons,
    global: tGlobal,
    topbar: { menu },
  } = useI18n();
  const { token } = theme.useToken();
  const [displayAddPanel, setDisplayAddPanel] = useState(false);
  const { draft, onClose } = props;
  const [page, setPage] = useState(1);
  const nextKey = useRef(0);
  const toRow = (row: ColorConfig): DataType => ({ ...row, key: nextKey.current++ });
  const [dataSource, setDataSource] = useState<DataType[]>(() => {
    const config = draft ? draft.config : storage.get('layer-color-config');

    return (Array.isArray(config?.array) ? config.array : DefaultColorConfigs).map(toRow);
  });

  const handleDelete = (key: React.Key) => {
    setDataSource((rows) => rows.filter((item) => item.key !== key));
  };

  const checkColor = (input: string, key?: React.Key) => {
    const color = normalizeLayerColor(input);

    if (color && !dataSource.some((row) => row.key !== key && normalizeLayerColor(row.color) === color)) return color;

    Alert.popUp({ message: color ? t.in_use : t.no_input, type: AlertConstants.SHOW_POPUP_ERROR });

    return null;
  };

  const handleSave = (row: DataType) => {
    const color = checkColor(row.color, row.key);

    if (color) setDataSource((rows) => rows.map((item) => (item.key === row.key ? { ...row, color } : item)));
  };

  const columns: Array<
    ColumnTypes[number] & {
      dataIndex: string;
      editable?: boolean;
      max?: number;
      min?: number;
      unit?: string;
    }
  > = [
    {
      dataIndex: 'color',
      editable: true,
      title: t.color,
      width: '108px',
    },
    {
      dataIndex: 'speed',
      editable: true,
      max: colorConfigMax.speed,
      min: 0,
      title: t.speed,
      unit: 'mm/s',
      width: '60px',
    },
    {
      dataIndex: 'power',
      editable: true,
      max: colorConfigMax.power,
      min: 0,
      title: t.power,
      unit: '%',
      width: '52px',
    },
    {
      dataIndex: 'repeat',
      editable: true,
      max: colorConfigMax.repeat,
      min: 0,
      title: t.repeat,
      unit: '',
      width: '46px',
    },
    {
      dataIndex: 'operation',
      fixed: 'right' as const,
      render: (_: unknown, record: DataType) => (
        <Button
          aria-label={`${menu.delete} ${record.color}`}
          icon={<DeleteFilled />}
          onClick={() => handleDelete(record.key)}
          size="small"
          type="text"
        />
      ),
      title: '',
      width: '42px',
    },
  ].map((col) => {
    if (!col.editable) {
      return col;
    }

    return {
      ...col,
      onCell: (record: DataType) => ({
        borderColor: token.colorBorder,
        record,
        ...col,
        handleSave,
      }),
    };
  });

  const onResetDefault = () => {
    Alert.popUp({
      buttonType: AlertConstants.YES_NO,
      message: t.sure_to_reset,
      onYes: () => {
        setPage(1);
        setDataSource(DefaultColorConfigs.map(toRow));
      },
    });
  };

  const onSave = () => {
    const array: ColorConfig[] = [];
    const dict: Palette['dict'] = {};

    // Old versions could save duplicate colors and stale table keys.
    for (const row of dataSource) {
      const color = normalizeLayerColor(row.color);

      if (!color || color in dict) {
        Alert.popUp({ message: color ? t.in_use : t.no_input, type: AlertConstants.SHOW_POPUP_ERROR });

        return;
      }

      dict[color] = array.length;
      array.push({ color, power: row.power, repeat: row.repeat, speed: row.speed });
    }

    if (draft) draft.onDone({ array, dict });
    else storage.set('layer-color-config', { array, dict });

    onClose();
  };

  const renderFooter = () => [
    <Button key="reset" onClick={onResetDefault} type="dashed">
      {t.default}
    </Button>,
    <Button key="cancel" onClick={onClose}>
      {tGlobal.cancel}
    </Button>,
    <Button key="save" onClick={onSave} type="primary">
      {draft ? buttons.done : tGlobal.save}
    </Button>,
  ];

  const handleAddConfig = (config: ColorConfig) => {
    const color = checkColor(config.color);

    if (!color) return;

    const entry = toRow({ ...config, color });

    setPage(Math.floor(dataSource.length / PAGE_SIZE) + 1);
    setDataSource((prev) => [...prev, entry]);
    setDisplayAddPanel(false);
  };

  return (
    <DraggableModal footer={renderFooter()} onCancel={onClose} open title={t.layer_color_config}>
      <Space direction="vertical" style={{ width: '100%' }}>
        <Button onClick={() => setDisplayAddPanel(true)} type="primary">
          <PlusCircleFilled />
          {t.add_config}
        </Button>
        <Table
          bordered
          columns={columns as ColumnTypes}
          components={{
            body: {
              cell: EditableCell,
            },
          }}
          dataSource={dataSource}
          pagination={{
            current: Math.min(page, Math.ceil(dataSource.length / PAGE_SIZE) || 1),
            hideOnSinglePage: true,
            onChange: setPage,
            pageSize: PAGE_SIZE,
            showSizeChanger: false,
          }}
          rowClassName={() => 'editable-row'}
          scroll={{ x: 'max-content' }}
          size="small"
        />
        {displayAddPanel && (
          <AddColorConfigModal handleAddConfig={handleAddConfig} onClose={() => setDisplayAddPanel(false)} />
        )}
      </Space>
    </DraggableModal>
  );
};

export default LayerColorConfigPanel;
