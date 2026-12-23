import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.aelios.teamapp',
  appName: 'AELIOS',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
    backgroundColor: '#000000',
  },
  plugins: {
    Filesystem: {
      // Uses app-private Directory.Data so admin archives persist offline & across logouts
    },
  },
};

export default config;
