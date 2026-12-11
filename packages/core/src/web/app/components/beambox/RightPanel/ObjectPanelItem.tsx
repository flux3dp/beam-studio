/* eslint-disable reactRefresh/only-export-components */
import React, { use, useEffect, useMemo, useRef } from 'react';

import Icon, { DownOutlined, ExclamationCircleOutlined } from '@ant-design/icons';
import { Button, Divider, Popover } from 'antd-mobile';
import classNames from 'classnames';

import ObjectPanelIcons from '@core/app/icons/object-panel/ObjectPanelIcons';
import { useIsMobile } from '@core/app/stores/screenStore';
import { useStorageStore } from '@core/app/stores/storageStore';
import units from '@core/helpers/units';

import { ObjectPanelContext } from './contexts/ObjectPanelContext';
import styles from './ObjectPanelItem.module.scss';

interface Props {
  /** Makes the item a keyboard-operable button with this name (when the visible label is shortened) */
  ariaLabel?: string;
  ariaPressed?: boolean;
  autoClose?: boolean;
  content: React.JSX.Element;
  disabled?: boolean;
  id: string;
  isActive?: boolean;
  label?: React.ReactNode;
  onClick?: () => void;
  ref?: React.Ref<HTMLDivElement>;
}

const ObjectPanelItem = ({
  ariaLabel,
  ariaPressed,
  autoClose = true,
  content,
  disabled,
  id,
  isActive,
  label,
  onClick,
  ref,
}: Props): React.ReactNode => {
  const context = use(ObjectPanelContext);
  const { activeKey, updateActiveKey } = context;

  if (disabled) {
    return null;
  }

  const handleClick = async () => {
    updateActiveKey(id);
    await onClick?.();

    if (autoClose) {
      setTimeout(() => updateActiveKey(null), 300);
    }
  };

  return (
    <div
      aria-pressed={ariaPressed}
      className={classNames(styles['object-panel-item'], {
        [styles.active]: isActive || activeKey === id,
      })}
      id={id}
      onClick={handleClick}
      ref={ref}
      {...(ariaLabel && {
        'aria-label': ariaLabel,
        onKeyDown: (e: React.KeyboardEvent) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleClick();
          }
        },
        role: 'button',
        tabIndex: 0,
      })}
    >
      <div className={styles.main}>{content}</div>
      {label && <div className={styles.label}>{label}</div>}
    </div>
  );
};

interface NumberItemProps {
  decimal?: number;
  hasMultiValue?: boolean;
  /** Opt-in text shown above the keypad while it is open */
  hint?: React.ReactNode;
  id: string;
  label?: React.ReactNode;
  max?: number;
  min?: number;
  /** shown in the keypad below the step buttons */
  note?: string;
  /** Opt-in step of the +/- buttons in the displayed unit, results rounded to the precision; defaults to 1 */
  step?: number;
  /** Opt-in unit shown inside the button after the value, e.g. 'mm' or '×'; no unit conversion is implied */
  suffix?: string;
  unit?: string;
  updateValue?: (val: number) => void;
  value: number;
  /** Spoken value for the button's accessible name when a suffix is shown, e.g. '1.5 times' */
  valueText?: (displayValue: string) => string;
}

