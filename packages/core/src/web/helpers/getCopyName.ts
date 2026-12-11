import { sprintf } from 'sprintf-js';

import i18n from '@core/helpers/i18n';

/**
 * The name a duplicate gets, shared by Duplicate Layer and Duplicate Canvas: "Layer 1 copy", then
 * "Layer 1 copy 2", "Layer 1 copy 3"… — the first one `isTaken` does not report as used. Both forms
 * come from the interface language (zh-TW "圖層 1 副本", "圖層 1 副本 2"), so each language decides
 * where the number goes and a copy of "Layer 1" never reads like a copy of "Layer 1 2".
 */
const getCopyName = (name: string, isTaken: (candidate: string) => boolean): string => {
  const { copy_name: copyName, copy_name_numbered: copyNameNumbered } = i18n.lang.global;
  const first = sprintf(copyName, name);

  if (!isTaken(first)) return first;

  let number = 2;

  while (isTaken(sprintf(copyNameNumbered, { name, number }))) number += 1;

  return sprintf(copyNameNumbered, { name, number });
};

export default getCopyName;
