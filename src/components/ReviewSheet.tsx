// 영수증 리뷰를 남기는 창. 친구가 써 준 초안을 고치고, 분야를 하나 골라 도장 1개를 받는다.
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { FIELDS } from '@/lib/stamps';

export function ReviewSheet({
  draft,
  error,
  saving,
  onSubmit,
  onClose,
}: {
  draft: string;
  error: string | null;
  saving: boolean;
  onSubmit: (field: string, review: string) => void;
  onClose: () => void;
}) {
  const [review, setReview] = useState(draft);
  const [field, setField] = useState<string | null>(null);
  const ready = Boolean(field) && review.trim().length > 0 && !saving;

  return (
    <View style={styles.cover}>
      <Pressable style={styles.dim} onPress={onClose} accessibilityLabel="닫기" />
      {/* 자판이 올라와도 가리지 않도록 화면 위쪽에 둔다 */}
      <View style={styles.card}>
        <Text style={styles.title}>리뷰 남기기</Text>
        <Text style={styles.hint}>리뷰를 고치고 분야를 고르면 도장 1개가 쌓여요.</Text>
        <TextInput style={styles.input} value={review} onChangeText={setReview} multiline placeholder="한 줄 리뷰" />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.fields}>
          {FIELDS.map((f) => (
            <Pressable
              key={f.name}
              onPress={() => setField(f.name)}
              style={[styles.field, field === f.name && { borderColor: f.color, backgroundColor: '#FAFAFB' }]}
            >
              <View style={[styles.mark, { backgroundColor: f.color }]} />
              <Text style={[styles.fieldText, field === f.name && styles.fieldTextOn]}>{f.name}</Text>
            </Pressable>
          ))}
        </ScrollView>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <View style={styles.buttons}>
          <Pressable style={styles.cancel} onPress={onClose}>
            <Text style={styles.cancelText}>닫기</Text>
          </Pressable>
          <Pressable
            style={[styles.submit, !ready && styles.submitOff]}
            disabled={!ready}
            onPress={() => field && onSubmit(field, review)}
          >
            <Text style={styles.submitText}>{saving ? '저장 중…' : '도장 받기'}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  cover: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, justifyContent: 'flex-start', paddingTop: 64, paddingHorizontal: 16 },
  dim: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(31,36,48,0.45)' },
  card: { backgroundColor: '#fff', borderRadius: 16, padding: 16, gap: 10 },
  title: { fontSize: 17, fontWeight: '700', color: '#1F2430' },
  hint: { fontSize: 13, color: '#5B6270' },
  input: { borderWidth: 1, borderColor: '#E6E8EC', borderRadius: 10, padding: 10, fontSize: 15, minHeight: 72, maxHeight: 140, textAlignVertical: 'top' },
  fields: { gap: 8, paddingVertical: 2 },
  field: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1.5, borderColor: '#E6E8EC', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  mark: { width: 12, height: 12, borderRadius: 6 },
  fieldText: { fontSize: 14, color: '#1F2430' },
  fieldTextOn: { fontWeight: '700' },
  error: { color: '#D93D42', fontSize: 13 },
  buttons: { flexDirection: 'row', gap: 8, justifyContent: 'flex-end' },
  cancel: { paddingHorizontal: 14, paddingVertical: 10 },
  cancelText: { color: '#5B6270', fontSize: 15 },
  submit: { backgroundColor: '#F7585C', borderRadius: 10, paddingHorizontal: 16, paddingVertical: 10 },
  submitOff: { opacity: 0.4 },
  submitText: { color: '#fff', fontWeight: '700', fontSize: 15 },
});
