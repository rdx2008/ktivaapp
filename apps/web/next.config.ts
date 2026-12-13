import path from 'node:path';
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Imagem Docker enxuta para o Coolify.
  output: 'standalone',
  outputFileTracingRoot: path.join(process.cwd(), '..', '..'),
  transpilePackages: ['@plataforma/shared'],
  // Em dev, cada cliente abre em <slug>.localhost:3000.
  allowedDevOrigins: ['*.localhost'],
  poweredByHeader: false,
};

export default nextConfig;
