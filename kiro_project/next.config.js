/** @type {import('next').NextConfig} */
const nextConfig = {
  // Only use export output for production builds
  output: process.env.BUILD_MODE === 'electron' ? 'export' : undefined,
  trailingSlash: process.env.BUILD_MODE === 'electron',
  images: {
    unoptimized: process.env.BUILD_MODE === 'electron'
  },
  // Only change distDir for electron builds
  distDir: process.env.BUILD_MODE === 'electron' ? 'out' : '.next',
  experimental: {
    serverComponentsExternalPackages: ['better-sqlite3']
  },
  webpack: (config, { isServer }) => {
    if (isServer) {
      config.externals.push('better-sqlite3')
    }
    return config
  },
  // Only use asset prefix for electron builds
  assetPrefix: process.env.BUILD_MODE === 'electron' ? './' : '',
}

module.exports = nextConfig