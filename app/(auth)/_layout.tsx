// The signed-out group: loading while Clerk reads its stored client, home once a session is active
// (a returning user, or a sign-in that just completed), otherwise the sign-in screens, once the
// phone's store has had its say about the person's age (R16, src/age/AgeStep.tsx). Mounted only
// under AuthRoot with a key configured, so useAuthSession() always has a session to read.
import { Redirect, Stack } from 'expo-router';

import { AgeStep } from '../../src/age/AgeStep';
import { useAuthSession } from '../../src/auth/AuthRoot';
import { routes } from '../../src/navigation/routes';
import { LoadingState, Screen } from '../../src/ui';

export default function AuthLayout() {
  const { isLoaded, isSignedIn } = useAuthSession();
  if (!isLoaded) {
    return (
      <Screen>
        <LoadingState />
      </Screen>
    );
  }
  if (isSignedIn) return <Redirect href={routes.home} />;
  return (
    <AgeStep>
      <Stack screenOptions={{ headerShown: false }} />
    </AgeStep>
  );
}
