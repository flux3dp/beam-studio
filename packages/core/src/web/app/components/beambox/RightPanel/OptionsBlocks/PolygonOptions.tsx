import React, { use, useEffect } from 'react';

import OptionPanelIcons from '@core/app/icons/option-panel/OptionPanelIcons';
import { useIsMobile } from '@core/app/stores/screenStore';
import HistoryCommandFactory from '@core/app/svgedit/history/HistoryCommandFactory';
import undoManager from '@core/app/svgedit/history/undoManager';
import { updatePolygonSides } from '@core/app/svgedit/polygon';
import { MAX_POLYGON_SIDES } from '@core/app/svgedit/polygon/limits';
import useI18n from '@core/helpers/useI18n';

import { ObjectPanelContext } from '../contexts/ObjectPanelContext';
import ObjectPanelItem from '../ObjectPanelItem';

import OptionsInput from './OptionsInput';
import styles from './PolygonOptions.module.scss';

interface Props {
  elem: Element;
  sideControl?: { onChange: (sides: number) => void; value: number };
}

function PolygonOptions({ elem, sideControl }: Props): React.JSX.Element {
  const { polygonSides } = use(ObjectPanelContext);
  const [sides, setSides] = React.useState(sideControl?.value ?? (polygonSides || 5));
  const isMobile = useIsMobile();
  const lang = useI18n().beambox.right_panel.object_panel.option_panel;

  useEffect(() => {
    if (sideControl) setSides(sideControl.value);
    else if (polygonSides) setSides(polygonSides);
  }, [polygonSides, sideControl]);

  const handleSideChange = (val: null | number) => {
    if (val === null || !Number.isFinite(val)) return;

    const next = Math.min(MAX_POLYGON_SIDES, Math.max(Math.round(val), 3));

    if (next === sides) return;

    if (sideControl) {
      sideControl.onChange(next);
      setSides(next);

      return;
    }

    const batchCmd = HistoryCommandFactory.createBatchCommand('Change Polygon Sides');

    updatePolygonSides(elem, next - sides, { parentCmd: batchCmd });

    if (!batchCmd.isEmpty()) {
      undoManager.addCommandToHistory(batchCmd);
    }

    setSides(Number.parseInt(elem.getAttribute('sides') || `${next}`, 10));
  };

  const renderSides = () =>
    isMobile ? (
      <ObjectPanelItem.Number
        decimal={0}
        id="polygon-sides"
        label={lang.sides}
        max={MAX_POLYGON_SIDES}
        min={3}
        unit=""
        updateValue={handleSideChange}
        value={sides}
      />
    ) : (
      <div className={styles['polygon-sides']} key="polygon-sides">
        <div className={styles.label} title={lang.sides}>
          <OptionPanelIcons.PolygonSide />
        </div>
        <OptionsInput
          id="polygon-sides"
          max={MAX_POLYGON_SIDES}
          min={3}
          onChange={handleSideChange}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || !['ArrowDown', 'ArrowUp'].includes(event.key)) return;

            // InputNumber otherwise steps from the last committed side count and drops the typed edit.
            event.preventDefault();
            event.stopPropagation();

            const draft = event.currentTarget.value.trim();
            const base = draft && Number.isFinite(Number(draft)) ? Number(draft) : sides;
            const step = event.shiftKey ? 10 : 1;

            handleSideChange(base + (event.key === 'ArrowUp' ? step : -step));
          }}
          precision={0}
          value={sides}
          width={80}
        />
      </div>
    );

  return isMobile ? renderSides() : <div>{renderSides()}</div>;
}

export default PolygonOptions;
