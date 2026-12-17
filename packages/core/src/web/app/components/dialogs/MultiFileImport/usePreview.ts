import { useEffect, useState } from 'react';

import type {
  ImportPreview,
  MultiFileOptions,
  PreviewBuilder,
} from '@core/app/svgedit/operations/import/multiFile/types';
import useI18n from '@core/helpers/useI18n';

interface Request {
  error?: string;
  options: MultiFileOptions;
  percent: number;
  preview?: ImportPreview;
}

interface PageImage {
  error?: string;
  index: number;
  loaded?: boolean;
  request: Request;
  url?: string;
}

export default function usePreview(build: PreviewBuilder, options: MultiFileOptions | null) {
  const fallback = useI18n().beambox.right_panel.canvas_panel.preview_unavailable;
  const [request, setRequest] = useState<null | Request>(null);
  const [page, setPage] = useState(0);
  const [image, setImage] = useState<null | PageImage>(null);
  // Invalidate the previous plan in the same render as an edit, before the debounce starts.
  const current = request?.options === options ? request : null;
  const preview = current?.preview;
  const index = Math.min(page, (preview?.pages.length ?? 1) - 1);
  const visible = image?.request === current && image?.index === index ? image : null;

  useEffect(() => {
    if (!options) return;

    const controller = new AbortController();
    const { signal } = controller;
    const update = (value: number) => {
      if (!signal.aborted) setRequest({ options, percent: Math.max(0, Math.min(99, Math.round(value))) });
    };
    const timer = window.setTimeout(async () => {
      try {
        const result = await build(options, update, signal);

        if (!result.pages.length) throw new Error(fallback);

        if (!signal.aborted) setRequest({ options, percent: 99, preview: result });
      } catch (error) {
        if (!signal.aborted) {
          setRequest({
            error: error instanceof Error && error.message ? error.message : fallback,
            options,
            percent: 0,
          });
        }
      }
    }, 160);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [build, fallback, options]);

  // Only serialize the sheet being viewed, even for batches with hundreds of canvases.
  useEffect(() => {
    if (!current?.preview) return;

    try {
      const url = URL.createObjectURL(current.preview.renderPage(index));

      setImage({ index, request: current, url });

      return () => URL.revokeObjectURL(url);
    } catch {
      setImage({ error: fallback, index, request: current });
    }
  }, [current, fallback, index]);

  const finish = (loaded: boolean) => {
    if (!visible) return;

    setImage((previous) =>
      previous === visible ? { ...visible, error: loaded ? undefined : fallback, loaded } : previous,
    );
  };

  return {
    error: current?.error || visible?.error,
    finish,
    index,
    percent: current?.percent ?? 0,
    preview,
    ready: !!visible?.loaded,
    setPage,
    url: visible?.url,
  };
}
