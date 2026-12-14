import { useEffect, useState } from 'react';

import type { HeadingArt } from '../FontCategoryLabel';

const loaders: Record<'en' | 'zh', () => Promise<{ default: HeadingArt }>> = {
  en: () => import('@core/helpers/fonts/fontHeadings.en.generated.json'),
  zh: () => import('@core/helpers/fonts/fontHeadings.zh.generated.json'),
};

// Load only the current language when the manager opens. A missing chunk should
// leave all filter buttons available with their normal translated text.
export const useHeadingArt = (locale: string) => {
  const language = locale.split('-')[0];
  const [result, setResult] = useState<{ art: HeadingArt; language: string }>();

  useEffect(() => {
    if (language !== 'en' && language !== 'zh') return;

    let active = true;

    void loaders[language]()
      .then(({ default: art }) => {
        if (active) setResult({ art, language });
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, [language]);

  return result?.language === language ? result.art : undefined;
};
