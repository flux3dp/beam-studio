import { restoreRotarySources } from './rotarySource';

const image = (origImage: string, a = 72) => {
  const elem = document.createElementNS('http://www.w3.org/2000/svg', 'image');

  elem.setAttribute('data-trapezoid', JSON.stringify({ a, b: 133, origImage, widthRatio: 1 }));

  return elem;
};

it('shares original pixels across copies, discarding stale and external references', () => {
  const create = URL.createObjectURL;
  const created: string[] = [];
  const imgs = [
    image('blob:old'),
    image('blob:old'),
    image('blob:unknown'),
    image('https://example.invalid/image.png'),
    image('blob:old', -1),
  ];

  URL.createObjectURL = jest.fn(() => 'blob:local');
  try {
    const restored = restoreRotarySources(
      new Map(imgs.map((elem) => [elem, elem.id])),
      { 'blob:old': 'aGVsbG8=' },
      created,
    );

    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    expect(created).toEqual(['blob:local']);
    expect(restored.size).toBe(2);
    expect(restored.get(imgs[0])).toBe(restored.get(imgs[1]));
    expect(JSON.parse(restored.get(imgs[0])!)).toMatchObject({ a: 72, b: 133, origImage: 'blob:local' });
    expect(imgs.every((elem) => !elem.hasAttribute('data-trapezoid'))).toBe(true);
  } finally {
    URL.createObjectURL = create;
  }
});
