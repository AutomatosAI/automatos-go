// The signed-out group: signing in needs Clerk, so it waits until Clerk has loaded (SessionWait: it
// says when Clerk can't be reached, with another try and the way back to Welcome); home once a
// session is active (a returning user, or a sign-in that just completed), otherwise the sign-in
// screens, once the phone's store has had its say about the person's age (R16,
// src/age/AgeStep.tsx). Mounted only under AuthRoot with a key configured, so useAuthSession()
// always has a session to read.
import { Redirect, Stack } from 'expo-router';

import { AgeStep } from '../../src/age/AgeStep';
import { SessionWait } from '../../src/app-state/SessionWait';
import { useAuthSession } from '../../src/auth/AuthRoot';
import { routes } from '../../src/navigation/routes';
import { useGoBack } from '../../src/navigation/use-go-back';

export default function AuthLayout() {
  const { reach, isSignedIn } = useAuthSession();
  const back = useGoBack(routes.welcome);
  if (reach !== 'ready') return <SessionWait onBack={back} />;
  if (isSignedIn) return <Redirect href={routes.home} />;
  return (
    <AgeStep>
      <Stack screenOptions={{ headerShown: false }} />
    </AgeStep>
  );
}
