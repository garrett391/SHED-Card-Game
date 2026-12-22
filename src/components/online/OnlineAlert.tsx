import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useOnlineStore } from '../../online/onlineStore';
import { theme } from '../theme';

/** Across the top of every screen at an online table, when something about
 *  your place at it needs saying. */
export function OnlineAlert() {
  const status = useOnlineStore((s) => s.status);
  const standIn = useOnlineStore((s) => s.room?.seats[s.room.you].standIn ?? false);
  const takeBack = useOnlineStore((s) => s.takeBack);
  if (status === 'lost') {
    return (
      <View style={styles.bar} accessibilityLiveRegion="polite">
        <Text style={styles.text}>
          Lost the table. Trying to get back… If the host's page closed or their phone locked, the
          game waits for them.
        </Text>
      </View>
    );
  }
  if (!standIn) return null;
  return (
    <View style={styles.bar} accessibilityLiveRegion="polite">
      <Text style={styles.text}>A bot is playing your cards.</Text>
      <Pressable
        onPress={takeBack}
        accessibilityRole="button"
        style={({ pressed }) => [styles.button, pressed && { opacity: 0.75 }]}
      >
        <Text style={styles.buttonText}>I'm back</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: theme.space.lg,
    paddingVertical: 8,
    backgroundColor: '#5a3a1c',
  },
  text: { flex: 1, color: '#f6e7c1', fontSize: 13, lineHeight: 18, fontWeight: '600' },
  button: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: theme.radius.md,
    backgroundColor: theme.color.accent,
  },
  buttonText: { color: '#1a1a1a', fontSize: 14, fontWeight: '800' },
});
