import { href } from '@core/app/svgedit/bitmapInstances/model';

import { useClipboardStore } from '../useClipboardStore';

import { snapshotElements } from './Clipboard';
import { MemoryClipboard } from './MemoryClipboard';

beforeEach(() => {
  jest.clearAllMocks();
  Object.assign(navigator, { clipboard: { writeText: jest.fn().mockResolvedValue(undefined) } });
  document.body.innerHTML = `<svg id="svgcontent">
    <defs><symbol id="previous"/><symbol id="shape"><path d="M0 0"/></symbol></defs>
    <g class="layer"><title>Cut &amp; Score</title><use id="old" href="#previous"/><use id="a" href="#shape"/></g>
    <g class="layer"><title>Cut@@other</title><image id="b" href="data:image/png;base64,BBBB" width="5" height="10"/></g>
  </svg>`;
});

afterEach(() => document.body.replaceChildren());

it('snapshots independent artwork and its logical layer names without replacing a previous copy', async () => {
  const clipboard = new MemoryClipboard();

  await clipboard.copyElements([document.getElementById('old')!]);

  const previous = await clipboard.getData();

  useClipboardStore.setState({ counter: 4 });

  const state = useClipboardStore.getState();
  const { elements, refs } = snapshotElements([document.getElementById('a')!, document.getElementById('b')!]);

  document.querySelector('#shape path')?.remove();
  expect(elements.map((item) => item.getAttribute('data-origin-layer'))).toEqual(['Cut & Score', 'Cut@@other']);
  expect(refs[href(elements[0])].querySelector('path')).toBeTruthy();
  expect(href(refs[href(elements[1])].firstElementChild!)).toBe('data:image/png;base64,BBBB');
  expect(document.getElementById('b')!.tagName).toBe('image');
  expect(navigator.clipboard.writeText).toHaveBeenCalledTimes(1);
  expect(await clipboard.getData()).toBe(previous);
  expect(clipboard.getRefFromClipboard('#previous')).toBeTruthy();
  expect(clipboard.getRefFromClipboard('#shape')).toBeUndefined();
  expect(useClipboardStore.getState()).toBe(state);
});
