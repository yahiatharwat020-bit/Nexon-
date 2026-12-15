import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.nexus.productivity',
  appName: 'NEXUS',
  webDir: 'dist',
  backgroundColor: '#421121',
  server: {
    androidScheme: 'https',
  },
  android: {
    backgroundColor: '#421121',
    allowMixedContent: false,
  },
  plugins: {
    SystemBars: {
      insetsHandling: 'css',
      initialViewportFitValueHint: 'cover',
    },
    LocalNotifications: {
      iconColor: '#641F35',
    },
  },
};

export default config;
