// 체험 모드의 답. 백엔드 AI 를 부르지 않고, 사진에서 읽은 글을 정해 둔 규칙으로 다듬어 답을 만든다.
// 서버 키를 연결하기 전에도 메뉴판 → 추천, 영수증 → 리뷰 → 도장 흐름을 끝까지 눌러 볼 수 있게 하려는 것이다.
import type { ChatEvent } from './api';
import type { Target } from './capture';

const HANGUL_NAME = /[가-힣]{2,}/;
// 음식 이름이 아닌 줄(금액·결제·가게 정보)
const NOT_FOOD = /합계|총액|금액|부가세|과세|카드|승인|TEL|전화|사업자|대표|주소|영수증|메뉴판|메뉴$/i;
const FULL_DATE = /\d{4}[-./]\d{1,2}[-./]\d{1,2}/;
const ADDRESS = /[가-힣](시|구|동|로|길)\s*\d/;
// 일정표에서 날짜·시간으로 보이는 꼴(12월 24일, 12/24, 3시)
const DATE_LIKE = /\d{1,2}\s*월\s*\d{1,2}\s*일|\d{1,2}[/.-]\d{1,2}|\d{1,2}\s*시/;
const LIKE = /좋아|싫어/;

function linesOf(body: string): string[] {
  return body
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

// "김치찌개 2 18,000"처럼 이름 뒤에 숫자가 오는 줄에서 이름만 뽑는다
function itemName(line: string): string | null {
  const match = line.match(/^([가-힣A-Za-z][가-힣A-Za-z ]*?)\s+\d/);
  if (!match) return null;
  const name = match[1].trim();
  if (!HANGUL_NAME.test(name) || NOT_FOOD.test(line) || FULL_DATE.test(line) || ADDRESS.test(line)) return null;
  return name;
}

function itemNames(lines: string[]): string[] {
  const names = lines.map(itemName).filter((name): name is string => name !== null);
  return [...new Set(names)];
}

function receiptReview(body: string): string {
  const lines = linesOf(body);
  const store = lines.find((line) => HANGUL_NAME.test(line) && !NOT_FOOD.test(line) && !ADDRESS.test(line)) ?? '이 가게';
  const foods = itemNames(lines)
    .filter((name) => name !== store)
    .slice(0, 3);
  return foods.length > 0
    ? `${store}에서 ${foods.join(', ')} 먹었어요. 맛있게 잘 먹었어요!`
    : `${store}에서 맛있게 잘 먹었어요!`;
}

function menuPick(body: string): string {
  const picks = itemNames(linesOf(body)).slice(0, 2);
  if (picks.length === 0) return '메뉴 이름을 찾지 못했어요. 메뉴판을 가까이에서 다시 찍어 주세요.';
  const reasons = ['맨 위에 있어서 대표 메뉴일 것 같아요.', '바로 다음에 올라 있는 메뉴예요.'];
  const lines = picks.map((name, i) => `${i + 1}. ${name} — ${reasons[i]}`);
  return ['지금은 체험 모드라 입맛 대신 메뉴판 위쪽에서 골랐어요.', ...lines].join('\n');
}

// 글자를 조금씩 나눠 보내 실제 답처럼 이어서 써지게 한다
function deltas(text: string): ChatEvent[] {
  return (text.match(/[\s\S]{1,12}/g) ?? []).map((part) => ({ type: 'delta' as const, text: part }));
}

const DONE: ChatEvent = { type: 'done', message_id: 0 };

export function demoEvents(target: Target | null, body: string, message: string): ChatEvent[] {
  if (target === 'receipt') return [...deltas(receiptReview(body)), DONE];
  if (target === 'menu') return [...deltas(menuPick(body)), DONE];
  if (target === 'schedule') {
    const line = linesOf(body).find((l) => DATE_LIKE.test(l));
    if (!line) return [...deltas('날짜나 시간을 찾지 못했어요. 날짜가 보이게 다시 찍어 주세요.'), DONE];
    return [
      { type: 'reminder', summary: `${line} (체험 모드라 서버에는 저장하지 않아요)` },
      ...deltas('알겠어요, 약속으로 적어 둘게요.'),
      DONE,
    ];
  }
  const text = message.trim();
  const events = deltas('지금은 체험 모드라 정해 둔 답만 할 수 있어요. 📷 버튼으로 메뉴판이나 영수증을 찍어 보세요!');
  const memory: ChatEvent[] = LIKE.test(text) ? [{ type: 'memory', added: [text.slice(0, 40)] }] : [];
  return [...events, ...memory, DONE];
}
