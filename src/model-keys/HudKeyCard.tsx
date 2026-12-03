// HUD's key card (PRD-287 US-407). HUD draws no thread cards (its transcript is the newest turn), so,
// as with an approval (src/approvals/use-hud-approval.tsx), the card of Auto's newest reply is
// offered from a line under the state chip ('◆ OPENAI KEY · OPEN'), which opens it in the
// foundation's Sheet in HUD's dress. It does not open by itself: the reply's words say why Auto asks.
// The card keeps its state while the sheet is closed and opened again; a new turn takes it away.

import { useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { ThreadState } from '../chat/controller/thread';
import { threadRows } from '../chat/view-model';
import { Button, Sheet } from '../ui';
import { KeyCardBody } from './KeyCard';
import { hudKeyCard, type KeyCardRow } from './rows';
import { KEY_CARD_COPY } from './strings';
import { useKeyCard } from './use-key-card';

export type HudKeyCardLine = {
  /** The way in and its sheet; nothing while the newest reply carries no key card. */
  readonly line: ReactNode;
};

function HudKeyCard({ card }: { readonly card: KeyCardRow }) {
  const controls = useKeyCard(card);
  const [open, setOpen] = useState(false);
  return (
    <>
      {open ? null : (
        <View style={styles.line}>
          <Button
            label={KEY_CARD_COPY.hudOpen(card.label)}
            accessibilityLabel={KEY_CARD_COPY.hudOpenLabel(card.label)}
            onPress={() => setOpen(true)}
            variant="outline"
            size="sm"
          />
        </View>
      )}
      <Sheet visible={open} onClose={() => setOpen(false)}>
        <KeyCardBody controls={controls} />
      </Sheet>
    </>
  );
}

export function useHudKeyCard(state: ThreadState): HudKeyCardLine {
  const card = useMemo(() => hudKeyCard(threadRows(state)), [state]);
  return { line: card ? <HudKeyCard key={card.key} card={card} /> : null };
}

const styles = StyleSheet.create({
  line: { alignSelf: 'center' },
});
