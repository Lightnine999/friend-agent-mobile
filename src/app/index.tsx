// 대화 화면. 캐릭터가 없으면 캐릭터 화면으로 보낸다(백엔드도 캐릭터가 있어야 대화 기록을 돌려준다).
import { Link, Redirect, Stack, router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CaptureSheet, type PhotoSource } from '@/components/CaptureSheet';
import { ReviewSheet } from '@/components/ReviewSheet';
import { ErrorView, Loading } from '@/components/StatusView';
import { DEMO_CHAT, api, readPhotoText, streamChat, type Character, type Message } from '@/lib/api';
import { buildDraft, isReceiptDraft, receiptTokens, type Target } from '@/lib/capture';
import { REFUSAL_MESSAGE, addStamp } from '@/lib/stamps';
import { loadStamps, saveStamps } from '@/lib/stampsStore';
import { pickFromLibrary, takePendingPhoto } from '@/lib/photo';
import { useSession } from '@/lib/session';

// receipt: 영수증 글에 대한 답이면 그 영수증의 숫자 토막(같은 영수증인지 견줄 때 쓴다). rewarded: 이 답으로 도장을 받았는지.
type ChatMessage = Message & { receipt?: string[]; rewarded?: boolean };

export default function ChatScreen() {
  const session = useSession();
  if (session.status === 'loading') return <Loading />;
  if (session.status === 'error') return <ErrorView message={session.message} retry={session.retry} />;
  if (!session.me.has_character) return <Redirect href="/character" />;
  // 백엔드가 사진 글자 읽기를 켜 둔 경우에만 📷 를 보여 준다
  return <Chat ocrEnabled={session.config.ocr_enabled === true} />;
}

// 사진 → 글자 → 입력창. 읽은 글은 바로 보내지 않고 입력창에 넣어, 사용자가 고친 뒤 보내게 한다.
function usePhotoDraft(setInput: (text: string) => void, setError: (message: string | null) => void) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [reading, setReading] = useState(false);
  const target = useRef<Target>('schedule');
  const receipt = useRef<string[] | null>(null);

  const read = useCallback(
    async (base64: string) => {
      setReading(true);
      setError(null);
      try {
        const text = (await readPhotoText(base64)).trim();
        if (!text) {
          setError('사진에서 글자를 찾지 못했어요. 밝은 곳에서 글자가 크게 보이게 다시 찍어 주세요.');
          return;
        }
        setInput(buildDraft(target.current, text));
        receipt.current = target.current === 'receipt' ? receiptTokens(text) : null;
      } catch (e) {
        setError(String((e as Error).message ?? e));
      } finally {
        setReading(false);
      }
    },
    [setInput, setError],
  );

  // 카메라 화면에서 돌아오면 맡겨 둔 사진을 읽는다
  useFocusEffect(
    useCallback(() => {
      const photo = takePendingPhoto();
      if (photo) read(photo);
    }, [read]),
  );

  const pick = async (chosen: Target, source: PhotoSource) => {
    setSheetOpen(false);
    target.current = chosen;
    if (source === 'camera') {
      router.push({ pathname: '/camera', params: { target: chosen } });
      return;
    }
    try {
      const photo = await pickFromLibrary();
      if (photo) await read(photo);
    } catch (e) {
      setError(String((e as Error).message ?? e));
    }
  };

  // 보내는 글이 영수증 글이면 그 숫자 토막을 한 번만 내어 준다
  const takeReceipt = (text: string) => {
    const tokens = receipt.current && isReceiptDraft(text) ? receipt.current : undefined;
    receipt.current = null;
    return tokens;
  };

  return { sheetOpen, setSheetOpen, reading, pick, takeReceipt };
}

