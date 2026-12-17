// Version 6 ships its types but omits their entry point from package.json exports.
declare module 'svg-pathdata' {
  export { SVGPathData, SVGPathDataParser, SVGPathDataTransformer } from 'packages/core/node_modules/svg-pathdata/lib/SVGPathData';
}
