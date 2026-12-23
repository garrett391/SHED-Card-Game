import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { LINE_LIMIT } from '../../online/protocol';
import { useOnlineStore } from '../../online/onlineStore';
import { useProfileStore } from '../../store/profileStore';
import { OWN_LINES, QUICK_LINES } from '../../table/quickChat';
import { Button } from '../Button';
import { Sheet } from '../Sheet';
import { theme } from '../theme';

/**
 * Something to say to the table, in one tap: your own lines first, then
 * the ones everybody has. The line shows as a speech bubble by your name,
 * on every screen at the table.
 */
export function QuickChat({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const own = useProfileStore((s) => s.chatLines);
  const [editing, setEditing] = useState<string[] | null>(null);

  const close = () => {
    setEditing(null);
    onClose();
  };
  const say = (line: string) => {
    useOnlineStore.getState().say(line);
    close();
  };

  if (editing) {
    const save = () => {
      useProfileStore.getState().setChatLines(editing);
      setEditing(null);
    };
    return (
      <Sheet visible={visible} title="Your lines" onClose={close} form>
        {editing.map((line, i) => (
          <TextInput
            key={i}
            value={line}
            onChangeText={(text) => setEditing(editing.map((l, j) => (j === i ? text : l)))}
            style={styles.input}
            placeholder={`Line ${i + 1}`}
            placeholderTextColor={theme.color.textMuted}
            maxLength={LINE_LIMIT}
            accessibilityLabel={`Your line ${i + 1}`}
            returnKeyType="done"
            onSubmitEditing={save}
          />
        ))}
        <Button title="Save" onPress={save} />
      </Sheet>
    );
  }

  return (
    <Sheet visible={visible} title="Say something" onClose={close}>
      <ScrollView contentContainerStyle={styles.lines}>
        {[...own, ...QUICK_LINES.filter((l) => !own.includes(l))].map((line, i) => (
          <Pressable
            key={line}
            onPress={() => say(line)}
            accessibilityRole="button"
            accessibilityLabel={`Say: ${line}`}
            style={({ pressed }) => [
              styles.line,
              i < own.length && styles.ownLine,
              pressed && { opacity: 0.7 },
            ]}
          >
            <Text style={styles.lineText}>{line}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <Pressable
        onPress={() =>
          setEditing(Array.from({ length: OWN_LINES }, (_, i) => own[i] ?? ''))
        }
        accessibilityRole="button"
        style={({ pressed }) => [styles.edit, pressed && { opacity: 0.7 }]}
      >
        <Text style={styles.editText}>
          {own.length > 0 ? 'Edit your lines' : 'Add your own lines'}
        </Text>
      </Pressable>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  lines: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 4,
  },
  // Shaped like the bubble it'll become.
  line: {
    maxWidth: '100%',
    backgroundColor: '#fafafa',
    borderRadius: 14,
    borderBottomLeftRadius: 4,
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderWidth: 2,
    borderColor: '#fafafa',
  },
  ownLine: { borderColor: theme.color.accent },
  lineText: { color: '#1a1a1a', fontSize: 14, fontWeight: '600' },
  edit: { alignSelf: 'center', paddingVertical: 10, paddingHorizontal: 16, marginTop: 6 },
  editText: { color: theme.color.accent, fontSize: 14, fontWeight: '700' },
  input: {
    color: theme.color.textOnDark,
    fontSize: 16,
    backgroundColor: theme.color.feltBgDark,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: '#4d6d61',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
});
