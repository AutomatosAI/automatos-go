// /connect's screens: Connect (index) and the QR scanner (scan, US-006g), header-less like the root.
// Outside the signed-in group: the gate sends a phone here, so nothing here waits on a session. The
// phone's store has its say about the person's age first (R16, src/age/AgeStep.tsx), also when a
// pairing link or the gate opens this before Welcome does.
import { Stack } from 'expo-router';

import { AgeStep } from '../../src/age/AgeStep';

export default function ConnectLayout() {
  return (
    <AgeStep>
      <Stack screenOptions={{ headerShown: false }} />
    </AgeStep>
  );
}
