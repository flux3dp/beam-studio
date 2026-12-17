const { merge } = require('webpack-merge');
const WorkboxPlugin = require('workbox-webpack-plugin');

const config = require('./webpack.config.js');

module.exports = merge(config, {
  mode: 'production',
  plugins: [
    new WorkboxPlugin.GenerateSW({
      // these options encourage the ServiceWorkers to get in there fast
      // and not allow any straggling "old" SWs to hang around
      cleanupOutdatedCaches: true,
      clientsClaim: true,
      // Workbox's defaults, plus the project template scenes (about 18 MB): those are fetched when a
      // template is opened, not with the app. Their thumbnails stay precached so the catalog browses offline.
      exclude: [
        /^assets\/(svg-preprocessing|swiftray-trace|swiftray-boolean|swiftray-nesting)\//,
        /\.map$/,
        /^manifest.*\.js$/,
        /^assets\/project-templates\/.+\.bvg\.gz$/,
      ],
      maximumFileSizeToCacheInBytes: 1024 * 1024 * 100, // 100MB
      // A revision in the query binds the worker, loader and binary. Never fetch them
      // just because a user with the engine disabled opened the homepage.
      runtimeCaching: [
        {
          handler: 'CacheFirst',
          options: { cacheName: 'swiftray-nesting', expiration: { maxEntries: 6 } },
          urlPattern: /\/assets\/swiftray-nesting\/(worker\.mjs|nest\.mjs|swiftray-nesting\.wasm)\?v=[a-f0-9]{20}$/,
        },
        {
          handler: 'CacheFirst',
          options: { cacheName: 'swiftray-boolean', expiration: { maxEntries: 6 } },
          urlPattern: /\/assets\/swiftray-boolean\/swiftray-(?:curve-)?boolean\.wasm\?v=[a-f0-9]{20}$/,
        },
        {
          handler: 'CacheFirst',
          options: { cacheName: 'swiftray-trace', expiration: { maxEntries: 4 } },
          urlPattern: /\/assets\/swiftray-trace\/(worker\.mjs|swiftray-trace\.wasm)\?v=[a-f0-9]+$/,
        },
        {
          handler: 'CacheFirst',
          options: { cacheName: 'svg-preprocessing', expiration: { maxEntries: 6 } },
          urlPattern: /\/assets\/svg-preprocessing\/(worker\.mjs|swiftray-svg\.(mjs|wasm))\?v=[a-f0-9]+$/,
        },
      ],
      skipWaiting: true,
    }),
  ],
});
