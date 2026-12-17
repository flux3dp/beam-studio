import React from 'react';

import { artwork, type GuideTopic } from './topics';

export const GuideIcon = ({ topic }: { topic: GuideTopic }) => (
  <svg
    aria-hidden
    fill="none"
    height="20"
    stroke="currentColor"
    strokeLinecap="round"
    strokeLinejoin="round"
    strokeWidth="1.8"
    viewBox="0 0 24 24"
    width="20"
  >
    {artwork[topic].icon}
  </svg>
);

export const GuideDiagram = ({ topic }: { topic: GuideTopic }) => (
  <svg
    aria-hidden
    fill="none"
    stroke="#435974"
    strokeLinecap="round"
    strokeLinejoin="round"
    strokeWidth="1.8"
    viewBox="0 0 240 88"
    width="100%"
  >
    {artwork[topic].diagram}
  </svg>
);
