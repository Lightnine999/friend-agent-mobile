// 찍는 대상별 안내 문장과 숫자 가리기 시험. `npm test` 로 돌린다(Node 내장 시험기, 패키지 설치 없음).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { TARGETS, buildDraft, isReceiptDraft, maskNumbers, receiptTokens } from '../src/lib/capture.ts';

test('카드 번호 꼴은 가린다', () => {
  assert.equal(maskNumbers('카드번호 1234-5678-9012-3456'), '카드번호 ****');
  assert.equal(maskNumbers('카드 1234 56** **** 3456 일시불'), '카드 **** 일시불');
  assert.equal(maskNumbers('카드 123456******3456'), '카드 ****');
});

test('전화번호 꼴은 가린다', () => {
  assert.equal(maskNumbers('TEL 02-123-4567'), 'TEL ****');
  assert.equal(maskNumbers('문의 010-1234-5678'), '문의 ****');
});

test('8자리 넘게 이어진 숫자(승인 번호)는 가린다', () => {
  assert.equal(maskNumbers('승인번호 30012345'), '승인번호 ****');
});

test('금액과 날짜·시각은 가리지 않는다', () => {
  const text = '2026-12-21 12:34 김치찌개 12,000원 합계 24,000';
  assert.equal(maskNumbers(text), text);
});

test('영수증 숫자 토막은 쉼표를 빼고 2자리 이상만 낸다', () => {
  assert.deepEqual(receiptTokens('2026-12-21 김치찌개 2 12,000원 1,500'), ['2026', '12', '21', '12000', '1500']);
});

test('영수증 숫자 토막에는 가려진 번호가 들어가지 않는다', () => {
  assert.deepEqual(receiptTokens('승인번호 30012345 합계 9,000'), ['9000']);
});

test('찍는 대상은 일정표·메뉴판·영수증 세 가지다', () => {
  assert.deepEqual(
    TARGETS.map((t) => t.key),
    ['schedule', 'menu', 'receipt'],
  );
  for (const t of TARGETS) assert.ok(t.label && t.hint);
});

test('메뉴판 글은 메뉴판 안내 문장으로 시작하고 읽은 글이 뒤에 붙는다', () => {
  const draft = buildDraft('menu', '김치찌개 9,000\n된장찌개 8,000');
  assert.ok(draft.startsWith('메뉴판에서 읽은 글이야.'));
  assert.ok(draft.endsWith('김치찌개 9,000\n된장찌개 8,000'));
  assert.equal(isReceiptDraft(draft), false);
});

test('일정표 글은 사진에서 읽었다는 문장으로 시작한다', () => {
  assert.ok(buildDraft('schedule', '12월 24일 오후 3시 치과').startsWith('사진에서 읽은 글이야.'));
});

test('영수증 글은 숫자를 가린 채로 들어간다', () => {
  const draft = buildDraft('receipt', '맛나식당 1234-5678-9012-3456 합계 12,000');
  assert.ok(draft.startsWith('영수증에서 읽은 글이야.'));
  assert.ok(!draft.includes('5678'));
  assert.ok(draft.includes('12,000'));
  assert.equal(isReceiptDraft(draft), true);
});
