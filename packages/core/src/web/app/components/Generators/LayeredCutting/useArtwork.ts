import { useEffect, useMemo, useRef, useState } from 'react';

import alertCaller from '@core/app/actions/alert-caller';
import dialogCaller from '@core/app/actions/dialog-caller';
import { createAiImageTask, getAiImageHistory, pollTaskUntilComplete } from '@core/helpers/api/ai-image';
import { getInfo } from '@core/helpers/api/flux-id';

import { AI_COST_PER_IMAGE } from '../../AiGenerate/constants';
import { useAiGenerateStore } from '../../AiGenerate/useAiGenerateStore';

import type { Raster } from './contours';
import type { Labels } from './labels';
import { imageRequest } from './prompt';
import { scene } from './scenes';
import type { Scene } from './scenes';
import { decode } from './source';

// Only the development server exposes this same-origin route. A production
// request keeps its original URL, including any signed query parameters.
export function artworkUrl(url: string): string {
  if (process.env.NODE_ENV !== 'development' || !['127.0.0.1', 'localhost'].includes(location.hostname)) return url;

  const parsed = new URL(url);

  if (
    parsed.origin !== 'https://s3.ap-northeast-1.amazonaws.com' ||
    parsed.search ||
    !parsed.pathname.startsWith('/flux-id/ai-image/')
  ) {
    return url;
  }

  return '/__beam-artwork' + parsed.pathname;
}

export type Source = 'ai' | 'example' | 'image';

export default function useArtwork(t: Labels) {
  const user = useAiGenerateStore((s) => s.user);
  const [source, setSource] = useState<Source>('example');
  const [example, setExample] = useState<Scene>('alpine');
  const starter = useMemo(() => scene(example), [example]);
  const [art, setArt] = useState<Partial<Record<Source, Raster>>>({});
  const [pending, setPending] = useState<'generate' | 'load' | null>(null);
  const [error, setError] = useState('');
  const [filename, setFilename] = useState('');
  const [seconds, setSeconds] = useState(0);
  const job = useRef<AbortController | null>(null);

  useEffect(() => () => job.current?.abort(), []);
  useEffect(() => {
    setArt((prev) => (prev.ai ? { ...prev, ai: undefined } : prev));
  }, [user?.email]);
  useEffect(() => {
    if (pending !== 'generate') return;

    const timer = window.setInterval(() => setSeconds((s) => s + 1), 1000);

    return () => window.clearInterval(timer);
  }, [pending]);

  const select = (value: Source) => {
    job.current?.abort();
    job.current = null;
    setPending(null);
    setError('');
    setSource(value);
  };

  const reset = () => {
    select('example');
    setExample('alpine');
    setArt({});
    setFilename('');
    setSeconds(0);
  };

  const load = async (file?: File, description?: string) => {
    if (job.current) return;

    if (!file && !user) {
      dialogCaller.showLoginDialog(undefined, true);

      return;
    }

    if (description !== undefined && !description.trim()) return;

    if (description && user && user.info.credit < AI_COST_PER_IMAGE) {
      alertCaller.popUpCreditAlert({ available: user.info.credit, required: String(AI_COST_PER_IMAGE) });

      return;
    }

    const controller = new AbortController();
    const { signal } = controller;

    job.current = controller;
    setSeconds(0);
    setPending(description ? 'generate' : 'load');
    setError('');
    try {
      let blob: Blob;

      if (file) {
        blob = file;
      } else {
        let url: string | undefined;

        if (description) {
          const task = await createAiImageTask(imageRequest(description));

          if ('error' in task) throw new Error(task.error);

          const result = await pollTaskUntilComplete(task.uuid);

          void getInfo({ silent: true });

          if (!result.success) throw new Error(result.error || t.download);

          url = result.imageUrls?.[0];
        } else {
          const history = await getAiImageHistory();

          if ('error' in history) throw new Error(history.error);

          url = history.data
            .filter((entry) => entry.state === 'success' && entry.result_urls?.length)
            .sort((a, b) => b.created_at.localeCompare(a.created_at))[0]?.result_urls?.[0];
        }

        if (signal.aborted || useAiGenerateStore.getState().user?.email !== user?.email) return;

        if (!url) throw new Error(t.noHistory);

        const response = await fetch(artworkUrl(url), { credentials: 'omit', signal });

        if (!response.ok) throw new Error(t.download);

        blob = await response.blob();
      }

      const raster = await decode(blob);

      if (signal.aborted || (!file && useAiGenerateStore.getState().user?.email !== user?.email)) return;

      setArt((prev) => ({ ...prev, [source]: raster }));

      if (file) setFilename(file.name);
    } catch (e) {
      if (!signal.aborted) {
        setError(
          file
            ? t.fileError
            : e instanceof Error && !(e instanceof TypeError) && !['dimensions', 'format'].includes(e.message)
              ? e.message
              : t.download,
        );
      }
    } finally {
      if (!signal.aborted) {
        job.current = null;
        setPending(null);
      }
    }
  };

  return {
    error,
    example,
    filename,
    hasArtwork: !!(art.image || art.ai),
    load,
    pending,
    raster: error || pending ? undefined : source === 'example' ? starter : art[source],
    reset,
    seconds,
    select,
    setExample,
    signedIn: !!user,
    source,
  };
}
