// 사진에서 읽은 글을 대화로 넘기기 전에 다듬는 규칙. 화면 코드와 섞지 않아서 `npm test` 로 따로 시험한다.
// 읽은 글은 /api/chat 을 거쳐 바깥 AI 로 나가므로, 영수증의 카드·전화·승인 번호는 여기서 먼저 가린다.

export type Target = 'schedule' | 'menu' | 'receipt';

// label 은 고르는 버튼의 글자, hint 는 카메라 화면 안내, prefix 는 읽은 글 앞에 붙여 친구에게 부탁하는 문장
export const TARGETS: { key: Target; label: string; hint: string; prefix: string }[] = [
  {
    key: 'schedule',
    label: '📅 일정표',
    hint: '날짜와 시간이 보이게 찍어 주세요.',
    prefix: '사진에서 읽은 글이야. 여기 있는 일정을 약속으로 기억해 줘.',
  },
  {
    key: 'menu',
    label: '🍽 메뉴판',
    hint: '메뉴 이름이 또렷하게, 한 면씩 찍어 주세요.',
    prefix: '메뉴판에서 읽은 글이야. 네가 기억하는 내 입맛을 생각해서 두 개만 골라 주고, 고른 까닭을 한 줄씩 말해 줘.',
  },
  {
    key: 'receipt',
    label: '🧾 영수증',
    hint: '가게 이름부터 합계까지 한 장에 담아 주세요.',
    prefix: '영수증에서 읽은 글이야. 가게 이름, 날짜, 먹은 것만 뽑아서 한 줄 리뷰 초안을 써 줘.',
  },
];

const MASK = '****';
// 4자리씩 네 묶음(숫자나 *)이 줄표·빈칸으로 이어진 꼴
const CARD = /(?<![\d*])[\d*]{4}(?:[- ][\d*]{4}){3}(?![\d*])/g;
// 0으로 시작하는 지역·휴대 전화번호
const PHONE = /(?<!\d)0\d{1,2}[-. )]\d{3,4}[-. ]\d{4}(?!\d)/g;
// 숫자나 *가 8자리 넘게 이어진 것(승인 번호, 붙여 쓴 카드 번호)
const LONG_RUN = /(?<![\d*])[\d*]{8,}(?![\d*])/g;

export function maskNumbers(text: string): string {
  return text.replace(CARD, MASK).replace(PHONE, MASK).replace(LONG_RUN, MASK);
}

// 같은 영수증인지 견줄 때 쓰는 숫자 토막. 가린 번호는 빼고, 12,000 은 12000 으로 붙인다.
export function receiptTokens(text: string): string[] {
  const joined = maskNumbers(text).replace(/(\d),(?=\d{3})/g, '$1');
  return joined.match(/\d{2,}/g) ?? [];
}

function targetOf(key: Target) {
  const found = TARGETS.find((t) => t.key === key);
  if (!found) throw new Error(`알 수 없는 찍는 대상: ${key}`);
  return found;
}

// 입력창에 넣을 글. 바로 보내지 않고 사용자가 고친 뒤 보낸다.
export function buildDraft(target: Target, ocrText: string): string {
  const body = target === 'receipt' ? maskNumbers(ocrText) : ocrText;
  return `${targetOf(target).prefix}\n\n${body.trim()}`;
}

export function isReceiptDraft(text: string): boolean {
  return text.startsWith(targetOf('receipt').prefix);
}

// 보낸 글이 어느 대상의 글인지(안내 문장으로) 알아내고, 안내 문장을 뗀 읽은 글만 돌려준다
export function splitDraft(text: string): { target: Target | null; body: string } {
  const found = TARGETS.find((t) => text.startsWith(t.prefix));
  if (!found) return { target: null, body: text };
  return { target: found.key, body: text.slice(found.prefix.length).trim() };
}
