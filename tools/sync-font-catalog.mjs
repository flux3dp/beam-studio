// Run manually from Beam Studio alongside a checkout of flux-go with its dependencies installed:
// node --import ../flux-go/node_modules/tsx/dist/loader.mjs tools/sync-font-catalog.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

import {
  beamFonts,
  displayFontName,
  fontFeelingGroup,
  orderChineseFamilies,
  pickerWebFonts,
} from '../../flux-go/src/font-catalog.ts';

// Keep delivery details (availability, files, styles, URLs) entirely in Beam's live catalogs.
const zh = {};
const ja = {};
const tags = {};
const hant = [];
const { fonts: coverage } = JSON.parse(
  readFileSync(new URL('../../flux-go/src/beam-font-coverage.json', import.meta.url)),
);
const beamExcluded = [];

// Beam can still offer variants that the mobile picker deduplicates. Give these their aliases too.
for (const font of [...beamFonts, ...pickerWebFonts]) {
  for (const [locale, names] of [
    ['zh-TW', zh],
    ['ja', ja],
  ]) {
    const name = displayFontName(font, locale);

    if (name !== font.family) names[font.family] = name;
  }
}

for (const font of pickerWebFonts) {
  const { family } = font;

  if (font.source === 'google' && font.supportLangs.includes('zh-tw')) hant.push(family);

  const moods = Object.keys(font.feelings).filter((key) => font.feelings[key] >= 50);

  for (const tag of [...font.chineseStyles, ...moods]) (tags[tag] ??= []).push(family);
}

for (const font of beamFonts) {
  if (coverage[font.id]?.traditional === false) beamExcluded.push(font.family);
}

const order = orderChineseFamilies(
  pickerWebFonts
    .filter((f) => f.supportLangs.includes('zh-tw') && !f.hiddenInChinese)
    .sort((a, b) => fontFeelingGroup(a) - fontFeelingGroup(b)),
).map((f) => f.family);

if (!hant.length || !order.length || !Object.keys(tags).length) throw new Error('Missing font metadata');

const data = { zh, ja, hant, order, beamExcluded: [...new Set(beamExcluded)], tags };
const out = new URL('../packages/core/src/web/helpers/fonts/fontCatalog.generated.json', import.meta.url);

writeFileSync(out, JSON.stringify(data, null, 2) + '\n');

// Two of the upstream English labels lost contours when opentype.js serialized
// coordinates like 224.00000000000006 as NaN. Redraw only affected specimens
// in the original typefaces at sync time. Keep the font files out of the app.
const repairs = {
  innovative: ['Rubik Mono One', 12, 'rubikmonoone/v20/UqyJK8kPP3hjw6ANTdfRk9YSN-8wRqQrc_j9.ttf'],
  sophisticated: [
    'Cormorant Garamond',
    23,
    'cormorantgaramond/v21/co3smX5slCNuHLi8bLeY9MK7whWMhyjYrGFEsdtdc62E6zd58jDOj9k9Ifu5UQ.ttf',
  ],
};

async function repairHeading(tag, heading) {
  const [family, contours, file] = repairs[tag];
  if (heading.family !== family || heading.d.split('M').length - 1 >= contours) return;

  const opentype = createRequire(new URL('../../flux-go/package.json', import.meta.url))('opentype.js');
  const response = await fetch('https://fonts.gstatic.com/s/' + file, { signal: AbortSignal.timeout(30000) });

  if (!response.ok) throw new Error('Could not load ' + family);

  const font = opentype.parse(await response.arrayBuffer());
  const path = font.getPath(heading.sample, 0, 0, 28);

  for (const command of path.commands) {
    for (const [key, value] of Object.entries(command)) {
      if (typeof value === 'number') command[key] = Number(value.toFixed(6));
    }
  }

  heading.d = path.toPathData(2);
  if (heading.d.split('M').length - 1 !== contours) throw new Error('Incomplete heading: ' + tag);
}

// The category lettering uses outlines, independent of the installed or downloaded fonts.
for (const [locale, file] of [
  ['en', 'font-feeling-headings'],
  ['zh', 'font-zh-headings'],
]) {
  const source = new URL(`../../flux-go/assets/${file}.json`, import.meta.url);
  const headings = JSON.parse(readFileSync(source));

  for (const [tag, heading] of Object.entries(headings)) {
    if (locale === 'en') {
      heading.sample = tag[0].toUpperCase() + tag.slice(1);
      if (Object.hasOwn(repairs, tag)) await repairHeading(tag, heading);
    }

    const { d, viewBox } = heading;
    if (!tags[tag] || !d?.startsWith('M') || /NaN|Infinity/.test(d) || !viewBox) {
      throw new Error(`Invalid ${locale} heading: ${tag}`);
    }
  }

  writeFileSync(new URL(`./fontHeadings.${locale}.generated.json`, out), JSON.stringify(headings, null, 2) + '\n');
}
