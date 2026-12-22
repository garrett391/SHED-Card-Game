import { Pressable, StyleSheet, Text, View } from 'react-native';
import { RuleConfig } from '../engine/types';
import { theme } from './theme';

/** Which table's rules are being played, with a way to change them for
 *  whoever may. */
export function TableCard({ rules, onChange }: { rules: RuleConfig; onChange?: () => void }) {
  return (
    <Pressable
      onPress={onChange}
      disabled={!onChange}
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.75 }]}
      accessibilityRole={onChange ? 'button' : undefined}
      accessibilityLabel={onChange && `Table: ${rules.name}. Tap to change.`}
    >
      <View style={styles.body}>
        <Text style={styles.name} numberOfLines={1}>{rules.name}</Text>
        <Text style={styles.desc} numberOfLines={onChange ? 2 : undefined}>{rules.description}</Text>
      </View>
      {onChange && <Text style={styles.change}>Change</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: theme.color.feltBgDark,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(244,196,48,0.5)',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  body: { flex: 1, gap: 3 },
  name: { color: theme.color.accent, fontFamily: theme.font.western, fontSize: 20 },
  desc: { color: '#c9d2ce', fontSize: 13, lineHeight: 18 },
  change: { color: theme.color.accent, fontSize: 13, fontWeight: '700' },
});
