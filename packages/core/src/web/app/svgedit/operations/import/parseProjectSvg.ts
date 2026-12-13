import sanitizeXmlString from '@core/helpers/sanitize-xml-string';

/** Parse once, detached from the editor. A DOMParser error is a document too. */
export const parseProjectSvg = (text: string): Document => {
  let xml = sanitizeXmlString(text.replace(/STYLE>/g, 'style>').replace(/<STYLE/g, '<style'));

  // Keep the legacy svgutils.text2xml handling of namespaced BVGs.
  if (xml.includes('<svg:svg')) xml = xml.replace(/<(\/?)svg:/g, '<$1').replace('xmlns:svg', 'xmlns');

  const doc = new DOMParser().parseFromString(xml, 'text/xml');

  if (doc.documentElement.localName !== 'svg' || doc.querySelector('parsererror')) {
    throw new Error('Invalid project SVG');
  }

  return doc;
};