const ObjectPanelNumber = ({
  decimal,
  hasMultiValue = false,
  hint,
  id,
  label,
  max = Number.MAX_SAFE_INTEGER,
  min = Number.MIN_SAFE_INTEGER,
  note,
  step,
  suffix,
  unit = 'mm',
  updateValue,
  value = 0,
  valueText,
}: NumberItemProps): React.JSX.Element => {
  const context = use(ObjectPanelContext);
  const { activeKey } = context;
  const isActive = activeKey === id;
  const isDefaultInch = useStorageStore((state) => state.isInch);
  const shouldConvert2Inch = useMemo(() => unit === 'mm' && isDefaultInch, [unit, isDefaultInch]);
  // for unit conversion
  const fakeUnit = shouldConvert2Inch ? 'inch' : 'mm';
  const defaultPrecision = shouldConvert2Inch ? 4 : 2;
  const precision = decimal === undefined ? defaultPrecision : decimal;
  const valueInUnit = (+units.convertUnit(value, fakeUnit, 'mm').toFixed(precision)).toString();
  const [displayValue, setDisplayValue] = React.useState(hasMultiValue ? '-' : valueInUnit);
  const [hasInput, setHasInput] = React.useState(false);
  const onChange = (newValue: string) => {
    setDisplayValue(newValue);
    updateValue?.(units.convertUnit(+newValue || 0, 'mm', fakeUnit));

    if (!hasInput) {
      setHasInput(true);
    }
  };

  React.useEffect(() => {
    if (hasMultiValue) {
      setDisplayValue('-');
    } else if (+displayValue !== +valueInUnit) {
      setDisplayValue(valueInUnit);
    } else if (!isActive) {
      let safeValue = Math.min(value, max);

      safeValue = Math.max(safeValue, min);

      if (safeValue !== value) {
        updateValue?.(safeValue);
      } else if (!displayValue) {
        setDisplayValue('0');
      }
    }
    // eslint-disable-next-line hooks/exhaustive-deps
  }, [hasMultiValue, displayValue, value, valueInUnit, isActive]);

  const isKeyDisabled = (key: string) => {
    if (key === '.') {
      return displayValue.includes('.') || precision === 0;
    }

    return displayValue.split('.')[1]?.length >= precision;
  };
  // '-' stands for values that differ across the selection: there is no number in it to step from
  // or to delete a digit of, and `+'-' || 0` would write 0 to every selected item
  const isMixedDisplay = displayValue === '-';
  const stepValue = (direction: -1 | 1) => {
    const base = isMixedDisplay ? +valueInUnit : +displayValue;

    if (step === undefined) return (base + direction).toString();

    return (+(base + direction * step).toFixed(precision)).toString();
  };
  const NumberKeyboard = () => (
    <>
      {hint && (
        <div className={styles.hint} id={`${id}-hint`}>
          {hint}
        </div>
      )}
      <div className={styles['input-keys']}>
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0'].map((key) => (
          <Button
            disabled={isKeyDisabled(key)}
            key={key}
            onClick={() => {
              if (hasInput) {
                onChange(displayValue + key);
              } else if (key === '.') {
                onChange('0.');
              } else {
                onChange(key);
              }
            }}
            shape="rounded"
          >
            {key}
          </Button>
        ))}
        <Button
          disabled={isMixedDisplay}
          onClick={() => onChange(displayValue.substring(0, displayValue.length - 1))}
          shape="rounded"
        >
          <Icon className={styles.icon} component={ObjectPanelIcons.Delete} />
        </Button>
      </div>
      <div className={styles['step-buttons']}>
        <Button onClick={() => onChange(stepValue(-1))} shape="rounded">
          <Icon className={styles.icon} component={ObjectPanelIcons.Minus} />
        </Button>
        <Button onClick={() => onChange(stepValue(1))} shape="rounded">
          <Icon className={styles.icon} component={ObjectPanelIcons.Plus} />
        </Button>
      </div>
      <div aria-live="polite">
        {note && (
          <div className={styles.note}>
            <ExclamationCircleOutlined aria-hidden className={styles['note-icon']} />
            <span>{note}</span>
          </div>
        )}
      </div>
    </>
  );

  const accessibleName = suffix
    ? [typeof label === 'string' ? label : null, valueText ? valueText(displayValue) : `${displayValue} ${suffix}`]
        .filter(Boolean)
        .join(' ')
    : undefined;

  return (
    <Popover className={styles['number-keyboard']} content={<NumberKeyboard />} visible={isActive}>
      <ObjectPanelItem
        autoClose={false}
        content={
          <Button
            aria-describedby={hint ? `${id}-hint` : undefined}
            aria-label={accessibleName}
            className={styles['number-item']}
            fill="outline"
            shape="rounded"
            size="mini"
          >
            {displayValue}
            {unit === 'degree' && <>&deg;</>}
            {suffix && (
              <span aria-hidden className={styles.suffix}>
                {suffix}
              </span>
            )}
          </Button>
        }
        id={id}
        label={label}
        onClick={() => setHasInput(false)}
      />
    </Popover>
  );
};

interface ActionListProps {
  actions: Array<{
    disabled?: boolean;
    icon: React.JSX.Element;
    label: string;
    onClick: () => void;
  }>;
  content: React.JSX.Element;
  disabled?: boolean;
  id: string;
  label?: string;
}

const ObjectPanelActionList = ({ actions, content, disabled, id, label }: ActionListProps): React.JSX.Element => {
  const context = use(ObjectPanelContext);
  const { activeKey } = context;
  const isActive = activeKey === id;
  const [activeAction, setActiveAction] = React.useState<string[]>([]);
  const ActionList = () => (
    <div>
      {actions.map((action) => (
        <div
          className={classNames(styles.action, {
            [styles.active]: activeAction.includes(action.label),
            [styles.disabled]: action.disabled,
          })}
          key={action.label}
          onClick={() => {
            if (!action.disabled) {
              setActiveAction([...activeAction, action.label]);
              setTimeout(
                () =>
                  setActiveAction((value) => {
                    const idx = value.indexOf(action.label);

                    if (idx !== -1) {
                      value.splice(idx, 1);
                    }

                    return [...value];
                  }),
                1000,
              );
              action.onClick();
            }
          }}
        >
          {action.icon}
          <span className={styles.label}>{action.label}</span>
        </div>
      ))}
    </div>
  );

  return (
    <Popover className={styles['action-list']} content={<ActionList />} visible={isActive}>
      <ObjectPanelItem autoClose={false} content={content} disabled={disabled} id={id} label={label} />
    </Popover>
  );
};

