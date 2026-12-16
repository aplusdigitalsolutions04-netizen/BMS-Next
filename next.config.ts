import type { NextConfig } from 'next'

const config: NextConfig = {
  // A second dev server (another port) can use its own build folder: NEXT_DIST_DIR=.next-test. Default is unchanged.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  devIndicators: false,
  serverExternalPackages: ['pdf-parse', 'bcryptjs', 'nodemailer'],
  experimental: {
    optimizePackageImports: ['lucide-react', 'recharts'],
    // /api/* goes through middleware, which buffers request bodies and cuts them at 10 MB by default,
    // so bigger uploads (documents, ZIPs) failed. Raised to 200 MB (keep in sync with MAX_UPLOAD_MB).
    middlewareClientMaxBodySize: '200mb',
  },
}

export default config
