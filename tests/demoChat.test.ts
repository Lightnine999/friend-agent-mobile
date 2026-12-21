// 체험 모드(서버 대신 앱이 정해 둔 답을 주는 모드)의 답 시험.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { buildDraft, splitDraft } from '../src/lib/capture.ts';
import { demoEvents } from '../src/lib/demoChat.ts';

// 연습용 백엔드가 시험 영수증 그림에서 실제로 읽어 낸 글(오독 포함)
const RECEIPT_OCR =
  '맛나식당\n서울 성동구 왕십리로 123\nTEL 02-123-4567\n2026-12-21 12:34\n김치찌개 2 18,000\n계란말이 1 7000\nZ7|¥t 2 2,000\n합계 270009!\n카드번호 1234-5678-9012-3456\n승인번호 30012345';
const MENU_OCR = '맛나식당 메뉴\n김치찌개 9,000원\n된장찌개 8,000원\n제육볶음 10,0008!\n해물파전 15000원';

type Event = { type: string; [key: string]: unknown };
const answerOf = (events: Event[]) =>
  events
    .filter((e) => e.type === 'delta')
    .map((e) => String(e.text))
    .join('');

function eventsFor(message: string): Event[] {
  const { target, body } = splitDraft(message);
  return demoEvents(target, body, message) as Event[];
}

test('splitDraft 는 안내 문장으로 대상을 알아내고 읽은 글만 떼어 낸다', () => {
  assert.deepEqual(splitDraft(buildDraft('menu', '김치찌개 9,000')), { target: 'menu', body: '김치찌개 9,000' });
  assert.deepEqual(splitDraft('그냥 하는 말'), { target: null, body: '그냥 하는 말' });
});

test('영수증 글이면 가게 이름과 먹은 것으로 한 줄 리뷰를 만든다', () => {
  const answer = answerOf(eventsFor(buildDraft('receipt', RECEIPT_OCR)));
  assert.ok(answer.startsWith('맛나식당에서'), answer);
  assert.ok(answer.includes('김치찌개, 계란말이'), answer);
  for (const word of ['합계', '카드', '승인', 'TEL', '왕십리로', 'Z7']) assert.ok(!answer.includes(word), answer);
});

test('먹은 것을 못 찾은 영수증도 가게 이름으로 리뷰를 만든다', () => {
  const answer = answerOf(eventsFor(buildDraft('receipt', '맛나식당\n합계 9,000')));
  assert.equal(answer, '맛나식당에서 맛있게 잘 먹었어요!');
});

test('메뉴판 글이면 위에서 두 개를 고르고 체험 모드라고 밝힌다', () => {
  const answer = answerOf(eventsFor(buildDraft('menu', MENU_OCR)));
  assert.ok(answer.includes('체험 모드'), answer);
  assert.ok(answer.includes('1. 김치찌개'), answer);
  assert.ok(answer.includes('2. 된장찌개'), answer);
  assert.ok(!answer.includes('맛나식당 메뉴'), answer);
});

test('일정표 글이면 날짜가 있는 줄을 약속 메모로 보낸다', () => {
  const events = eventsFor(buildDraft('schedule', '병원 안내\n12월 24일 오후 3시 치과'));
  const reminder = events.find((e) => e.type === 'reminder');
  assert.ok(reminder, '약속 메모가 없음');
  assert.ok(String(reminder.summary).includes('12월 24일 오후 3시 치과'));
});

test('날짜가 없는 일정표 글이면 약속 메모를 보내지 않는다', () => {
  const events = eventsFor(buildDraft('schedule', '병원 안내'));
  assert.equal(events.some((e) => e.type === 'reminder'), false);
});

test('보통 대화는 체험 모드 안내를 하고, 좋아한다는 말은 기억 메모로 보낸다', () => {
  const plain = eventsFor('안녕');
  assert.ok(answerOf(plain).includes('체험 모드'));
  assert.equal(plain.some((e) => e.type === 'memory'), false);
  const liked = eventsFor('나는 매운 음식을 좋아해');
  const memory = liked.find((e) => e.type === 'memory');
  assert.deepEqual(memory?.added, ['나는 매운 음식을 좋아해']);
});

test('답은 언제나 done 으로 끝난다', () => {
  for (const message of ['안녕', buildDraft('receipt', RECEIPT_OCR), buildDraft('menu', '')]) {
    const events = eventsFor(message);
    assert.equal(events[events.length - 1].type, 'done');
  }
});