type SelectProps<T extends number | string> = {
  /** Opt-in text above the first option while the list is open, read as the button's description */
  description?: React.ReactNode;
  id: string;
  label?: string;
  onChange: (val: T, option: any) => Promise<void> | void;
  options: Array<
    | {
        /** Opt-in second line under the label, e.g. why the option is disabled */
        description?: React.ReactNode;
        /** Opt-in: shown but cannot be chosen */
        disabled?: boolean;
        label: React.ReactNode;
        value: T;
      }
    | { label: string; type: 'group' }
    | { type: 'divider' }
  >;
  selected?: {
    label: React.ReactNode;
    value: T;
  };
};

const ObjectPanelSelect = <T extends number | string>({
  description,
  id,
  label,
  onChange,
  options,
  selected,
}: SelectProps<T>): React.JSX.Element => {
  const context = use(ObjectPanelContext);
  const { activeKey, updateActiveKey } = context;
  const isActive = activeKey === id;
  const triggerRef = useRef<HTMLDivElement>(null);
  const selectOptions = (
    <div className={styles['select-options']} id={`${id}-options`}>
      {description && (
        <div className={styles.description} id={`${id}-description`}>
          {description}
        </div>
      )}
      {options.map((option, index) => {
        if ('type' in option) {
          if (option.type === 'divider') {
            return <div className={styles['option-divider']} key={index} />;
          }

          if ('label' in option) {
            return (
              <div className={styles['option-label']} key={option.label}>
                {option.label}
              </div>
            );
          }

          return null;
        }

        const descriptionId = option.description ? `${id}-option-${index}-description` : undefined;

        return (
          <div
            aria-describedby={descriptionId}
            aria-disabled={option.disabled || undefined}
            className={classNames(styles.option, {
              [styles.active]: selected?.value === option.value,
              [styles.disabled]: option.disabled,
              [styles['with-description']]: option.description,
            })}
            key={option.value}
            onClick={async () => {
              if (option.disabled) return;

              await onChange(option.value, option);
              updateActiveKey(null);
            }}
          >
            <span>{option.label}</span>
            {option.description && (
              <span className={styles.description} id={descriptionId}>
                {option.description}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );

  useEffect(() => {
    if (!isActive) return;

    const optionsList = document.getElementById(`${id}-options`);
    const trigger = triggerRef.current;

    if (!optionsList || !trigger) return;

    const measure = () => {
      const { bottom, top } = trigger.getBoundingClientRect();
      const viewport = window.visualViewport;
      const viewportTop = viewport?.offsetTop ?? 0;
      const viewportBottom = viewportTop + (viewport?.height ?? window.innerHeight);

      optionsList.style.setProperty('--available-height', `${Math.max(top - viewportTop, viewportBottom - bottom)}px`);
    };

    measure();

    const active = optionsList.querySelector<HTMLElement>(`.${styles.active}`);

    if (active) optionsList.scrollTop = active.offsetTop - 20;

    window.addEventListener('resize', measure);
    window.visualViewport?.addEventListener('resize', measure);

    return () => {
      window.removeEventListener('resize', measure);
      window.visualViewport?.removeEventListener('resize', measure);
    };
  }, [id, isActive]);

  return (
    <Popover className={styles.select} content={selectOptions} visible={isActive}>
      <ObjectPanelItem
        autoClose={false}
        content={
          <Button
            aria-describedby={description ? `${id}-description` : undefined}
            className={styles['select-button']}
            fill="outline"
            shape="rounded"
            size="mini"
          >
            <div className={styles['selected-content']}>
              {selected?.label || ''}
              <DownOutlined />
            </div>
          </Button>
        }
        disabled={options.length <= 1}
        id={id}
        label={label}
        ref={triggerRef}
      />
    </Popover>
  );
};

const ObjectPanelDivider = (): React.JSX.Element => <Divider className={styles.divider} direction="vertical" />;

const ObjectPanelMask = (): React.ReactNode => {
  const { activeKey, updateActiveKey } = use(ObjectPanelContext);
  const isMobile = useIsMobile();

  return isMobile ? (
    <div
      className={classNames(styles.mask, { [styles.hide]: activeKey === null })}
      onClick={() => updateActiveKey(null)}
    />
  ) : null;
};

export default {
  ActionList: ObjectPanelActionList,
  Divider: ObjectPanelDivider,
  Item: ObjectPanelItem,
  Mask: ObjectPanelMask,
  Number: ObjectPanelNumber,
  Select: ObjectPanelSelect,
};
