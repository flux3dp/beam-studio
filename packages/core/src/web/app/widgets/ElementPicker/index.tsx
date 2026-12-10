import type { ReactNode } from 'react';
import React, { memo, useCallback, useRef, useState } from 'react';

import ElementPanelContent from '@core/app/components/dialogs/ElementPanel/ElementPanelContent';
import { ElementPanelProvider } from '@core/app/contexts/ElementPanelContext';

import PresetSelector from './PresetSelector';

interface ElementPickerProps {
  onChange: (shapeKey: string) => void;
  onClear?: () => void;
  options: string[];
  selectedKey: string;
  title?: string;
}

/** Preset shape grid (+ selected slot, clear) with a "more" button opening the Element panel browser. Shared by the generators. */
const ElementPicker = ({ onChange, onClear, options, selectedKey }: ElementPickerProps): ReactNode => {
  const [browserOpen, setBrowserOpen] = useState(false);
  const openerRef = useRef<HTMLElement | null>(null);

  const handleSelect = useCallback(async (shapeKey: string) => onChange(shapeKey), [onChange]);
  const openBrowser = useCallback(() => {
    openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setBrowserOpen(true);
  }, []);
  const closeBrowser = useCallback(() => {
    setBrowserOpen(false);
    // Back to the "more" button that opened the browser
    openerRef.current?.focus();
  }, []);
  const handleElementSelect = useCallback(
    (shapeKey: string) => {
      handleSelect(shapeKey);
    },
    [handleSelect],
  );

  return (
    <>
      <PresetSelector
        onClear={onClear}
        onMore={openBrowser}
        onSelect={handleSelect}
        options={options}
        selectedKey={selectedKey}
      />
      {browserOpen && (
        <ElementPanelProvider closeOnSelect onClose={closeBrowser} onElementSelect={handleElementSelect} open>
          <ElementPanelContent drawerPlacement="right" />
        </ElementPanelProvider>
      )}
    </>
  );
};

ElementPicker.displayName = 'ElementPicker';

export default memo(ElementPicker);
