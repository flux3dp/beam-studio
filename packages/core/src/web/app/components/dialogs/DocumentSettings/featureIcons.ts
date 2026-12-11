import DocumentSettingsIcons from '@core/app/icons/document-settings/DocumentSettingsIcons';

/**
 * The leading icon of each module and add-on in Document Settings, the one place that names them.
 * Any single-colour SVG fits a slot: `.feature-icon` sizes it with `font-size` and tints its fills and
 * strokes with `color`.
 */
export const featureIcons = {
  /** the beamo II module section (Document Settings heading) */
  beamoIIModules: DocumentSettingsIcons.BeamoII,
  /** the 2W infrared laser module switch */
  infraredLaser: DocumentSettingsIcons.Infrared,
  /** Pass Through Mode (廣域雕刻), also the title of its settings */
  passThrough: DocumentSettingsIcons.Passthrough,
  /** the printing module switch, also the title of its settings */
  printing: DocumentSettingsIcons.Printing,
  /** Rotary Mode */
  rotary: DocumentSettingsIcons.Rotary,
} as const;

export type Feature = keyof typeof featureIcons;
