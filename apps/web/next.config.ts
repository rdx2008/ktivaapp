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
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          // O site de um cliente não pode ser embutido em página de terceiros (clickjacking).
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Content-Security-Policy', value: "frame-ancestors 'self'; object-src 'none'; base-uri 'self'" },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
          // Só tem efeito em https; em http o navegador ignora.
          { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
        ],
      },
    ];
  },
};

export default nextConfig;
