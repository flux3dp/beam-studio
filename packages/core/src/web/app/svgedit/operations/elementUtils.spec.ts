import { copyPathMetadata, groupLeaves, simplifyForHistory } from './elementUtils';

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

it('records only the first of two identical path simplifications', () => {
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  const simplify = (elem: SVGElement) => {
    elem.setAttribute('d', 'M0 0L2 2');

    return elem.getAttribute('d')!;
  };

  path.setAttribute('d', 'M0 0L1 1L2 2');
  expect(simplifyForHistory(path, simplify)).toBe('M0 0L1 1L2 2');
  expect(simplifyForHistory(path, simplify)).toBeNull();
});
