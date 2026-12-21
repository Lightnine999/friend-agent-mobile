// 사진을 고르거나 찍어서 대화 화면으로 넘기는 코드. 사진은 글자를 읽는 데만 쓰고 앱에 남기지 않는다.
import * as ImagePicker from 'expo-image-picker';

// 사진 크기를 줄이는 화질. 백엔드 /api/ocr 는 5MB 까지만 받는다.
export const PHOTO_QUALITY = 0.5;

// 웹에서는 base64 앞에 'data:image/jpeg;base64,' 가 붙어 오기도 해서 떼어 낸다
function stripDataUri(base64: string): string {
  return base64.replace(/^data:[^,]+,/, '');
}

// 카메라 화면에서 찍은 사진을 대화 화면이 다시 보일 때 가져가도록 잠깐 맡아 둔다
let pending: string | null = null;

export function setPendingPhoto(base64: string) {
  pending = stripDataUri(base64);
}

export function takePendingPhoto(): string | null {
  const photo = pending;
  pending = null;
  return photo;
}

// 사진첩에서 한 장 고른다. 고르지 않고 닫으면 null. 시스템 사진 고르기 창을 쓰므로 따로 권한을 묻지 않는다.
export async function pickFromLibrary(): Promise<string | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    base64: true,
    quality: PHOTO_QUALITY,
  });
  if (result.canceled) return null;
  const base64 = result.assets[0]?.base64;
  if (!base64) throw new Error('고른 사진을 읽지 못했어요. 다른 사진으로 해 보세요.');
  return stripDataUri(base64);
}
