import { Platform } from 'react-native';
import { registerRootComponent } from 'expo';
import App from './src/App';

if (Platform.OS !== 'web') {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@livekit/react-native').registerGlobals();
}
registerRootComponent(App);
