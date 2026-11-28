/** @type {import('next').NextConfig} */
const nextConfig = {
  // R3F + Three.js require transpilation of some packages
  transpilePackages: [
    'three',
    '@react-three/fiber',
    '@react-three/drei',
    '@react-three/postprocessing',
  ],

  // Web Worker support — allow .worker.ts files
  webpack: (config, { isServer }) => {
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
      };
    }

    // Allow importing GLSL shaders as strings (Phase 4+)
    config.module.rules.push({
      test: /\.(glsl|vs|fs|vert|frag)$/,
      use: 'raw-loader',
      exclude: /node_modules/,
    });

    return config;
  },

  // Performance: compress and optimize images
  images: {
    formats: ['image/webp'],
  },

  // Strict React mode
  reactStrictMode: true,
};

export default nextConfig;
