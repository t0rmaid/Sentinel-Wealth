import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.sentinelwealth.app',
  appName: 'Sentinel Wealth',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  plugins: {
    // ADR-051: l'unico gestore degli inset (systemBars | displayCutout | ime) è MainActivity.
    // Il listener di default di SystemBars sommerebbe un secondo padding IME (tastiera) al decorView.
    SystemBars: {
      insetsHandling: 'disable',
    },
  },
};

export default config;
