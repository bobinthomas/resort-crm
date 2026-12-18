import type { NextConfig } from 'next'
import { initOpenNextCloudflareForDev } from '@opennextjs/cloudflare'

initOpenNextCloudflareForDev()

// No `images.remotePatterns` entry is needed: the app uses no next/image,
// and clinic logos are stored in R2 and served same-origin via /api/assets/*.
const nextConfig: NextConfig = {}

export default nextConfig
