import { Link, router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Icon, Input, Text, Wordmark, Pressable } from '@/components/ui';
import { KeyboardAvoid } from '@/components/ui/KeyboardAvoid';
import { useAuth } from '@/lib/auth';
import { useTheme, withOpacity } from '@/theme';

export default function SignInScreen() {
  const theme = useTheme();
  const { signIn } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit() {
    setError(null);
    setLoading(true);
    const result = await signIn(email.trim(), password);
    setLoading(false);
    if (result.error) setError(result.error);
  }

  function handleForgotPassword() {
    const typed = email.trim();
    router.push({ pathname: '/(auth)/forgot-password', params: typed ? { email: typed } : {} });
  }

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: theme.colors.snow }}
      edges={['top', 'bottom', 'left', 'right']}
    >
      {/* KeyboardAvoid, not React Native's KeyboardAvoidingView: see components/ui/KeyboardAvoid.tsx. */}
      <KeyboardAvoid style={{ flex: 1 }}>
        <View style={{ flex: 1, paddingHorizontal: theme.spacing.xl }}>
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: theme.spacing.lg }}>
            <Icon name="trophy.fill" color="primary" size={64} />
            <Wordmark size={36} />
            <Text variant="body" color="slate" align="center">
              Predict. Compete. Win.
            </Text>
          </View>

          <View style={{ gap: theme.spacing.lg, paddingBottom: theme.spacing.xl }}>
            {error ? (
              <View
                style={{
                  padding: theme.spacing.md,
                  borderRadius: theme.radii.md,
                  backgroundColor: theme.colors.redLight,
                }}
              >
                <Text variant="body" color="redText" align="center">
                  {error}
                </Text>
              </View>
            ) : null}

            <Input
              value={email}
              onChangeText={setEmail}
              placeholder="Email"
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              textContentType="emailAddress"
              returnKeyType="next"
            />

            <Input
              value={password}
              onChangeText={setPassword}
              placeholder="Password"
              secureTextEntry
              autoCapitalize="none"
              autoComplete="current-password"
              textContentType="password"
              returnKeyType="go"
              onSubmitEditing={handleSubmit}
            />

            <Button
              title="Sign In"
              size="lg"
              fullWidth
              loading={loading}
              disabled={!email || !password}
              onPress={handleSubmit}
            />

            <Pressable
              onPress={handleForgotPassword}
              style={({ pressed }) => ({
                alignSelf: 'center',
                opacity: pressed ? 0.6 : 1,
                paddingVertical: theme.spacing.sm,
              })}
            >
              <Text variant="cardTitle" color="primaryText">
                Forgot password?
              </Text>
            </Pressable>
          </View>

          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'center',
              alignItems: 'center',
              gap: theme.spacing.sm,
              paddingTop: theme.spacing.lg,
            }}
          >
            <Text variant="body" color="slate">
              Don&apos;t have an account?
            </Text>
            <Link href="/(auth)/sign-up" asChild>
              <Pressable>
                {({ pressed }) => (
                  <Text variant="cardTitle" color="primaryText" style={{ opacity: pressed ? 0.6 : 1 }}>
                    Sign Up
                  </Text>
                )}
              </Pressable>
            </Link>
          </View>
        </View>
      </KeyboardAvoid>
    </SafeAreaView>
  );
}