function Chat({ ocrEnabled }: { ocrEnabled: boolean }) {
  const [character, setCharacter] = useState<Character | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reviewing, setReviewing] = useState<number | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [savingReview, setSavingReview] = useState(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const photo = usePhotoDraft(setInput, setError);

  useEffect(() => {
    (async () => {
      try {
        const [c, history] = await Promise.all([
          api<{ character: Character }>('/api/character'),
          api<Message[]>('/api/messages'),
        ]);
        setCharacter(c.character);
        setMessages(history.map(({ id, role, content }) => ({ id, role, content })));
      } catch (e) {
        setError(String((e as Error).message ?? e));
      }
    })();
  }, []);

  // 마지막 메시지(답을 받는 중인 메시지)를 바꾼다
  const updateLast = (change: (last: ChatMessage) => ChatMessage) =>
    setMessages((prev) => {
      const next = prev.slice();
      next[next.length - 1] = change(next[next.length - 1]);
      return next;
    });
  const appendToLast = (text: string) => updateLast((last) => ({ ...last, content: last.content + text }));
  // 답 아래에 작은 메모를 붙인다(기억했어요, 약속)
  const addNotes = (notes: string[]) => updateLast((last) => ({ ...last, notes: [...(last.notes ?? []), ...notes] }));

  const send = async () => {
    const text = input.trim();
    if (!text || busy) return;
    const receipt = photo.takeReceipt(text);
    setInput('');
    setBusy(true);
    setError(null);
    setMessages((prev) => [...prev, { role: 'user', content: text }, { role: 'assistant', content: '', receipt }]);
    try {
      await streamChat(text, (event) => {
        if (event.type === 'delta') appendToLast(String(event.text));
        if (event.type === 'error') setError(String(event.message));
        if (event.type === 'memory' && Array.isArray(event.added) && event.added.length > 0) {
          addNotes([`🧠 기억했어요: ${event.added.join(', ')}`]);
        }
        if (event.type === 'reminder' && event.summary) addNotes([`⏰ ${String(event.summary)}`]);
      });
    } catch (e) {
      setError(String((e as Error).message ?? e));
    } finally {
      setBusy(false);
    }
  };

  const openReview = (index: number) => {
    setReviewError(null);
    setReviewing(index);
  };

  // 리뷰를 남기면 도장 1개. 같은 영수증·하루 한도에 걸리면 까닭을 창 안에 보여 준다.
  const submitReview = async (field: string, review: string) => {
    if (reviewing === null) return;
    const index = reviewing;
    setSavingReview(true);
    setReviewError(null);
    try {
      const tokens = messages[index]?.receipt ?? [];
      const result = addStamp(await loadStamps(), { field, review, tokens, now: new Date() });
      if (!result.ok) {
        setReviewError(REFUSAL_MESSAGE[result.reason]);
        return;
      }
      await saveStamps(result.state);
      setMessages((prev) =>
        prev.map((m, i) =>
          i === index ? { ...m, rewarded: true, notes: [...(m.notes ?? []), `🟠 도장 1개를 받았어요 · ${field}`] } : m,
        ),
      );
      setReviewing(null);
    } catch {
      setReviewError('도장을 저장하지 못했어요. 다시 눌러 주세요.');
    } finally {
      setSavingReview(false);
    }
  };

  const title = character ? `${character.avatar} ${character.name}` : '하루친구';

  return (
    // 헤더를 화면 안에 직접 그린다. iOS 26부터 기본 헤더가 화면 위에 겹쳐 배치되어 대화 목록 윗부분을 가리기 때문이다.
    <SafeAreaView style={styles.frame} edges={['top', 'bottom']}>
      <Stack.Screen options={{ headerShown: false, title }} />
      <View style={styles.header}>
        <View style={styles.headerSide}>
          <Link href="/stamps" style={styles.headerLink}>
            도장
          </Link>
        </View>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {title}
        </Text>
        <View style={[styles.headerSide, styles.headerRight]}>
          <Link href="/character" style={styles.headerLink}>
            캐릭터
          </Link>
        </View>
      </View>
      {DEMO_CHAT ? <Text style={styles.demo}>🧪 체험 모드: 답은 앱이 정해 둔 문장이에요</Text> : null}
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          ref={scroll}
          contentContainerStyle={styles.list}
          onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
        >
          {messages.length === 0 ? <Text style={styles.empty}>첫 메시지를 보내 보세요.</Text> : null}
          {messages.map((m, i) => (
            <Turn
              key={m.id ?? `local-${i}`}
              message={m}
              answering={busy && i === messages.length - 1}
              onReview={() => openReview(i)}
            />
          ))}
          {error ? <Text style={styles.error}>{error}</Text> : null}
        </ScrollView>
        {photo.reading ? <Text style={styles.reading}>사진을 읽는 중…</Text> : null}
        <View style={styles.inputRow}>
          {ocrEnabled ? (
            <Pressable
              style={[styles.camera, (busy || photo.reading) && styles.sendOff]}
              onPress={() => photo.setSheetOpen(true)}
              disabled={busy || photo.reading}
              accessibilityLabel="사진으로 글자 읽기"
            >
              <Text style={styles.cameraText}>📷</Text>
            </Pressable>
          ) : null}
          <TextInput
            style={styles.input}
            value={input}
            onChangeText={setInput}
            placeholder="메시지 보내기"
            editable={!busy}
            multiline
            submitBehavior="submit"
            onSubmitEditing={send}
            returnKeyType="send"
          />
          <Pressable style={[styles.send, (busy || !input.trim()) && styles.sendOff]} onPress={send} disabled={busy}>
            <Text style={styles.sendText}>{busy ? '…' : '보내기'}</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
      {photo.sheetOpen ? <CaptureSheet onPick={photo.pick} onClose={() => photo.setSheetOpen(false)} /> : null}
      {reviewing !== null ? (
        <ReviewSheet
          draft={messages[reviewing]?.content ?? ''}
          error={reviewError}
          saving={savingReview}
          onSubmit={submitReview}
          onClose={() => setReviewing(null)}
        />
      ) : null}
    </SafeAreaView>
  );
}

