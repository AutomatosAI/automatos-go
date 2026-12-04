// The key card in Auto's thread (PRD-287 US-407): a native card in the app's own primitives, so each
// style dresses it as it dresses every card of Auto's (Studio's card, Play's surface, HUD's panel;
// HUD shows it in a sheet, HudKeyCard.tsx). The provider's label, the reason line, the key in a secure
// field (no autocorrect, no capitals, no suggestions, no autofill), the address only where the
// provider needs one, and Save; then what the save did, in words (view.ts). Every change of state is
// a live region that is also announced (rule 10.2). The key is the card's state alone (use-key-card).

import { StyleSheet, View } from 'react-native';

import { RefusalText } from '../chat/cards/CardNotes';
import { useTokens } from '../styles/theme';
import { Button, Card, Text, TextField, useAnnounce } from '../ui';
import { KEY_ADDRESS_MAX_CHARS, KEY_MAX_CHARS } from './config';
import type { KeyCardRow } from './rows';
import { KEY_CARD_COPY } from './strings';
import { useKeyCard, type KeyCardControls } from './use-key-card';
import type { FormView, Line, MoveView, ResultView } from './view';

const TITLE_LEVEL = 4;
const LINE_LEVEL = 6;

type FormProps = { readonly form: FormView; readonly controls: KeyCardControls };

function KeyForm({ form, controls }: FormProps) {
  const { spacing } = useTokens();
  return (
    <View style={{ gap: spacing.space3 }}>
      <TextField
        label={form.keyLabel}
        helper={KEY_CARD_COPY.keyHint}
        value={form.key}
        onChangeText={controls.setKey}
        disabled={!form.editable}
        maxLength={KEY_MAX_CHARS}
        secureTextEntry
        autoCorrect={false}
        autoCapitalize="none"
        spellCheck={false}
        autoComplete="off"
        textContentType="none"
        importantForAutofill="no"
      />
      {form.address === null ? null : (
        <TextField
          label={KEY_CARD_COPY.addressField}
          helper={KEY_CARD_COPY.addressHint}
          value={form.address}
          onChangeText={controls.setAddress}
          disabled={!form.editable}
          maxLength={KEY_ADDRESS_MAX_CHARS}
          keyboardType="url"
          autoCorrect={false}
          autoCapitalize="none"
          spellCheck={false}
          autoComplete="off"
          textContentType="URL"
        />
      )}
      <View style={styles.actions}>
        <Button
          label={form.save.label}
          accessibilityLabel={form.save.accessibilityLabel}
          onPress={controls.save}
          size="sm"
          busy={form.save.busy}
          disabled={form.save.disabled}
        />
      </View>
    </View>
  );
}

function Lines({ lines }: { readonly lines: readonly Line[] }) {
  return lines.map((line) => (
    <Text key={line.key} level={LINE_LEVEL}>
      {line.text}
    </Text>
  ));
}

type MoveProps = { readonly move: MoveView; readonly onMove: () => void };

function MoveOffer({ move, onMove }: MoveProps) {
  const { spacing } = useTokens();
  const outcome = [...move.moved, ...move.notMoved].map((line) => line.text).join(' ');
  useAnnounce(outcome || null);
  return (
    <View style={{ gap: spacing.space2 }}>
      {move.heading ? <Text level={LINE_LEVEL}>{move.heading}</Text> : null}
      <Lines lines={move.agents} />
      {move.more ? (
        <Text level={LINE_LEVEL} tone="muted">
          {move.more}
        </Text>
      ) : null}
      {move.action ? (
        <View style={styles.actions}>
          <Button
            label={move.action.label}
            accessibilityLabel={move.action.accessibilityLabel}
            accessibilityHint={move.action.hint}
            onPress={onMove}
            size="sm"
            variant="outline"
            busy={move.action.busy}
          />
        </View>
      ) : null}
      <RefusalText text={move.refusal} />
      <View accessibilityLiveRegion="polite" style={{ gap: spacing.space2 }}>
        {move.moved.length > 0 ? (
          <Text level={LINE_LEVEL}>{KEY_CARD_COPY.movedHeading}</Text>
        ) : null}
        <Lines lines={move.moved} />
        {move.notMoved.length > 0 ? (
          <Text level={LINE_LEVEL}>{KEY_CARD_COPY.notMovedHeading}</Text>
        ) : null}
        <Lines lines={move.notMoved} />
      </View>
    </View>
  );
}

type ResultProps = { readonly result: ResultView; readonly onMove: () => void };

function KeyResult({ result, onMove }: ResultProps) {
  const { spacing } = useTokens();
  const said = [result.works, result.auto].filter(Boolean).join(' ');
  useAnnounce(said);
  return (
    <View style={{ gap: spacing.space3 }}>
      <View accessibilityLiveRegion="polite" style={{ gap: spacing.space2 }}>
        <Text level={LINE_LEVEL} tone="success">
          {result.works}
        </Text>
        {result.auto ? <Text level={LINE_LEVEL}>{result.auto}</Text> : null}
      </View>
      {result.agents ? <MoveOffer move={result.agents} onMove={onMove} /> : null}
      {result.agentsUnread ? (
        <Text level={LINE_LEVEL} tone="muted">
          {result.agentsUnread}
        </Text>
      ) : null}
    </View>
  );
}

function UncheckedNote({ text }: { readonly text: string }) {
  useAnnounce(text);
  return (
    <View accessibilityLiveRegion="polite">
      <Text level={LINE_LEVEL}>{text}</Text>
    </View>
  );
}

/** The card's content: in the thread's card, or in HUD's sheet. */
export function KeyCardBody({ controls }: { readonly controls: KeyCardControls }) {
  const { spacing } = useTokens();
  const { view } = controls;
  return (
    <View style={{ gap: spacing.space3 }}>
      <Text variant="mono" tone="muted">
        {view.eyebrow}
      </Text>
      <Text level={TITLE_LEVEL} accessibilityRole="header">
        {view.title}
      </Text>
      {view.reason ? (
        <Text level={LINE_LEVEL} tone="muted">
          {view.reason}
        </Text>
      ) : null}
      {view.form ? <KeyForm form={view.form} controls={controls} /> : null}
      <RefusalText text={view.refusal} />
      {view.unchecked ? <UncheckedNote text={view.unchecked} /> : null}
      {view.result ? <KeyResult result={view.result} onMove={controls.moveThem} /> : null}
    </View>
  );
}

export type KeyCardProps = { readonly card: KeyCardRow };

/** One reply's key card in the thread (ThreadCards). */
export function KeyCard({ card }: KeyCardProps) {
  const controls = useKeyCard(card);
  return (
    <Card padding="space5">
      <KeyCardBody controls={controls} />
    </Card>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
});
