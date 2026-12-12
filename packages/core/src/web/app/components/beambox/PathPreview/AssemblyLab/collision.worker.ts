import { type CollisionRequest, type CollisionResponse, prepareCollision } from './collision';

const worker = self as unknown as Worker;
let detect: ReturnType<typeof prepareCollision> | undefined;

worker.onmessage = ({ data: { instances, parts, ticket } }: MessageEvent<CollisionRequest>) => {
  let result: CollisionResponse;

  try {
    if (parts) {
      // Drop the previous library even if validating the replacement fails.
      detect = undefined;
      detect = prepareCollision(parts);
    }

    if (!detect) throw new Error('Missing collision geometry');

    result = { pairs: detect(instances), ticket };
  } catch (error) {
    result = { error: error instanceof Error ? error.message : String(error), ticket };
  }

  worker.postMessage(result);
};
