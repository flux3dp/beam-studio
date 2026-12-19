import type { ReactNode } from 'react';
import React, { memo, useMemo } from 'react';

import { sprintf } from 'sprintf-js';

import SelectedItemSlot from '@core/app/widgets/ElementPicker/SelectedItemSlot';
import type { IconSelectorItem } from '@core/app/widgets/IconSelectorGrid';
import IconSelectorGrid from '@core/app/widgets/IconSelectorGrid';
import useI18n from '@core/helpers/useI18n';

import { DECORATION_PATHS } from '../../constants/decorations';

interface DecorationPathSelectorProps {
  onClear?: () => void;
  onSelect: (key: string) => void;
  options: string[];
  selectedKey: string;
  viewBox: { height: number; width: number; x: number; y: number };
}

const DecorationPathSelector = ({
  onClear,
  onSelect,
  options,
  selectedKey,
  viewBox,
}: DecorationPathSelectorProps): ReactNode => {
  const { beambox, keychain_generator: t } = useI18n();
  const vb = useMemo(
    () => `${viewBox.x} ${viewBox.y} ${viewBox.width} ${viewBox.height}`,
    [viewBox.height, viewBox.width, viewBox.x, viewBox.y],
  );

  const items: IconSelectorItem[] = useMemo(
    () =>
      options.map((key, index) => ({
        icon: (
          <svg viewBox={vb}>
            <path d={DECORATION_PATHS[key]} fill="black" />
          </svg>
        ),
        key,
        label: sprintf(beambox.elements_panel.variant_name, t.decoration, index + 1),
      })),
    [beambox, options, t, vb],
  );

  const prefix = (
    <SelectedItemSlot onClear={selectedKey ? onClear : undefined}>
      {selectedKey && !options.includes(selectedKey) && (
        <svg viewBox={vb}>
          <path d={DECORATION_PATHS[selectedKey]} fill="black" />
        </svg>
      )}
    </SelectedItemSlot>
  );

  return <IconSelectorGrid items={items} onSelect={onSelect} prefix={prefix} selectedKey={selectedKey} />;
};

DecorationPathSelector.displayName = 'DecorationPathSelector';

export default memo(DecorationPathSelector);
