import { sprintf } from 'sprintf-js';

import i18n from '@core/helpers/i18n';

import { type Design, measureSource } from './install';
import { type DesignGeometry, type DesignPlacement, OversizedDesignError, planLayout } from './layout';
import { renderPreview } from './renderPreview';
import type { MultiFileOptions, PreviewBuilder } from './types';

interface Layout {
  geometry: DesignGeometry[];
  pages: DesignPlacement[][];
}

interface ImportPlan extends Layout {
  options: MultiFileOptions;
}

// Keep measurements local to this selection. Changing a gap or layer rule should never decode a
// file again, and a second run of the nesting worker could pick a different valid arrangement.
export function createPreviewSession(designs: Design[], separateOnly: boolean, isCurrent: () => boolean) {
  const messages = i18n.lang.multi_file_import;
  const boxes: DesignGeometry[] = [];
  const outlines: DesignGeometry[] = [];
  const plans = new WeakMap<MultiFileOptions, ImportPlan>();
  let last: undefined | { key: string; layout: Layout };

  const buildPreview: PreviewBuilder = async (draft, onProgress, signal) => {
    const options: MultiFileOptions = separateOnly ? { ...draft, mode: 'separate', nesting: false } : draft;
    const { gapX, gapY, height, mode, nesting, width } = options;
    const key = JSON.stringify([gapX, gapY, height, mode, nesting, width]);
    const check = () => {
      if (signal.aborted) throw new DOMException('Preview cancelled', 'AbortError');

      if (!isCurrent()) throw new Error(messages.unavailable);
    };

    check();

    if (last?.key !== key) {
      const geometry: DesignGeometry[] = [];
      let start = performance.now();

      for (const [index, { file, source }] of designs.entries()) {
        if (mode === 'separate') {
          geometry.push({ height: 0, width: 0, x: 0, y: 0 });
          continue;
        }

        try {
          const cache = nesting ? outlines : boxes;

          cache[index] ??= measureSource(source, nesting);
          geometry.push(cache[index]);
        } catch {
          throw new Error(sprintf(messages.failed, file.name));
        }

        // Allow a paint and changes to the draft between expensive DOM measurements.
        if (performance.now() - start > 16) {
          onProgress(Math.round((75 * geometry.length) / designs.length));
          await new Promise((resolve) => setTimeout(resolve, 0));
          check();
          start = performance.now();
        }
      }

      onProgress(75);

      const pages = await planLayout(geometry, options, signal).catch((error) => {
        if (error instanceof OversizedDesignError) {
          throw new TypeError(sprintf(messages.oversized, designs[error.index].file.name));
        }

        throw error;
      });

      check();
      last = { key, layout: { geometry, pages } };
    }

    const { geometry, pages } = last.layout;

    plans.set(draft, { geometry, options, pages });
    onProgress(100);

    return {
      pages: pages.map((page) => ({
        count: page.length,
        name: mode === 'separate' ? designs[page[0].index].source.name : undefined,
      })),
      renderPage: (index) => renderPreview(designs, geometry, pages[index], options),
    };
  };

  return { buildPreview, getPlan: (draft: MultiFileOptions) => plans.get(draft) };
}
