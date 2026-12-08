import type { NextConfig } from 'next';
import { PHASE_DEVELOPMENT_SERVER } from 'next/constants';

export default function nextConfig(phase: string): NextConfig {
  const isDevServer = phase === PHASE_DEVELOPMENT_SERVER;

  return {
    distDir: isDevServer ? '.next/cache/dev' : '.next',
    reactStrictMode: true,
    eslint: {
      ignoreDuringBuilds: true,
    },
    typescript: {
      ignoreBuildErrors: false,
    },
    // Allow access to remote image placeholder.
    images: {
      remotePatterns: [
        {
          protocol: 'https',
          hostname: 'picsum.photos',
          port: '',
          pathname: '/**', // This allows any path under the hostname
        },
      ],
    },
    output: 'standalone',
    serverExternalPackages: ['@google/genai'],
    outputFileTracingExcludes: {
      '*': [
        '.next/cache/**',
        '.playwright-cli/**',
        'node_modules/@swc/core*',
        'node_modules/typescript/**',
        'node_modules/eslint/**',
        'node_modules/firebase-tools/**',
        'node_modules/caniuse-lite/**',
        'node_modules/pdfjs-dist/**',
        'node_modules/pdf-lib/**',
        'node_modules/docx/**',
        'node_modules/mammoth/**',
        'node_modules/jszip/**',
        'node_modules/lucide-react/**',
        '**/next/dist/build/webpack/**',
        '**/next/dist/build/webpack-build/**',
        '**/next/dist/build/webpack-config*',
        '**/next/dist/build/babel/**',
        '**/next/dist/build/swc/**',
        '**/next/dist/build/turbopack-build/**',
        '**/next/dist/build/templates/**',
        '**/next/dist/build/analysis/**',
        '**/next/dist/build/jest/**',
        '**/next/dist/build/type-check*',
        '**/next/dist/build/collect-build-traces*',
        '**/next/dist/server/dev/next-dev-server*',
        '**/next/dist/server/dev/hot-reloader-webpack*',
        '**/next/dist/server/dev/hot-reloader-turbopack*',
        '**/next/dist/server/dev/turbopack*',
        '**/next/dist/compiled/next-devtools/**',
        '**/next/dist/compiled/next-server/*-experimental*',
        '**/next/dist/compiled/next-server/*-turbo*',
        '**/next/dist/compiled/webpack/**',
        '**/next/dist/compiled/babel/**',
        '**/next/dist/compiled/babel-packages/**',
        '**/next/dist/compiled/@babel/**',
        '**/next/dist/compiled/amphtml-validator/**',
        '**/next/dist/compiled/@ampproject/**',
        '**/next/dist/compiled/terser/**',
        '**/next/dist/compiled/postcss-*/**',
        '**/next/dist/compiled/cssnano-simple/**',
        '**/next/dist/compiled/browserslist/**',
        '**/next/dist/compiled/acorn/**',
        '**/next/dist/compiled/@vercel/nft/**',
        '**/next/dist/compiled/react-dom-experimental/**',
        '**/next/dist/compiled/react-server-dom-*-experimental/**',
        '**/next/dist/compiled/react-server-dom-turbopack/**',
        '**/next/dist/compiled/edge-runtime/**',
        '**/next/dist/compiled/@edge-runtime/**',
      ],
    },
    transpilePackages: ['motion'],
    webpack: (config, { dev }) => {
      config.resolve = config.resolve || {};
      config.resolve.alias = {
        ...(config.resolve.alias || {}),
        canvas: false,
      };
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      if (dev && process.env.DISABLE_HMR === 'true') {
        config.watchOptions = {
          ignored: /.*/,
        };
      }
      return config;
    },
  };
}
