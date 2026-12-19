import { copyPathMetadata, declaredOpacity, declaredPaint, groupLeaves, simplifyForHistory } from './elementUtils';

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

it('takes the artwork declarations before using any drawing defaults', () => {
  document.body.innerHTML =
    '<svg><g stroke-width="10" stroke-linejoin="bevel" style="stroke-linejoin:round;stroke-opacity:0.5"/></svg>';

  expect(declaredPaint(document.querySelector('g')!)).toEqual({
    'stroke-linejoin': 'round',
    'stroke-opacity': '0.5',
    'stroke-width': '10',
  });
});

it('resolves inline group opacity before transferring it to the children', () => {
  const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');

  expect(declaredOpacity(group)).toBe(1);
  group.setAttribute('opacity', '40%');
  expect(declaredOpacity(group)).toBe(0.4);
  group.style.opacity = '0.3';
  expect(declaredOpacity(group)).toBe(0.3);
});
