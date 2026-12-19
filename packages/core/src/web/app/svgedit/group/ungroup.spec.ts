import { ungroupElement } from './ungroup';

jest.mock('@core/helpers/color/updateElementColor', () => jest.fn());
jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (cb: any) => cb({ Canvas: { pushGroupProperties: () => null } }),
}));
jest.mock('../layer/layerManager', () => ({
  getLayerByName: (id: string) => ({
    appendChildren: ([child]: Element[]) => document.getElementById(id)!.appendChild(child),
    getGroup: () => document.getElementById(id),
  }),
}));

it('ungroups at the original position and returns foreign children to their own layer', () => {
  window.svgedit.transformlist = { removeElementFromListMap: jest.fn() };
  document.body.innerHTML =
    '<svg><g id="a"><g id="group"> \n<rect data-original-layer="a"/><!-- spacer --><desc>Setup</desc><title>Saved</title> <circle data-original-layer="a"/><line data-original-layer="b"/></g><ellipse/></g><g id="b"/></svg>';

  const group = document.getElementById('group')!;
  const original = group.innerHTML;
  const tags = () => Array.from(document.getElementById('a')!.children, (e) => e.tagName);
  const { batchCmd } = ungroupElement(group)!;

  expect(tags()).toEqual(['rect', 'circle', 'ellipse']);
  expect(document.querySelector('#b > line')).toBeTruthy();
  batchCmd.unapply(null);
  expect(tags()).toEqual(['g', 'ellipse']);
  expect(group.innerHTML).toBe(original);
  batchCmd.apply(null);
  expect(tags()).toEqual(['rect', 'circle', 'ellipse']);
});
