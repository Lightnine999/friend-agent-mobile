// 📷 를 누르면 뜨는 창. 무엇을 찍는지 고르고, 카메라로 찍을지 사진첩에서 고를지 정한다.
// 시스템 창(Modal)을 쓰지 않고 화면 위에 덮어 그린다. iOS 에서 창이 닫히는 동안 사진첩이 열리지 않는 일을 피하려는 것이다.
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { TARGETS, type Target } from '@/lib/capture';

export type PhotoSource = 'camera' | 'library';

export function CaptureSheet({
  onPick,
  onClose,
}: {
  onPick: (target: Target, source: PhotoSource) => void;
  onClose: () => void;
}) {
  const [target, setTarget] = useState<Target | null>(null);
  const chosen = TARGETS.find((t) => t.key === target);

  return (
    <View style={styles.cover}>
      <Pressable style={styles.dim} onPress={onClose} accessibilityLabel="닫기" />
      <View style={styles.sheet}>
        {chosen ? (
          <>
            <Text style={styles.title}>{chosen.label}</Text>
            <Text style={styles.hint}>{chosen.hint}</Text>
            <Pressable style={styles.option} onPress={() => onPick(chosen.key, 'camera')}>
              <Text style={styles.optionText}>카메라로 찍기</Text>
            </Pressable>
            <Pressable style={styles.option} onPress={() => onPick(chosen.key, 'library')}>
              <Text style={styles.optionText}>사진첩에서 고르기</Text>
            </Pressable>
            <Pressable style={styles.back} onPress={() => setTarget(null)}>
              <Text style={styles.backText}>다른 것 찍기</Text>
            </Pressable>
          </>
        ) : (
          <>
            <Text style={styles.title}>무엇을 찍나요?</Text>
            <Text style={styles.hint}>읽은 글은 바로 보내지 않고 입력창에 넣어 드려요.</Text>
            {TARGETS.map((t) => (
              <Pressable key={t.key} style={styles.option} onPress={() => setTarget(t.key)}>
                <Text style={styles.optionText}>{t.label}</Text>
              </Pressable>
            ))}
            <Pressable style={styles.back} onPress={onClose}>
              <Text style={styles.backText}>닫기</Text>
            </Pressable>
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  cover: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, justifyContent: 'flex-end' },
  dim: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(31,36,48,0.45)' },
  sheet: { backgroundColor: '#fff', borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 18, gap: 10 },
  title: { fontSize: 17, fontWeight: '700', color: '#1F2430' },
  hint: { fontSize: 13, color: '#5B6270', marginBottom: 4 },
  option: { borderWidth: 1.5, borderColor: '#E6E8EC', borderRadius: 12, paddingVertical: 13, paddingHorizontal: 14 },
  optionText: { fontSize: 16, color: '#1F2430', fontWeight: '600' },
  back: { alignItems: 'center', paddingVertical: 10 },
  backText: { fontSize: 14, color: '#5B6270' },
});
