import React from 'react';

import useI18n from '@core/helpers/useI18n';

import { SettingSelect, useSettingStore } from '../../shared';

/** The prompts of docs/prd/symbol.md §5.11 A–C: ask every time, or always take one answer */
function SymbolSettings(): React.JSX.Element {
  const { symbol: t } = useI18n();
  const { getPreference, setPreference } = useSettingStore();
  const ask = { label: t.preference_always_ask, value: 'ask' };

  return (
    <>
      <SettingSelect
        defaultValue={getPreference('symbol-layer-conflict') ?? 'ask'}
        id="set-symbol-layer-conflict"
        label={t.preference_layer_conflict}
        onChange={(value) => setPreference('symbol-layer-conflict', value)}
        options={[ask, { label: t.use_canvas_layer, value: 'canvas' }, { label: t.use_symbol_layer, value: 'symbol' }]}
      />
      <SettingSelect
        defaultValue={getPreference('symbol-name-conflict') ?? 'ask'}
        id="set-symbol-name-conflict"
        label={t.preference_name_conflict}
        onChange={(value) => setPreference('symbol-name-conflict', value)}
        options={[ask, { label: t.replace, value: 'replace' }, { label: t.keep_both, value: 'keep' }]}
      />
      <SettingSelect
        defaultValue={getPreference('symbol-move-layer') ?? 'ask'}
        id="set-symbol-move-layer"
        label={t.preference_move_layer}
        onChange={(value) => setPreference('symbol-move-layer', value)}
        options={[ask, { label: t.move_rewrite, value: 'rewrite' }, { label: t.move_stay, value: 'stay' }]}
      />
    </>
  );
}

export default SymbolSettings;
