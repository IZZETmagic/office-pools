// =============================================================
// KeyboardAvoid — moves a screen's content up out of the keyboard, on both platforms
// =============================================================
// ⚠ ANDROID: React Native's KeyboardAvoidingView was given no `behavior` there and left
// the job to the window shrinking for the keyboard (`adjustResize`). The app draws
// edge-to-edge, and edge-to-edge stops the window shrinking, so the keyboard simply
// covered the fields: Ryan's Android phone, sign-in, 2026-12-22. Android now uses
// react-native-keyboard-controller's KeyboardAvoidingView, which follows the keyboard
// itself (KeyboardProvider is mounted in app/_layout.tsx).
//
// ⚠ iOS: React Native's KeyboardAvoidingView. It works out the overlap as (its own bottom)
// − (the keyboard's top), but it knows its own position only from the top of the screen it
// is in, while the keyboard's comes from the top of the phone's screen. On a full screen the
// two tops are the same. A PAGE SHEET (create-pool, `presentation: 'modal'`) starts lower
// down, so the lift comes up short by that gap and the buttons sat under the keyboard (Ryan,
// 2026-12-22). Such a screen passes the gap as `sheetOffset`, which it must MEASURE: see
// `useSheetOffset`. ⚠ It cannot be measured from in here: inside a sheet React Native's
// measureInWindow and the safe-area frame both answer from the sheet's own top (measured 0).
//
// keyboardAvoid.guard.test.ts fails if a screen goes back to a KeyboardAvoidingView that
// does nothing on Android.
// =============================================================

import { useCallback, useState, type ReactNode } from 'react';
import {
  KeyboardAvoidingView as RNKeyboardAvoidingView,
  Platform,
  useWindowDimensions,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { KeyboardAvoidingView as LibraryKeyboardAvoidingView } from 'react-native-keyboard-controller';

type Props = {
  style?: StyleProp<ViewStyle>;
  /** iOS only: how far down the phone's screen this screen starts (a page sheet). See `useSheetOffset`. */
  sheetOffset?: number;
  children: ReactNode;
};

export function KeyboardAvoid({ style, sheetOffset = 0, children }: Props) {
  if (Platform.OS === 'ios') {
    return (
      <RNKeyboardAvoidingView behavior="padding" keyboardVerticalOffset={sheetOffset} style={style}>
        {children}
      </RNKeyboardAvoidingView>
    );
  }
  return (
    <LibraryKeyboardAvoidingView behavior="padding" style={style}>
      {children}
    </LibraryKeyboardAvoidingView>
  );
}

/**
 * For a screen shown as a page sheet: put `onLayout` on its OUTERMOST view and pass `sheetOffset`
 * to KeyboardAvoid. A page sheet sits on the bottom of the screen, so the gap above it is the
 * window's height less the sheet's. Measured, so it is right on every iPhone (62pt on an iPhone
 * 17 Pro) and 0 on a full screen.
 */
export function useSheetOffset(): { sheetOffset: number; onLayout: (e: LayoutChangeEvent) => void } {
  const { height: windowHeight } = useWindowDimensions();
  const [sheetHeight, setSheetHeight] = useState<number | null>(null);
  const onLayout = useCallback((e: LayoutChangeEvent) => setSheetHeight(e.nativeEvent.layout.height), []);
  const sheetOffset = sheetHeight === null ? 0 : Math.max(0, Math.round(windowHeight - sheetHeight));
  return { sheetOffset, onLayout };
}
