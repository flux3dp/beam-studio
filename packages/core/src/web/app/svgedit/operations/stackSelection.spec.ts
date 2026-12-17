import { stackSelection } from './stackSelection';

it.each(['top', 'bottom'] as const)('moves all members to the %s and preserves layer and paint order', (dir) => {
  document.body.innerHTML =
    '<svg><g><title/><rect id="a"/><rect id="b"/><rect id="c"/></g><g><circle id="d"/><circle id="e"/></g></svg>';

  const original = document.body.innerHTML;
  const members = ['d', 'c', 'a'].map((id) => document.getElementById(id)!);
  const undo: Array<() => void> = [];
  const moved = (elem: Element, old: ChildNode | null, parent: Element) =>
    undo.push(() => {
      parent.insertBefore(elem, old);
    });

  stackSelection(members, dir, moved);
  expect(Array.from(document.querySelectorAll('g > *'), (e) => e.id).join()).toBe(
    dir === 'top' ? ',b,a,c,e,d' : ',a,c,b,d,e',
  );
  stackSelection(members, dir, () => {
    throw new Error('duplicate history');
  });
  undo.reverse().forEach((fn) => fn());
  expect(document.body.innerHTML).toBe(original);
});
