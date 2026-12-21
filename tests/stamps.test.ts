// 도장 규칙 시험: 리뷰 1건에 1개, 같은 영수증은 한 번, 하루 20개.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { DAILY_LIMIT, EMPTY, FIELDS, addStamp, countByField, sameReceipt, type StampsState } from '../src/lib/stamps.ts';

const NOON = new Date(2026, 11, 21, 12, 0, 0);
const tokensOf = (n: number) => ['2026', '12', '21', String(10000 + n), String(500 + n)];

function mustAdd(state: StampsState, n: number, now = NOON, field = '한식'): StampsState {
  const result = addStamp(state, { field, review: `리뷰 ${n}`, tokens: tokensOf(n), now });
  assert.equal(result.ok, true);
  return result.ok ? result.state : state;
}

test('분야는 11개이고 색이 모두 다르다', () => {
  assert.deepEqual(
    FIELDS.map((f) => f.name),
    ['고기', '해산물', '한식', '중식', '일식', '양식', '분식', '아시안', '카페', '술집', '닭요리'],
  );
  assert.equal(new Set(FIELDS.map((f) => f.color)).size, 11);
});

test('첫 영수증 리뷰는 도장 1개가 된다', () => {
  const state = mustAdd(EMPTY, 1);
  assert.equal(state.stamps.length, 1);
  assert.deepEqual(state.stamps[0], { field: '한식', day: '2026-12-21', review: '리뷰 1', at: NOON.getTime() });
  assert.equal(EMPTY.stamps.length, 0); // 원래 상태는 바꾸지 않는다
});

test('같은 영수증은 한 번만 인정한다', () => {
  const state = mustAdd(EMPTY, 1);
  const again = addStamp(state, { field: '한식', review: '또', tokens: tokensOf(1), now: NOON });
  assert.deepEqual(again, { ok: false, reason: 'duplicate' });
});

test('숫자 하나만 다르게 읽힌 영수증도 같은 것으로 본다', () => {
  const a = ['2026', '12', '21', '12000', '1500', '13500', '0412', '88'];
  const misread = ['2026', '12', '21', '12000', '1500', '13500', '0412', '86'];
  assert.equal(sameReceipt(a, misread), true);
});

test('같은 가게에서 다음 날 같은 것을 먹은 영수증은 다른 것으로 본다', () => {
  const day1 = ['2026', '12', '21', '12', '34', '12000', '1500', '13500', '0412', '88'];
  const day2 = ['2026', '12', '22', '13', '05', '12000', '1500', '13500', '0413', '88'];
  assert.equal(sameReceipt(day1, day2), false);
});

test('리뷰가 비어 있으면 도장을 주지 않는다', () => {
  const result = addStamp(EMPTY, { field: '한식', review: '   ', tokens: tokensOf(1), now: NOON });
  assert.deepEqual(result, { ok: false, reason: 'empty-review' });
});

test('숫자가 3개도 안 읽히면 도장을 주지 않는다', () => {
  const result = addStamp(EMPTY, { field: '한식', review: '흐림', tokens: ['12', '9000'], now: NOON });
  assert.deepEqual(result, { ok: false, reason: 'unreadable' });
});

test('하루 20개까지만 받고 다음 날 다시 받는다', () => {
  let state = EMPTY;
  for (let n = 0; n < DAILY_LIMIT; n += 1) state = mustAdd(state, n);
  const over = addStamp(state, { field: '한식', review: '21번째', tokens: tokensOf(99), now: NOON });
  assert.deepEqual(over, { ok: false, reason: 'daily-limit' });
  const tomorrow = new Date(2026, 11, 22, 9, 0, 0);
  assert.equal(mustAdd(state, 100, tomorrow).stamps.length, DAILY_LIMIT + 1);
});

test('분야별 개수를 센다', () => {
  let state = mustAdd(EMPTY, 1, NOON, '한식');
  state = mustAdd(state, 2, NOON, '카페');
  state = mustAdd(state, 3, NOON, '한식');
  const counts = countByField(state);
  assert.equal(counts['한식'], 2);
  assert.equal(counts['카페'], 1);
  assert.equal(counts['고기'], 0);
});
