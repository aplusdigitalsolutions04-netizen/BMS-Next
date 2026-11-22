import type { NextConfig } from 'next'

const config: NextConfig = {
  // A second dev server (another port) can use its own build folder: NEXT_DIST_DIR=.next-test. Default is unchanged.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  devIndicators: false,
  serverExternalPackages: ['pdf-parse', 'bcryptjs', 'nodemailer'],
  experimental: {
    optimizePackageImports: ['lucide-react', 'recharts'],
  },
}

export default config
