// 내 도장 화면. 영수증 리뷰로 모은 도장을 분야 색 동그라미로 보여 준다. 도장은 이 휴대폰에만 저장된다.
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Loading } from '@/components/StatusView';
import { DAILY_LIMIT, EMPTY, FIELDS, countByField, countToday, type StampsState } from '@/lib/stamps';
import { loadStamps } from '@/lib/stampsStore';

const RECENT = 20;
const colorOf = (field: string) => FIELDS.find((f) => f.name === field)?.color ?? '#9AA0AA';

export default function StampsScreen() {
  const [state, setState] = useState<StampsState | null>(null);

  // 화면이 보일 때마다 다시 읽는다(대화 화면에서 방금 받은 도장이 바로 보이게)
  useFocusEffect(
    useCallback(() => {
      let alive = true;
      loadStamps()
        .then((loaded) => alive && setState(loaded))
        .catch(() => alive && setState(EMPTY));
      return () => {
        alive = false;
      };
    }, []),
  );

  if (!state) return <Loading />;

  const counts = countByField(state);
  const recent = state.stamps.slice(-RECENT).reverse();

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.card}>
        <Text style={styles.label}>모은 도장</Text>
        <Text style={styles.total}>{state.stamps.length}개</Text>
        <Text style={styles.today}>
          오늘 {countToday(state, new Date())} / {DAILY_LIMIT}개
        </Text>
      </View>

      <View style={styles.card}>
        {state.stamps.length === 0 ? (
          <Text style={styles.empty}>
            아직 도장이 없어요. 대화 화면에서 📷 → 영수증을 찍고 리뷰를 남기면 1개가 쌓여요.
          </Text>
        ) : (
          <View style={styles.board}>
            {state.stamps.map((stamp) => (
              <View key={stamp.at} style={[styles.mark, { backgroundColor: colorOf(stamp.field) }]} />
            ))}
          </View>
        )}
        <View style={styles.legend}>
          {FIELDS.map((f) => (
            <View key={f.name} style={styles.legendItem}>
              <View style={[styles.legendMark, { backgroundColor: f.color }]} />
              <Text style={styles.legendText}>
                {f.name} {counts[f.name]}
              </Text>
            </View>
          ))}
        </View>
      </View>

      {recent.length > 0 ? (
        <View style={styles.card}>
          <Text style={styles.label}>최근 리뷰</Text>
          {recent.map((stamp) => (
            <View key={stamp.at} style={styles.review}>
              <View style={styles.reviewHead}>
                <View style={[styles.legendMark, { backgroundColor: colorOf(stamp.field) }]} />
                <Text style={styles.reviewMeta}>
                  {stamp.field} · {stamp.day}
                </Text>
              </View>
              <Text style={styles.reviewText}>{stamp.review}</Text>
            </View>
          ))}
        </View>
      ) : null}

      <Text style={styles.foot}>도장과 리뷰는 이 휴대폰에만 저장돼요. 앱을 지우면 함께 사라져요.</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FAFAFB' },
  content: { padding: 16, gap: 12 },
  card: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#E6E8EC', borderRadius: 14, padding: 16, gap: 10 },
  label: { fontSize: 13, color: '#5B6270', fontWeight: '600' },
  total: { fontSize: 34, fontWeight: '800', color: '#1F2430' },
  today: { fontSize: 13, color: '#5B6270' },
  empty: { fontSize: 14, color: '#5B6270', lineHeight: 21 },
  board: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  mark: { width: 22, height: 22, borderRadius: 11 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, borderTopWidth: 1, borderColor: '#E6E8EC', paddingTop: 10 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendMark: { width: 10, height: 10, borderRadius: 5 },
  legendText: { fontSize: 13, color: '#1F2430' },
  review: { gap: 4, borderTopWidth: 1, borderColor: '#E6E8EC', paddingTop: 10 },
  reviewHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  reviewMeta: { fontSize: 12, color: '#5B6270' },
  reviewText: { fontSize: 15, color: '#1F2430', lineHeight: 21 },
  foot: { fontSize: 12, color: '#5B6270', textAlign: 'center' },
});
