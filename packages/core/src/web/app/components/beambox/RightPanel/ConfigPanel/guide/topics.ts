import beam from './beam';
import focus from './focus';
import inner from './inner';
import printing from './printing';
import promark from './promark';

export const artwork = { ...beam, ...focus, ...inner, ...printing, ...promark };
export type GuideTopic = keyof typeof artwork;
