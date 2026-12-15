import { langs, supportedLangs } from '.';

it.each(Object.keys(supportedLangs))('provides all rotary controls and ring illustrations in %s', (locale) => {
  const labels = langs[locale].rotary_object;
  const english = langs.en.rotary_object;

  for (const [pack, reference] of [
    [labels, english],
    [labels.ring_systems, english.ring_systems],
    [labels.ring_help, english.ring_help],
  ]) {
    expect(Object.keys(pack).sort()).toEqual(Object.keys(reference).sort());

    for (const value of Object.values(pack)) {
      if (typeof value === 'string') expect(value.trim()).not.toBe('');
    }
  }

  if (locale !== 'en') {
    expect(labels.offset_hint).not.toBe(english.offset_hint);
    for (const key of Object.keys(english.ring_help) as Array<keyof typeof english.ring_help>) {
      expect(labels.ring_help[key]).not.toBe(english.ring_help[key]);
    }
  }
});
