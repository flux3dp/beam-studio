import { copyPathMetadata, groupLeaves } from './elementUtils';

it('retains aspect lock and name when converting a shape to a path', () => {
  const source = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  const target = document.createElementNS('http://www.w3.org/2000/svg', 'path');

  source.setAttribute('data-ratiofixed', 'true');
  source.setAttribute('data-object-name', 'Gate');
  copyPathMetadata(source, target);
  expect(target.getAttribute('data-ratiofixed')).toBe('true');
  expect(target.getAttribute('data-object-name')).toBe('Gate');
});

it('collects nested group children and the adjacent object in one fill operation', () => {
  document.body.innerHTML = '<svg><g><g><text><tspan>A</tspan></text></g><rect/></g><ellipse/></svg>';
  expect([...groupLeaves(document.querySelector('svg')!.children)].map((el) => el.tagName)).toEqual([
    'text',
    'rect',
    'ellipse',
  ]);
});
