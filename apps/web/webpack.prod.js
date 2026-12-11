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
      exclude: [/\.map$/, /^manifest.*\.js$/, /^assets\/project-templates\/.+\.bvg\.gz$/],
      maximumFileSizeToCacheInBytes: 1024 * 1024 * 100, // 100MB
      skipWaiting: true,
    }),
  ],
});
