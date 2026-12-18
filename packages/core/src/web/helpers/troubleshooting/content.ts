export type Model = 'fbb2' | 'fbm2' | 'fhx2rf';

export interface GuideContent {
  articleCode?: number;
  // A few steps have a separate model-specific maintenance article.
  articles?: Record<string, number>;
  media: Record<string, Array<{ caption: string; choice?: string; focus?: 'sensor' | 'topBar'; id: string }>>;
  readings?: Record<string, string[]>;
  sections: Record<string, string>;
  source: string;
}

// Insert these nodes only on paths that have explicitly verified the original warning.
export const complete = `
  ok["The warning is no longer showing<br/>You can close this guide. Resume only if the job is still paused and it’s safe to continue. If the job ended, check which cuts are finished before starting a new one. If the warning returns, share the code and your checks with FLUX Support."]
`;
export const support = `
  help["Get help from FLUX Support<br/>Contact FLUX Support before continuing. Don’t repeat a failed test. If safe, include a photo of the panel with your report."]
`;
