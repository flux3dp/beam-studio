import { useEffect, useState } from 'react';

import { analyzeSvg } from '@core/app/svgedit/operations/import/importSvg/preview/analyzeSvg';
import type { ImportType } from '@core/interfaces/ImportSvg';

type Kind = 'grouped' | 'outline' | 'source';
interface Asset {
  colors?: number;
  hasFill?: boolean;
  layers?: number;
  swatches?: string[];
  urls: Partial<Record<Kind, string>>;
}
interface Preview {
  colors?: number;
  hasFill?: boolean;
  kind: Kind;
  layers?: number;
  status: 'loading' | 'ready' | 'unavailable';
  swatches?: string[];
  url?: string;
}

interface Result {
  asset?: Asset;
  doc: Blob | Document;
  printing: boolean;
}

const desiredKind = (value: ImportType, printing: boolean): Kind => {
  if (printing) return 'source';

  if (value === 'nolayer') return 'outline';

  return value === 'layer' ? 'grouped' : 'source';
};

/** Use SVG image resources only. Never insert uploaded nodes or their styles into the editor. */
export function useSvgPreview(doc: Blob | Document, printing: boolean, value: ImportType): Preview {
  const [result, setResult] = useState<Result>();

  useEffect(() => {
    let disposed = false;
    const urls = new Set<string>();
    const create = (source: Blob | string) => {
      const blob = typeof source === 'string' ? new Blob([source], { type: 'image/svg+xml' }) : source;
      const url = URL.createObjectURL(blob);

      urls.add(url);

      return url;
    };

    const prepare = async (): Promise<Asset> => {
      if (!('documentElement' in doc)) return { urls: { source: create(doc) } };

      const art = await analyzeSvg(doc, printing);

      if (disposed) return { urls: {} };

      const variants: Asset['urls'] = { source: create(art.source) };

      if (!printing) {
        if (art.outline) variants.outline = create(art.outline);

        if (art.grouped) variants.grouped = art.grouped === art.source ? variants.source : create(art.grouped);
      }

      return { colors: art.colors, hasFill: art.hasFill, layers: art.layers, swatches: art.swatches, urls: variants };
    };

    // Let the dialog mount before starting the style walk. Changing a radio only selects an existing URL.
    const timer = window.setTimeout(async () => {
      let asset: Asset | undefined;

      try {
        asset = await prepare();
      } catch {
        if (disposed) return;

        try {
          if ('documentElement' in doc) {
            asset = { urls: { source: create(new XMLSerializer().serializeToString(doc.documentElement)) } };
          }
        } catch {
          // A preview is optional. File import still goes through the regular checked pipeline.
        }
      }

      if (!disposed) setResult({ asset, doc, printing });
    }, 0);

    return () => {
      disposed = true;
      window.clearTimeout(timer);
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [doc, printing]);

  if (result?.doc !== doc || result.printing !== printing) return { kind: 'source', status: 'loading' };

  if (!result.asset) return { kind: 'source', status: 'unavailable' };

  const { colors, hasFill, layers, swatches, urls } = result.asset;
  const desired = desiredKind(value, printing);
  const kind = urls[desired] ? desired : 'source';

  return { colors, hasFill, kind, layers, status: 'ready', swatches, url: urls[kind] };
}
