import type { NextConfig } from "next";

// cacheComponents fica desligado: todo dado do HubSystem depende do usuário
// logado e da RLS, então cache no servidor raramente é seguro (ver docs/adr/0003).
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=(self)" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // O log de Server Functions (só em desenvolvimento) imprime os argumentos, inclusive a senha do login.
  logging: { serverFunctions: false },
  // Importação envia lotes de até 1.000 linhas por chamada.
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
  // O kit "HubSystem no computador" é montado em .zip na hora do download, a partir destes arquivos.
  outputFileTracingIncludes: {
    "/escala/instalar/kit": ["./tools/hub-local/**/*", "./tools/escala-kit/**/*", "./scripts/prospectador/bridge.py", "./scripts/prospectador/compose.hub.yml", "./scripts/prospectador/install.ps1"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
