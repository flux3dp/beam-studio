import { langs } from '@core/app/lang';

test.each(Object.entries(langs))('%s translates every shape transform and vertex corner control', (_, lang) => {
  const object = lang.beambox.right_panel.object_panel;
  const english = langs.en.beambox.right_panel.object_panel;

  for (const [pack, reference] of [
    [object.shape_transform, english.shape_transform],
    [object.option_panel.vertex_corners, english.option_panel.vertex_corners],
  ]) {
    expect(Object.keys(pack).sort()).toEqual(Object.keys(reference).sort());
    expect(Object.values(pack).every((value) => value.trim().length)).toBe(true);
  }
  expect(object.shape_transform.handle.match(/%d/g)).toHaveLength(3);
});
