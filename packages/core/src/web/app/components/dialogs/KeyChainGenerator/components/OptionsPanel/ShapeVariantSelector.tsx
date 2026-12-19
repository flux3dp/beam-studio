import type { ReactNode } from 'react';
import React, { useMemo } from 'react';

import { sprintf } from 'sprintf-js';

import IconSelectorGrid from '@core/app/widgets/IconSelectorGrid';
import type { IconSelectorItem } from '@core/app/widgets/IconSelectorGrid';
import useI18n from '@core/helpers/useI18n';

import type { ShapeVariant } from '../../types';
import useKeychainShapeStore from '../../useKeychainShapeStore';

import GroupCollapse from './Controls/GroupCollapse';

interface ShapeVariantSelectorProps {
  variants: ShapeVariant[];
}

const ShapeVariantSelector = ({ variants }: ShapeVariantSelectorProps): ReactNode => {
  const { beambox, keychain_generator: t } = useI18n();
  const variantKey = useKeychainShapeStore((s) => s.state.variantKey);
  const setVariant = useKeychainShapeStore((s) => s.setVariant);

  const items: IconSelectorItem[] = useMemo(
    () =>
      variants.map((variant, index) => ({
        innerHTML: variant.svgContent,
        key: variant.key,
        label: sprintf(beambox.elements_panel.variant_name, t.shape, index + 1),
      })),
    [beambox, t, variants],
  );

  return (
    <GroupCollapse collapsible={false} title={t.shape}>
      <IconSelectorGrid items={items} onSelect={setVariant} selectedKey={variantKey} strokeIcon />
    </GroupCollapse>
  );
};

ShapeVariantSelector.displayName = 'ShapeVariantSelector';

export default ShapeVariantSelector;
