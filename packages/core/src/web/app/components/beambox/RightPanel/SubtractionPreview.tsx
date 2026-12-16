import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';

import constant from '@core/app/actions/beambox/constant';
import { useStorageStore } from '@core/app/stores/storageStore';
import { previewSubtraction } from '@core/app/svgedit/operations/booleanOperation';
import { getRoleColor } from '@core/helpers/designTokens';

function Miniature({ d }: { d: string }) {
  const path = useRef<SVGPathElement>(null);
  const [box, setBox] = useState<DOMRect>();
  const isInch = useStorageStore((state) => state.isInch);

  useLayoutEffect(() => {
    // Measure only the path in the tooltip. Never insert a measurement element into the artwork.
    if (!path.current) return;

    try {
      const bounds = path.current.getBBox();
      const { height, width, x, y } = bounds;

      if (width > 0 && height > 0 && [x, y, width, height].every(Number.isFinite)) setBox(bounds);
    } catch {
      // Keep the original hint if the browser cannot measure this geometry.
    }
  }, [d]);

  const size = (length: number) => Number((length / constant.dpmm / (isInch ? 25.4 : 1)).toFixed(isInch ? 4 : 2));
  const padding = box ? Math.max(box.width, box.height) * 0.1 : 0;
  const viewBox = box
    ? [box.x - padding, box.y - padding, box.width + 2 * padding, box.height + 2 * padding].join(' ')
    : undefined;

  return (
    <div
      style={{
        display: 'grid',
        fontVariantNumeric: 'tabular-nums',
        gap: 4,
        textAlign: 'center',
        ...(!box && d && { position: 'absolute', visibility: 'hidden' }),
      }}
    >
      <svg
        aria-hidden
        fill={getRoleColor('action', 'light')}
        height={88}
        style={{ background: getRoleColor('canvas-bed', 'light'), borderRadius: 4, marginTop: 4 }}
        viewBox={viewBox}
        width={144}
      >
        {d ? (
          <path d={d} ref={path} />
        ) : (
          <text fontSize={36} textAnchor="middle" x={72} y={56}>
            ∅
          </text>
        )}
      </svg>
      <span>
        {size(box?.width ?? 0)} × {size(box?.height ?? 0)} {isInch ? 'in' : 'mm'}
      </span>
    </div>
  );
}

export default function SubtractionPreview({ group }: { group: SVGElement }) {
  const [d, setD] = useState<null | string>(null);

  useEffect(() => {
    if (!group.isConnected) return;

    // A temporary selection can keep its identity while stacking or transforms change.
    // Discard both the displayed image and any in-flight result until the next opening.
    let current = true;
    const observer = new MutationObserver(() => {
      current = false;
      setD(null);
    });

    observer.observe(group, { attributes: true, childList: true, subtree: true });

    if (group.parentElement) observer.observe(group.parentElement, { attributes: true, childList: true });

    const load = async () => {
      try {
        const result = await previewSubtraction(group);

        if (current && group.isConnected) setD(result);
      } catch {
        // A preview failure must leave the normal Subtract command available.
      }
    };

    void load();

    return () => {
      current = false;
      observer.disconnect();
    };
  }, [group]);

  return d === null ? null : <Miniature d={d} />;
}
