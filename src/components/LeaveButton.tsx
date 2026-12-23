/**
 * The way out of a table, where the back arrow would be. On this device the
 * game is saved as it goes, so it leaves at once and Home offers to resume.
 * Online it's a real goodbye (a bot plays on with your cards, or, if it's
 * your table, the game ends for everybody), so that one asks twice.
 */
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';
import { LogOut } from 'lucide-react-native';
import { useOnlineStore } from '../online/onlineStore';
import { useConfirm } from '../table/useConfirm';
import { theme } from './theme';

export function LeaveButton() {
  const router = useRouter();
  return <Leave label="Leave table" text="Leave" onPress={() => router.dismissTo('/')} />;
}

export function OnlineLeaveButton() {
  const router = useRouter();
  const hosting = useOnlineStore((s) => s.hosting);
  const leave = useConfirm(() => {
    useOnlineStore.getState().leave();
    router.dismissTo('/');
  });
  const text = leave.armed ? (hosting ? 'End game?' : 'Sure?') : 'Leave';
  return (
    <Leave
      label={leave.armed ? 'Tap again to leave' : hosting ? 'Close table' : 'Leave table'}
      text={text}
      armed={leave.armed}
      onPress={leave.press}
    />
  );
}

function Leave({
  label,
  text,
  armed = false,
  onPress,
}: {
  label: string;
  text: string;
  armed?: boolean;
  onPress: () => void;
}) {
  const colour = armed ? theme.color.accent : theme.color.textOnDark;
  return (
    <Pressable
      onPress={onPress}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      {/* Turned round, so the arrow points the way the back arrow would. */}
      <LogOut size={18} color={colour} strokeWidth={2.25} style={styles.icon} />
      <Text style={[styles.text, { color: colour }]}>{text}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  icon: { transform: [{ scaleX: -1 }] },
  text: { fontSize: 14, fontWeight: '700' },
  pressed: { opacity: 0.6 },
});
