// "Automatos Go is for 18 and over" (R16): what a person sees when the phone's store says they are
// under 18, in place of every way in (AgeStop.tsx). No way on, no Back, and no age question. Opened
// on a phone that already held the mark, it reads the store again (use-age.ts); only a clear 18 or
// over takes it away. Drawn as the style's edge screens are (src/styles/edges): the brand line, then the
// words in the style's panel, with Auto asleep at the head of Arcade's and Candy's window.

import { StyleSheet, View } from 'react-native';

import { EDGE_METRICS } from '../styles/edges/metrics';
import { EdgeBrand, EdgePanel, useEdgePaint } from '../styles/edges/parts';
import { useStyle } from '../styles/theme';
import { Screen, Text } from '../ui';
import { ADULTS_ONLY_COPY } from './strings';
import { useReadAgainAtOpen } from './use-age';

export function AdultsOnlyScreen() {
  const style = useStyle();
  const paint = useEdgePaint();
  useReadAgainAtOpen();
  const line = style.type.body(EDGE_METRICS.messageSize, 400, {
    leading: EDGE_METRICS.messageLeading,
  });
  return (
    <Screen scroll ground="not-running" autoState="sleeping">
      <EdgeBrand dimmed />
      <View style={styles.middle}>
        <EdgePanel
          line={ADULTS_ONLY_COPY.panel}
          label={ADULTS_ONLY_COPY.panelLabel}
          gap={EDGE_METRICS.gap}
          auto="sleeping"
        >
          <Text
            accessibilityRole="header"
            style={[style.type.display('notRunning'), { color: paint.text }]}
          >
            {ADULTS_ONLY_COPY.title}
          </Text>
          <Text style={[line, { color: paint.text }]}>{ADULTS_ONLY_COPY.lead}</Text>
          <Text style={[line, { color: paint.text2 }]}>{ADULTS_ONLY_COPY.again}</Text>
        </EdgePanel>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  middle: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: EDGE_METRICS.padX,
    paddingBottom: EDGE_METRICS.action.padBottom,
  },
});
