import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Lock } from 'lucide-react-native';
import { isFreePlayMode } from '../campaign/lastTable';
import { FREE_PLAY_ORDER, RULE_PRESETS, SIDE_ORDER } from '../campaign/presets';
import { RuleConfig } from '../engine/types';
import { Sheet } from './Sheet';
import { theme } from './theme';

/**
 * Choosing which table's rules to play by, for free play and online tables.
 *
 * Only variants you've BEATEN are on offer: the campaign frontier is
 * unlocked for the campaign, but stays exclusive to it until conquered.
 * Jake's Classic is always open, and the other worlds stay a secret until
 * they're beaten.
 */
export function TablePicker({
  visible,
  selected,
  completed,
  onPick,
  onClose,
}: {
  visible: boolean;
  selected: string;
  completed: Record<string, true>;
  onPick: (tableId: string) => void;
  onClose: () => void;
}) {
  const tables = [...FREE_PLAY_ORDER, ...SIDE_ORDER.filter((id) => completed[id])];
  return (
    <Sheet visible={visible} title="Choose a table" onClose={onClose}>
      <ScrollView bounces={false} contentContainerStyle={styles.list}>
        {tables.map((id) => (
          <ModeCard
            key={id}
            preset={RULE_PRESETS[id]}
            selected={selected === id}
            locked={!isFreePlayMode(id, completed)}
            onPress={() => onPick(id)}
          />
        ))}
      </ScrollView>
    </Sheet>
  );
}

function ModeCard({
  preset,
  selected,
  locked,
  onPress,
}: {
  preset: RuleConfig;
  selected: boolean;
  locked: boolean;
  onPress: () => void;
}) {
  const unlockHint = 'Beat this table in the campaign to unlock';
  return (
    <Pressable
      onPress={locked ? undefined : onPress}
      disabled={locked}
      accessibilityState={{ disabled: locked }}
      accessibilityLabel={locked ? `${preset.name}. Locked. ${unlockHint}` : undefined}
      style={[styles.card, selected && styles.cardSelected, locked && styles.cardLocked]}
    >
      <View style={styles.header}>
        <View style={[styles.radio, selected && styles.radioSelected]}>
          {selected && <View style={styles.radioDot} />}
        </View>
        <Text
          style={[styles.name, selected && styles.nameSelected, locked && styles.nameLocked]}
          numberOfLines={1}
        >
          {preset.name}
        </Text>
        {locked && <Lock size={14} color={theme.color.textMuted} strokeWidth={2.25} />}
      </View>
      {/* Locked variants keep their description hidden — discovering each
          rule twist is part of the campaign's reveal. */}
      <Text style={styles.desc}>{locked ? unlockHint : preset.description}</Text>
      {selected && !locked && <Text style={styles.flavor}>"{preset.flavorText}"</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: 12, paddingBottom: 4 },
  card: {
    backgroundColor: theme.color.feltBgDark,
    borderRadius: theme.radius.md,
    padding: theme.space.md,
    marginBottom: theme.space.sm,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  cardSelected: { borderColor: theme.color.accent },
  cardLocked: { opacity: 0.55 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  radio: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: theme.color.textMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioSelected: { borderColor: theme.color.accent },
  radioDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: theme.color.accent },
  name: { flex: 1, color: theme.color.textOnDark, fontSize: 16, fontWeight: '700' },
  nameSelected: { color: theme.color.accent },
  nameLocked: { color: theme.color.textMuted },
  desc: { color: theme.color.textMuted, fontSize: 13, lineHeight: 18 },
  flavor: { color: theme.color.textMuted, fontSize: 12, fontStyle: 'italic', marginTop: 6 },
});
