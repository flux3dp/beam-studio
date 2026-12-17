import { useEffect, useState } from 'react';

import type { Project, Result } from './project';

interface State {
  error?: string;
  id?: string;
  result?: Result;
  snapshot?: string;
}

export function useCompilation(project: null | Project) {
  const [state, setState] = useState<State>({});

  useEffect(() => {
    if (!project) {
      setState({});

      return;
    }

    const { id, snapshot } = project;
    let cancelled = false;
    let worker: undefined | Worker;
    const start = window.setTimeout(() => {
      const task = new Worker(new URL(/* webpackChunkName: "pcb.worker" */ './pcb.worker.ts', import.meta.url));

      worker = task;

      const stop = () => task.terminate();

      timer = window.setTimeout(() => {
        stop();
        cancelled = true;
        setState({ error: 'PCB computation timed out. Reduce the artwork complexity.', id, snapshot });
      }, 45000);

      const finish = (next: State) => {
        if (cancelled) return;

        clearTimeout(timer);
        stop();
        setState({ ...next, id, snapshot });
      };

      task.onmessage = ({ data }: MessageEvent<State>) => finish(data);
      task.onerror = (event) => finish({ error: event.message || 'PCB worker failed to load.' });
      task.onmessageerror = () => finish({ error: 'Could not read PCB geometry.' });
      task.postMessage(project);
    }, 90);
    let timer: number;

    return () => {
      cancelled = true;
      clearTimeout(start);
      clearTimeout(timer);
      worker?.terminate();
    };
  }, [project]);

  return {
    busy: Boolean(project && state.snapshot !== project.snapshot),
    error: state.snapshot === project?.snapshot ? state.error : undefined,
    result: project?.id === state.id ? state.result : undefined,
  };
}
