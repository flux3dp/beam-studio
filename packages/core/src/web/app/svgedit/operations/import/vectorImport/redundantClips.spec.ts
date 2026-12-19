import { removeRedundantStrokeClips, separateOpaqueFills } from './redundantClips';

const frame = 'M0 0L100 0L100 80L0 80L0 0Z';
const drawing = 'M20 20L70 20C91 20 91 60 70 60L20 60Z';

function clipAfterImport(d = drawing, clip = frame, attributes = '', units = 'userSpaceOnUse') {
  const doc = new DOMParser().parseFromString(
    `<svg xmlns="http://www.w3.org/2000/svg">
      <defs><clipPath id="frame" clipPathUnits="${units}"><path d="${clip}"/></clipPath></defs>
      <g clip-path="url(#frame)" transform="scale(2)">
        <path fill="none" stroke="red" stroke-width="1" stroke-linecap="butt" stroke-linejoin="miter"
          stroke-miterlimit="10" d="${d}" ${attributes}/>
      </g>
    </svg>`,
    'image/svg+xml',
  );

  removeRedundantStrokeClips(doc);
  expect(doc.querySelector('clipPath')).not.toBeNull();
  expect(doc.querySelector('g path')!.getAttribute('d')).toBe(d);

  return doc.querySelector('g')!.getAttribute('clip-path');
}

describe('rectangular clips on imported strokes', () => {
  it('lets an enclosed path be disassembled without changing its geometry', () => {
    expect(clipAfterImport()).toBeNull();
    expect(clipAfterImport(drawing, 'M0 0L100 0L100 80L0 80Z')).toBeNull();
    expect(clipAfterImport(drawing + 'M20 20Z')).toBeNull();
    expect(clipAfterImport(drawing + 'M20 20L160 160Z')).toBe('url(#frame)');
    expect(clipAfterImport('M20 9L50 2L52 12L20 55Z')).toBeNull();
  });

  it('retains clipping at the boundary, including stroke and sharp joins', () => {
    expect(clipAfterImport('M20 20L105 20L60 60Z')).toBe('url(#frame)');
    expect(clipAfterImport('M20 20L100 20L60 60Z')).toBe('url(#frame)');
    expect(clipAfterImport('M20 20L98 20L20 21Z')).toBe('url(#frame)');
    expect(clipAfterImport('M20 20C120 20 120 60 70 60Z')).toBe('url(#frame)');
  });

  it('retains nonrectangular clips, holes, relative units, transforms and effects', () => {
    expect(clipAfterImport(drawing, 'M0 0L100 0L90 80L0 80Z')).toBe('url(#frame)');
    expect(clipAfterImport(drawing, frame + 'M30 30L40 30L40 40Z')).toBe('url(#frame)');
    expect(clipAfterImport(drawing, frame, '', 'objectBoundingBox')).toBe('url(#frame)');
    expect(clipAfterImport(drawing, frame, 'transform="translate(50)"')).toBe('url(#frame)');
    expect(clipAfterImport(drawing, frame, 'filter="url(#blur)"')).toBe('url(#frame)');
  });
});

it('drops fully clipped fills while preserving partially visible fills', () => {
  const doc = new DOMParser().parseFromString(
    `<svg xmlns="http://www.w3.org/2000/svg">
      <defs><clipPath id="frame"><path d="${frame}"/></clipPath></defs>
      <g clip-path="url(#frame)"><path fill="red" d="M120 10L130 10L130 30Z"/></g>
      <g clip-path="url(#frame)"><path fill="blue" d="M90 10L130 10L130 30Z"/></g>
    </svg>`,
    'image/svg+xml',
  );

  removeRedundantStrokeClips(doc);
  expect(doc.querySelector('path[fill="red"]')).toBeNull();
  expect(doc.querySelector('g[clip-path] path[fill="blue"]')).not.toBeNull();
});

it('trims a solid rectangle to the painted part of its local viewport', () => {
  const doc = new DOMParser().parseFromString(
    `<svg xmlns="http://www.w3.org/2000/svg">
      <defs><clipPath id="frame"><path d="${frame}"/></clipPath></defs>
      <g transform="scale(10)"><g clip-path="url(#frame)"><path fill="red" d="M50 0L150 0L150 100L50 100Z"/></g></g>
    </svg>`,
    'image/svg+xml',
  );

  removeRedundantStrokeClips(doc);
  expect(doc.querySelector('g path')?.getAttribute('d')).toBe('M50 0L100 0L100 80L50 80Z');
});

const overpaint = (opacity: string, fillOpacity: string, top: string, color = 'rgb(0%, 50%, 0%)') => {
  const doc = new DOMParser().parseFromString(
    `<svg xmlns="http://www.w3.org/2000/svg"><g opacity="${opacity}">
      <path fill="rgb(100%, 0%, 0%)" fill-opacity="1" d="${frame}"/>
      <path fill="${color}" fill-opacity="${fillOpacity}" d="${top}"/>
    </g></svg>`,
    'image/svg+xml',
  );

  separateOpaqueFills(doc);

  return Array.from(doc.querySelectorAll('path'), (path) => path.getAttribute('d'));
};

it('subtracts only opaque coverage before partitioning translucent groups by color', () => {
  const cover = 'M30 0L130 0L130 80L30 80Z';

  expect(overpaint('0.3', '1', cover)).toEqual(['M0 0L30 0L30 80L0 80Z', cover]);
  expect(overpaint('1', '1', cover)).toEqual([frame, cover]);
  expect(overpaint('0.3', '1', cover, 'rgb(100%, 0%, 0%)')).toEqual([frame, cover]);
  expect(overpaint('0.3', '0.9', cover)).toEqual([frame, cover]);
  expect(overpaint('0.3', '1', drawing)).toEqual([frame, drawing]);
});
