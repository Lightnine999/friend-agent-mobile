// 도장을 이 휴대폰에 저장한다. 백엔드는 다시 켜지면 기억이 사라지는 설정일 수 있어서 서버에 두지 않는다.
import AsyncStorage from '@react-native-async-storage/async-storage';

import { EMPTY, type StampsState } from './stamps';

const KEY = 'bapfriend.stamps.v1';

export async function loadStamps(): Promise<StampsState> {
  const raw = await AsyncStorage.getItem(KEY);
  if (!raw) return EMPTY;
  try {
    const parsed = JSON.parse(raw) as Partial<StampsState> | null;
    if (parsed && Array.isArray(parsed.stamps) && Array.isArray(parsed.receipts)) {
      return { stamps: parsed.stamps, receipts: parsed.receipts };
    }
  } catch {
    // 저장된 값이 깨졌으면 빈 상태에서 다시 시작한다
  }
  return EMPTY;
}

export async function saveStamps(state: StampsState): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(state));
}
