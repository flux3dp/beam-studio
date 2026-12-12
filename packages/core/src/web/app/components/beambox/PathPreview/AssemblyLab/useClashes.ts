import { useEffect, useRef, useState } from 'react';

import type { CollisionPair } from './collision';
import { createCollisionSession } from './collisionRun';
import { collisionInput } from './kinematics';
import type { Assembly, Part } from './types';

interface Result {
  assembly: Assembly;
  pairs: CollisionPair[] | null;
}

export default function useClashes(assembly: Assembly, library: Map<string, Part>) {
  const [result, setResult] = useState<Result>();

  const session = useRef<null | ReturnType<typeof createCollisionSession>>(null);

  useEffect(() => {
    const worker = createCollisionSession();

    session.current = worker;

    return () => {
      worker.dispose();
      session.current = null;
    };
  }, []);

  useEffect(() => {
    const worker = session.current;

    if (!worker) return;

    if (assembly.instances.length < 2) return;

    const controller = new AbortController();
    const { signal } = controller;
    const check = async () => {
      try {
        const pairs = await worker.run(collisionInput(assembly, library), signal);

        if (!signal.aborted) setResult({ assembly, pairs });
      } catch {
        if (!signal.aborted) setResult({ assembly, pairs: null });
      }
    };
    const timer = setTimeout(check, 140);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [assembly, library]);

  if (assembly.instances.length < 2) return [];

  return result?.assembly === assembly ? result.pairs : undefined;
}
