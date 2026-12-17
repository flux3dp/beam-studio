import React, { useEffect, useState } from 'react';

import { Input, Modal } from 'antd';

import OptionPanelIcons from '@core/app/icons/option-panel/OptionPanelIcons';
import useI18n from '@core/helpers/useI18n';

import { convertPitch, pitchFontMm } from './baseline';
import styles from './SpacingBlock.module.scss';

interface Props {
  element: SVGTextElement;
  fontMm: number;
  onApply: (value: number) => void;
  ratio: number;
}

export default function BaselineConverter({ element, fontMm, onApply, ratio }: Props) {
  const lang = useI18n();
  const t = lang.beambox.right_panel.object_panel.option_panel;
  const [draft, setDraft] = useState<null | string>(null);

  useEffect(() => setDraft(null), [element, fontMm, ratio]);

  const result = convertPitch(fontMm, draft ?? '');
  const apply = () => {
    if (!result || pitchFontMm(element) !== fontMm) return;

    setDraft(null);

    if (ratio !== result.ratio) onApply(result.ratio);
  };

  return (
    <>
      <button
        aria-label={t.line_spacing_convert}
        className={styles.convert}
        id="line-spacing-convert"
        onClick={() => {
          const distance = fontMm * ratio;
          const rounded = distance.toFixed(2);

          // Small type may need a fraction of a hundredth of a millimetre to retain its spacing.
          setDraft(convertPitch(fontMm, rounded)?.ratio === ratio ? rounded : String(Number(distance.toFixed(10))));
        }}
        title={t.line_spacing_convert}
        type="button"
      >
        <OptionPanelIcons.LineSpacing />
      </button>
      <Modal
        cancelText={lang.alert.cancel}
        centered
        destroyOnClose
        okButtonProps={{ disabled: !result }}
        okText={lang.alert.ok}
        onCancel={() => setDraft(null)}
        onOk={apply}
        open={draft !== null}
        title={t.line_spacing_convert}
        width={360}
      >
        <label htmlFor="pitch-mm">{t.line_spacing_distance} (mm)</label>
        <Input
          aria-invalid={!result}
          autoFocus
          id="pitch-mm"
          inputMode="decimal"
          onChange={(e) => setDraft(e.target.value)}
          onFocus={(e) => e.target.select()}
          onPressEnter={apply}
          status={result ? '' : 'error'}
          suffix="mm"
          value={draft ?? ''}
        />
        <output aria-live="polite" className={styles.result} id="pitch-result">
          {result
            ? fontMm.toFixed(2) + ' mm × ' + result.ratio.toFixed(2) + ' = ' + result.mm.toFixed(2) + ' mm'
            : '≥ ' + (Math.ceil(fontMm * 80 - 1e-8) / 100).toFixed(2) + ' mm'}
        </output>
      </Modal>
    </>
  );
}
