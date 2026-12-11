import { sprintf } from 'sprintf-js';

import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import { toDisplayLayerName } from '@core/app/svgedit/layer/layerNames';
import i18n, { getActiveLang } from '@core/helpers/i18n';
import { toBcp47 } from '@core/helpers/locale-codes';

const MESSAGE_KEY = 'text-moved-to-path-layers';

const QUOTES: Record<string, [string, string]> = {
  de: ['„', '“'],
  fr: ['« ', ' »'],
  ja: ['「', '」'],
  'zh-tw': ['「', '」'],
};

/** Layer names quoted and joined for the active language: “Cut” and “Engrave” / 「切割」和「雕刻」 */
export const formatLayerNames = (names: string[], lang: string = getActiveLang()): string => {
  const [open, close] = QUOTES[lang] ?? ['“', '”'];
  const quoted = names.map((name) => `${open}${name}${close}`);

  try {
    return new Intl.ListFormat(toBcp47(lang), { style: 'long', type: 'conjunction' }).format(quoted);
  } catch {
    return quoted.join(', ');
  }
};

/**
 * Text placed on a path joins the path's layer. Tell the user once which layer(s) the text moved
 * to, since it now uses that layer's settings.
 *
 * @param destinations the path's layer name for every text that changed layer, in pairing order
 */
const notifyTextMovedToPathLayers = (destinations: string[]): void => {
  const names = [...new Set(destinations)].map(toDisplayLayerName);

  if (names.length === 0) return;

  const t = i18n.lang.beambox.right_panel.object_panel.actions_panel;
  const content =
    names.length <= 2
      ? sprintf(t.text_moved_to_path_layers, formatLayerNames(names))
      : sprintf(t.text_moved_to_path_layer_count, names.length);

  MessageCaller.openMessage({ content, duration: 6, key: MESSAGE_KEY, level: MessageLevel.INFO });
};

export default notifyTextMovedToPathLayers;
