import { router, type Href } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';

import { bannerScreen } from './homeBanner';

/** Opens a SportPool page from staff's message: the app's own screen, or the browser. */
export function openSitePage(path: string) {
  const screen = bannerScreen(path);
  if (screen) router.navigate(screen as Href);
  else
    WebBrowser.openBrowserAsync(`https://sportpool.io${path}`).catch((err) =>
      console.warn('[openSitePage] could not open', err),
    );
}
