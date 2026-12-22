import { ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, Text } from 'react-native';
import { theme } from './theme';

/** A panel over the screen with a small title. Tapping outside closes it. */
export function Sheet({
  visible,
  title,
  onClose,
  form,
  children,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  /** It has a text box in it: sit near the top, so a phone's keyboard
   *  doesn't cover it. */
  form?: boolean;
  children: ReactNode;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={[styles.backdrop, form && styles.backdropTop]} onPress={onClose}>
        {/* Content that goes when the sheet closes takes the panel with it,
            rather than leave it empty while the backdrop fades. The inner
            Pressable swallows taps so they don't reach the backdrop. */}
        {children && (
          <Pressable style={[styles.sheet, form && styles.form]} onPress={() => {}}>
            <Text style={styles.title}>{title}</Text>
            {children}
          </Pressable>
        )}
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: theme.space.lg,
  },
  backdropTop: { justifyContent: 'flex-start', paddingTop: 110 },
  sheet: {
    maxHeight: '80%',
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    backgroundColor: theme.color.feltBg,
    borderRadius: theme.radius.lg,
    paddingVertical: 12,
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  form: { paddingHorizontal: 16, gap: 12 },
  title: {
    color: theme.color.textMuted,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1.5,
    textTransform: 'uppercase',
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 8,
  },
});
