import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.chat247.app',
  appName: 'Chat247',
  webDir: 'dist',
  server: {
    androidScheme: 'https'
  }
};

export default config;
