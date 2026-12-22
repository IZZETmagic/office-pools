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
// iOS KEEPS REACT NATIVE'S, EXACTLY AS BEFORE, so this change cannot move anything on an
// iPhone. (Both versions leave create-pool's Back / Next partly under the iOS keyboard: that
// screen is a page sheet that starts below the status bar. Known, separate, 2026-12-22.)
//
// keyboardAvoid.guard.test.ts fails if a screen goes back to a KeyboardAvoidingView that
// does nothing on Android.
// =============================================================

import type { ReactNode } from 'react';
import { KeyboardAvoidingView as RNKeyboardAvoidingView, Platform, type StyleProp, type ViewStyle } from 'react-native';
import { KeyboardAvoidingView as LibraryKeyboardAvoidingView } from 'react-native-keyboard-controller';

export function KeyboardAvoid({ style, children }: { style?: StyleProp<ViewStyle>; children: ReactNode }) {
  if (Platform.OS === 'ios') {
    return (
      <RNKeyboardAvoidingView behavior="padding" style={style}>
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
