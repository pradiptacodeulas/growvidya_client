import process from 'node:process';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const backendTarget = (env.VITE_SERVER_BASE_URL || 'http://localhost:5172').replace(/\/+$/, '');

  const proxyConfig = {
    target: backendTarget,
    changeOrigin: true,
    secure: false,
    xfwd: true,
  };

  return {
    plugins: [react()],
    base: '/',
    server: {
      proxy: {
        '/api': proxyConfig,
        '/upload': proxyConfig,
        '/vidya_assets': proxyConfig,
        '/assets': proxyConfig,
        '/socket.io': {
          ...proxyConfig,
          ws: true,
        },
      },
    },
    optimizeDeps: {
      include: [
        'react-select',
        'react-select/creatable',
        'react-bootstrap',
        '@floating-ui/react',
        '@fullcalendar/react',
        '@fullcalendar/daygrid',
        '@fullcalendar/timegrid',
        '@fullcalendar/list',
        '@fullcalendar/interaction',
        '@fullcalendar/bootstrap5',
      ],
    },
  };
});
