// 백엔드(friend-agent-template)와 주고받는 코드. 백엔드 주소는 EXPO_PUBLIC_API_URL 에서 읽는다.
import { fetch as streamingFetch } from 'expo/fetch';
import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import { splitDraft } from './capture';
import { demoEvents } from './demoChat';

export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? '').replace(/\/+$/, '');

let token: string | null = null;

// 로그인하면 Supabase 토큰을 넣어 둔다. 백엔드가 AUTH=none 이면 토큰 없이 부른다.
export function setToken(value: string | null) {
  token = value;
}

function headers(): Record<string, string> {
  const h: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) h.Authorization = `Bearer ${token}`;
  return h;
}

function requireUrl() {
  if (!API_URL) {
    throw new Error('백엔드 주소가 비어 있습니다. .env 의 EXPO_PUBLIC_API_URL 을 확인하세요.');
  }
}

export async function api<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  requireUrl();
  const response = await fetch(API_URL + path, {
    method: options.method ?? 'GET',
    headers: headers(),
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  if (!response.ok) {
    throw new Error(`${path} 요청 실패: ${response.status} ${await response.text()}`);
  }
  return (await response.json()) as T;
}

// /api/chat 은 한 줄에 이벤트 하나(JSON)씩 흘려보낸다. 답 글자는 delta, 끝나면 done, 실패하면 error.
// memory 는 이번 턴에 새로 기억한 것(added), reminder 는 저장하거나 바꾼 약속(summary)이다. 둘 다 그 턴에만 온다.
export type ChatEvent =
  | { type: 'delta'; text: string }
  | { type: 'done'; message_id: number }
  | { type: 'error'; message: string }
  | { type: 'memory'; added: string[] }
  | { type: 'reminder'; summary: string }
  | { type: string; [key: string]: unknown };

// 체험 모드: .env.local 의 EXPO_PUBLIC_DEMO_CHAT=on 이면 대화 답을 서버 AI 대신 앱이 정해 둔 문장으로 만든다.
// 비밀값이 아니라 켜고 끄는 스위치다. 사진 글자 읽기와 다른 요청은 그대로 서버로 간다.
export const DEMO_CHAT = process.env.EXPO_PUBLIC_DEMO_CHAT === 'on';

async function playDemo(message: string, onEvent: (event: ChatEvent) => void) {
  const { target, body } = splitDraft(message);
  for (const event of demoEvents(target, body, message)) {
    await new Promise((resolve) => setTimeout(resolve, event.type === 'delta' ? 120 : 250));
    onEvent(event);
  }
}

export async function streamChat(message: string, onEvent: (event: ChatEvent) => void) {
  if (DEMO_CHAT) return playDemo(message, onEvent);
  requireUrl();
  // 앱에서 응답을 조금씩 읽으려면 expo/fetch 를 쓴다. React Native 기본 fetch 는 스트리밍을 읽지 못한다.
  const response = await streamingFetch(API_URL + '/api/chat', {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ message }),
  });
  if (!response.ok || !response.body) {
    throw new Error(`/api/chat 요청 실패: ${response.status} ${await response.text()}`);
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let newline = buffer.indexOf('\n');
    while (newline >= 0) {
      const line = buffer.slice(0, newline).trim();
      buffer = buffer.slice(newline + 1);
      if (line) onEvent(JSON.parse(line) as ChatEvent);
      newline = buffer.indexOf('\n');
    }
  }
  if (buffer.trim()) onEvent(JSON.parse(buffer) as ChatEvent);
}

// 사진 한 장(base64)을 /api/ocr 로 보내 글자를 받는다.
// 앱에서는 캐시 폴더에 잠깐 파일로 적어 그 파일을 폼에 담는다({ uri, name, type } 꼴은 SDK 58 에서 보내지지 않는다).
// Content-Type 은 직접 넣지 않는다. 폼의 경계 문자열을 fetch 가 채워야 하기 때문이다.
export async function readPhotoText(base64: string): Promise<string> {
  requireUrl();
  const form = new FormData();
  let temp: File | null = null;
  if (Platform.OS === 'web') {
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    form.append('photo', new Blob([bytes], { type: 'image/jpeg' }), 'photo.jpg');
  } else {
    temp = new File(Paths.cache, `ocr-${Date.now()}.jpg`);
    await temp.write(base64, { encoding: 'base64' });
    form.append('photo', temp);
  }
  try {
    const auth: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
    const response = await streamingFetch(API_URL + '/api/ocr', { method: 'POST', headers: auth, body: form });
    if (!response.ok) {
      throw new Error(`사진의 글자를 읽지 못했어요(${response.status}). 잠시 뒤 다시 해 보세요.`);
    }
    const data = (await response.json()) as { text?: string };
    return data.text ?? '';
  } finally {
    // 사진은 글자를 읽는 데만 쓰고 바로 지운다
    if (temp?.exists) temp.delete();
  }
}

// 백엔드 응답 모양
export type Config = {
  env: string;
  ocr_enabled?: boolean;
  auth: 'none' | 'supabase';
  storage: string;
  supabase_url: string;
  supabase_publishable_key: string;
  options: Record<string, string[]>;
};

export type Me = { id: string; anonymous: boolean; email: string | null; has_character: boolean };

export type Character = {
  name: string;
  gender: string;
  age_group: string;
  job: string;
  relationship: string;
  traits: string[];
  speech: string;
  emoji: string;
  interests: string[];
  avoid: string[];
  memo: string;
  avatar: string;
};

// notes 는 답 아래에 붙는 작은 메모다(기억했어요, 약속). 백엔드가 저장하지 않아서 지난 대화에는 없다.
export type Message = { id?: number; role: 'user' | 'assistant'; content: string; notes?: string[] };
