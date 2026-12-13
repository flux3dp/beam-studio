/// <reference types="jquery" />

declare module '*.scss' {
  const content: Record<string, string>;

  export default content;
}

// Both webpack targets use SVGR by default and reserve asset URLs for ?url.
declare module '*.svg' {
  import type { FunctionComponent, SVGProps } from 'react';

  const Svg: FunctionComponent<SVGProps<SVGSVGElement>>;

  export default Svg;
}

declare module '*.svg?url' {
  const url: string;

  export default url;
}

declare module '*.svg?raw' {
  const content: string;

  export default content;
}
