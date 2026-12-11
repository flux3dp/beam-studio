import { useEffect, useState } from 'react';

import { renderImages } from '@core/app/svgedit/warp/scene';
import type { Scene } from '@core/app/svgedit/warp/scene';
import type { Point } from '@core/app/svgedit/warp/utils/field';

export type BitmapResults = Awaited<ReturnType<typeof renderImages>>;

interface Preview {
  points: Point[];
  progress?: number;
  images?: BitmapResults;
  failed?: boolean;
}

export default function useBitmapPreview(scene: Scene | undefined, points: Point[], enabled: boolean) {
  const [preview,setPreview] = useState<Preview>();
  const requested = Boolean(enabled && scene?.leaves.some((leaf)=>leaf.image));

  useEffect(() => {
    if (!requested || !scene) {
      setPreview(undefined);
      return;
    }

    const work = new AbortController();
    async function render(current: Scene) {
      try {
        const images = await renderImages(current,points,work.signal,(progress)=>{
          if (!work.signal.aborted) setPreview({points,progress});
        });

        if (!work.signal.aborted) setPreview({points,images});
      } catch {
        if (!work.signal.aborted) setPreview({points,failed:true});
      }
    }
    void render(scene);
    return ()=>work.abort();
  },[requested,scene,points]);

  if (!requested) return undefined;
  return preview?.points === points ? preview : {points,progress:0};
}
