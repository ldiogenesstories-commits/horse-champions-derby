import type { CapacitorConfig } from '@capacitor/cli';

// Test wrapper: the same web build, inside an Android and an iOS app.
// The app ID is a placeholder. Settle it before the first store upload: it can't be changed after.
const config: CapacitorConfig = {
  appId: 'com.horsechampionsderby.app',
  appName: 'Horse Champions Derby',
  webDir: 'dist',
};

export default config;
