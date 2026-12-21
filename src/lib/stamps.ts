// 도장 규칙. 영수증 리뷰 1건에 1개, 같은 영수증은 한 번만, 하루 20개까지.
// 저장(stampsStore.ts)과 화면에서 떼어 놓아 `npm test` 로 따로 시험한다. 원래 상태는 바꾸지 않고 새 상태를 돌려준다.

export const FIELDS: { name: string; color: string }[] = [
  { name: '고기', color: '#E5484D' },
  { name: '해산물', color: '#3E9BDB' },
  { name: '한식', color: '#F2994A' },
  { name: '중식', color: '#C0392B' },
  { name: '일식', color: '#EC6FA4' },
  { name: '양식', color: '#8E6BD8' },
  { name: '분식', color: '#F2C94C' },
  { name: '아시안', color: '#27AE60' },
  { name: '카페', color: '#A47148' },
  { name: '술집', color: '#3F51B5' },
  { name: '닭요리', color: '#16A3A3' },
];

export const DAILY_LIMIT = 20;
const MIN_TOKENS = 3; // 숫자가 이보다 적게 읽히면 같은 영수증인지 견줄 수 없다
const SAME_RATIO = 0.7; // 겹치는 숫자 토막이 이만큼 넘으면 같은 영수증으로 본다
const KEEP_RECEIPTS = 300;

export type Stamp = { field: string; day: string; review: string; at: number };
// receipts 는 도장을 받은 영수증의 숫자 토막 목록이다. 사진이나 읽은 글 자체는 남기지 않는다.
export type StampsState = { stamps: Stamp[]; receipts: string[][] };
export type StampRefusal = 'empty-review' | 'unreadable' | 'duplicate' | 'daily-limit';

export const EMPTY: StampsState = { stamps: [], receipts: [] };

export function dayKey(now: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

export function sameReceipt(a: string[], b: string[]): boolean {
  const setA = new Set(a);
  const setB = new Set(b);
  const shared = [...setA].filter((token) => setB.has(token)).length;
  const all = new Set([...setA, ...setB]).size;
  return all > 0 && shared / all >= SAME_RATIO;
}

export function countToday(state: StampsState, now: Date): number {
  const today = dayKey(now);
  return state.stamps.filter((stamp) => stamp.day === today).length;
}

export function addStamp(
  state: StampsState,
  input: { field: string; review: string; tokens: string[]; now: Date },
): { ok: true; state: StampsState } | { ok: false; reason: StampRefusal } {
  const review = input.review.trim();
  if (!review) return { ok: false, reason: 'empty-review' };
  if (new Set(input.tokens).size < MIN_TOKENS) return { ok: false, reason: 'unreadable' };
  if (state.receipts.some((saved) => sameReceipt(saved, input.tokens))) return { ok: false, reason: 'duplicate' };
  if (countToday(state, input.now) >= DAILY_LIMIT) return { ok: false, reason: 'daily-limit' };

  const stamp: Stamp = { field: input.field, day: dayKey(input.now), review, at: input.now.getTime() };
  return {
    ok: true,
    state: {
      stamps: [...state.stamps, stamp],
      receipts: [...state.receipts, input.tokens].slice(-KEEP_RECEIPTS),
    },
  };
}

export function countByField(state: StampsState): Record<string, number> {
  const counts: Record<string, number> = Object.fromEntries(FIELDS.map((f) => [f.name, 0]));
  for (const stamp of state.stamps) counts[stamp.field] = (counts[stamp.field] ?? 0) + 1;
  return counts;
}

// 도장을 못 줄 때 사용자에게 보여 주는 까닭
export const REFUSAL_MESSAGE: Record<StampRefusal, string> = {
  'empty-review': '리뷰를 한 줄이라도 적어야 도장을 받을 수 있어요.',
  unreadable: '영수증 숫자가 잘 안 읽혔어요. 밝은 곳에서 다시 찍어 주세요.',
  duplicate: '이미 도장을 받은 영수증이에요. 영수증 하나에 한 번만 받을 수 있어요.',
  'daily-limit': `오늘은 ${DAILY_LIMIT}개를 모두 받았어요. 내일 다시 받을 수 있어요.`,
};
