import { StyleSheet, TextInput } from 'react-native';
import { theme } from './theme';

/** Where you type what a player is called. */
export function NameInput({
  value,
  onChange,
  onDone,
  placeholder = 'Name',
}: {
  value: string;
  onChange: (name: string) => void;
  onDone?: () => void;
  placeholder?: string;
}) {
  return (
    <TextInput
      value={value}
      onChangeText={onChange}
      style={styles.input}
      placeholder={placeholder}
      placeholderTextColor={theme.color.textMuted}
      maxLength={16}
      accessibilityLabel={placeholder}
      onSubmitEditing={onDone}
      returnKeyType="done"
    />
  );
}

const styles = StyleSheet.create({
  input: {
    color: theme.color.textOnDark,
    fontSize: 18,
    fontWeight: '700',
    backgroundColor: theme.color.feltBgDark,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: '#4d6d61',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
});
