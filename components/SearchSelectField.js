// components/SearchSelectField.js
//
// Generic searchable select: a pill field that opens a full-screen modal with
// a search box and a filtered list. Deliberately dumb about where `items`
// comes from — the caller owns fetching/caching and just hands over plain
// props. Used for long option lists (banks, countries, categories, ...).

import { useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, TextInput, Pressable, FlatList, Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/fonts';

export default function SearchSelectField({
  items,
  loading,
  value,
  onChange,
  placeholder,
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return items;
    return items.filter((item) => item.label.toLowerCase().includes(normalized));
  }, [items, query]);

  const close = () => {
    setOpen(false);
    setQuery('');
  };

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.field, pressed && !loading && { opacity: 0.85 }]}
        disabled={loading}
      >
        <Text style={value ? styles.value : styles.placeholder} numberOfLines={1}>
          {loading ? 'Loading…' : (value?.label ?? placeholder)}
        </Text>
        <Feather name="chevron-down" size={18} color={colors.ink3} />
      </Pressable>

      <Modal visible={open} animationType="slide" onRequestClose={close}>
        <SafeAreaView style={styles.modal} edges={['top', 'bottom']}>
          <View style={styles.modalHeader}>
            <Text style={styles.title}>{placeholder}</Text>
            <Pressable onPress={close} hitSlop={12}>
              <Text style={styles.close}>Close</Text>
            </Pressable>
          </View>

          <View style={styles.searchWrap}>
            <Feather name="search" size={18} color={colors.ink3} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search"
              placeholderTextColor={colors.ink3}
              autoFocus
              autoCorrect={false}
              style={styles.search}
            />
          </View>

          <FlatList
            data={filtered}
            keyExtractor={(item) => item.id}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => {
              const selected = item.id === value?.id;
              return (
                <Pressable
                  style={styles.row}
                  onPress={() => {
                    onChange(item);
                    close();
                  }}
                >
                  <Text style={styles.rowText} numberOfLines={1}>{item.label}</Text>
                  {selected && <Feather name="check" size={18} color={colors.green} />}
                </Pressable>
              );
            }}
            ItemSeparatorComponent={() => <View style={styles.separator} />}
            ListEmptyComponent={<Text style={styles.emptyText}>No results found</Text>}
            contentContainerStyle={filtered.length === 0 && { flexGrow: 1 }}
          />
        </SafeAreaView>
      </Modal>
    </>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  field: {
    height: 56,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline,
    borderColor: colors.border,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  value: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.ink, flex: 1, letterSpacing: -0.2 },
  placeholder: { fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.ink3, flex: 1, letterSpacing: -0.2 },

  modal: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 20 },
  modalHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingVertical: 16,
  },
  title: { fontFamily: fonts.heading, fontSize: 20, color: colors.ink, letterSpacing: -0.5 },
  close: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.greenD, letterSpacing: -0.2 },

  searchWrap: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    height: 48, borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: colors.hairline, borderColor: colors.border,
    paddingHorizontal: 14, marginBottom: 12,
  },
  search: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.ink, padding: 0 },

  row: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingVertical: 16,
  },
  rowText: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.ink, letterSpacing: -0.2 },
  separator: { height: colors.hairline, backgroundColor: colors.border },
  emptyText: {
    flex: 1, textAlign: 'center', textAlignVertical: 'center',
    fontFamily: fonts.bodyMedium, fontSize: 14, color: colors.ink3,
  },
});