// 말풍선 하나와 그 아래 메모. 영수증 글에 대한 답이 끝나면 리뷰 남기기 버튼이 붙는다.
function Turn({ message, answering, onReview }: { message: ChatMessage; answering: boolean; onReview: () => void }) {
  const mine = message.role === 'user';
  const canReview = !mine && Boolean(message.receipt) && !message.rewarded && !answering && message.content.length > 0;
  return (
    <View style={styles.turn}>
      <View style={[styles.bubble, mine ? styles.mine : styles.theirs]}>
        <Text style={mine ? styles.mineText : styles.theirsText}>{message.content || '…'}</Text>
      </View>
      {message.notes?.map((note, n) => (
        <Text key={n} style={styles.note}>
          {note}
        </Text>
      ))}
      {canReview ? (
        <Pressable style={styles.review} onPress={onReview}>
          <Text style={styles.reviewText}>이 리뷰 남기고 도장 받기</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { flex: 1, backgroundColor: '#fff' },
  screen: { flex: 1, backgroundColor: '#FAFAFB' },
  header: { flexDirection: 'row', alignItems: 'center', height: 48, paddingHorizontal: 8, borderBottomWidth: 1, borderColor: '#E6E8EC', backgroundColor: '#fff' },
  headerSide: { width: 72 },
  headerRight: { alignItems: 'flex-end' },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '600', color: '#1F2430' },
  demo: { fontSize: 12, color: '#8A5A00', backgroundColor: '#FFF4DB', textAlign: 'center', paddingVertical: 6 },
  list: { padding: 16, gap: 8 },
  empty: { textAlign: 'center', color: '#5B6270', marginTop: 24 },
  turn: { gap: 4 },
  note: { alignSelf: 'flex-start', maxWidth: '82%', fontSize: 12, color: '#5B6270', paddingHorizontal: 4 },
  review: { alignSelf: 'flex-start', borderWidth: 1.5, borderColor: '#F7585C', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7, marginTop: 2 },
  reviewText: { color: '#D93D42', fontWeight: '700', fontSize: 13 },
  bubble: { maxWidth: '82%', paddingHorizontal: 12, paddingVertical: 9, borderRadius: 14 },
  mine: { alignSelf: 'flex-end', backgroundColor: '#F7585C' },
  theirs: { alignSelf: 'flex-start', backgroundColor: '#fff', borderWidth: 1, borderColor: '#E6E8EC' },
  mineText: { color: '#fff', fontSize: 15 },
  theirsText: { color: '#1F2430', fontSize: 15 },
  error: { color: '#D93D42', fontSize: 13, marginTop: 8 },
  reading: { fontSize: 13, color: '#5B6270', paddingHorizontal: 14, paddingVertical: 6, backgroundColor: '#fff' },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, padding: 10, borderTopWidth: 1, borderColor: '#E6E8EC', backgroundColor: '#fff' },
  camera: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#E6E8EC', borderRadius: 10 },
  cameraText: { fontSize: 18 },
  input: { flex: 1, borderWidth: 1, borderColor: '#E6E8EC', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, fontSize: 15, maxHeight: 160 },
  send: { backgroundColor: '#F7585C', borderRadius: 10, paddingHorizontal: 14, height: 40, justifyContent: 'center' },
  sendOff: { opacity: 0.5 },
  sendText: { color: '#fff', fontWeight: '700' },
  headerLink: { color: '#D93D42', fontWeight: '700', fontSize: 15, paddingHorizontal: 8 },
});
