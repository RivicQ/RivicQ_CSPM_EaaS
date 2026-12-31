import { defineConfig, loadEnv } from 'vite';
import { readFileSync } from 'node:fs';

const homepage = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).homepage;

export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, process.cwd(), ['REACT_APP_', 'PUBLIC_URL']);
  const base = env.PUBLIC_URL ?? (command === 'build' ? new URL(homepage).pathname : '/');
  const publicPath = base.replace(/\/+$/, '');
  const client = { PUBLIC_URL: publicPath, NODE_ENV: mode };
  for (const key of ['API_URL', 'EAAS_API_URL', 'EDITION', 'STRIPE_PAYMENT_LINK_URL', 'SUPABASE_PUBLISHABLE_KEY',
    'SUPABASE_URL', 'ZOHO_BOOKINGS_URL']) {
    const name = 'REACT_APP_' + key;
    if (env[name] !== undefined) client[name] = env[name];
  }
  return {
    base: publicPath + '/',
    define: { 'process.env': JSON.stringify(client) },
    server: {
      proxy: {
        '^/api(?:/|$)': { target: env.REACT_APP_API_PROXY || 'http://localhost:9090', changeOrigin: true }
      }
    },
    build: {
      outDir: 'build',
      assetsDir: 'static/js',
      sourcemap: process.env.GENERATE_SOURCEMAP === 'true'
    }
  };
});
