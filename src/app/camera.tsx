// 카메라 화면. 한 장 찍으면 사진을 맡겨 두고 대화 화면으로 돌아간다(글자 읽기는 대화 화면이 한다).
import { CameraView, useCameraPermissions } from 'expo-camera';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Loading } from '@/components/StatusView';
import { TARGETS } from '@/lib/capture';
import { PHOTO_QUALITY, setPendingPhoto } from '@/lib/photo';

export default function CameraScreen() {
  const { target } = useLocalSearchParams<{ target?: string }>();
  const hint = TARGETS.find((t) => t.key === target)?.hint ?? '글자가 또렷하게 보이게 찍어 주세요.';
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [ready, setReady] = useState(false);
  const [taking, setTaking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!permission) return <Loading />;

  // 권한이 없어도 앱이 멈추지 않게, 켜는 방법을 알려 주고 돌아갈 길을 둔다
  if (!permission.granted) {
    return (
      <SafeAreaView style={styles.guide}>
        <Text style={styles.guideTitle}>카메라를 쓰려면 허락이 필요해요</Text>
        <Text style={styles.guideText}>
          {permission.canAskAgain
            ? '아래 버튼을 누르면 허락할지 물어봐요.'
            : '휴대폰 설정에서 이 앱의 카메라 권한을 켜 주세요. 카메라 없이도 사진첩에서 고르기는 쓸 수 있어요.'}
        </Text>
        {permission.canAskAgain ? (
          <Pressable style={styles.guideButton} onPress={requestPermission}>
            <Text style={styles.guideButtonText}>카메라 허락하기</Text>
          </Pressable>
        ) : (
          <Pressable style={styles.guideButton} onPress={() => Linking.openSettings()}>
            <Text style={styles.guideButtonText}>설정 열기</Text>
          </Pressable>
        )}
        <Pressable style={styles.guideBack} onPress={() => router.back()}>
          <Text style={styles.guideBackText}>돌아가기</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  const take = async () => {
    if (!camera.current || !ready || taking) return;
    setTaking(true);
    setError(null);
    try {
      const photo = await camera.current.takePictureAsync({ base64: true, quality: PHOTO_QUALITY });
      if (!photo?.base64) throw new Error('사진을 가져오지 못했어요.');
      setPendingPhoto(photo.base64);
      router.back();
    } catch (e) {
      setError(`${String((e as Error).message ?? e)} 다시 찍어 주세요.`);
      setTaking(false);
    }
  };

  return (
    <View style={styles.frame}>
      <CameraView ref={camera} style={StyleSheet.absoluteFill} facing="back" onCameraReady={() => setReady(true)} />
      <SafeAreaView style={styles.overlay} edges={['top', 'bottom']}>
        <View style={styles.top}>
          <Pressable style={styles.close} onPress={() => router.back()} accessibilityLabel="닫기">
            <Text style={styles.closeText}>닫기</Text>
          </Pressable>
        </View>
        <View style={styles.bottom}>
          <Text style={styles.hint}>{error ?? hint}</Text>
          <Pressable
            style={[styles.shutter, (!ready || taking) && styles.shutterOff]}
            onPress={take}
            disabled={!ready || taking}
            accessibilityLabel="사진 찍기"
          >
            <View style={styles.shutterInner} />
          </Pressable>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { flex: 1, backgroundColor: '#000' },
  overlay: { flex: 1, justifyContent: 'space-between' },
  top: { flexDirection: 'row', justifyContent: 'flex-end', padding: 12 },
  close: { backgroundColor: 'rgba(0,0,0,0.45)', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  closeText: { color: '#fff', fontSize: 15, fontWeight: '600' },
  bottom: { alignItems: 'center', gap: 14, padding: 20 },
  hint: { color: '#fff', fontSize: 14, textAlign: 'center', backgroundColor: 'rgba(0,0,0,0.45)', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, overflow: 'hidden' },
  shutter: { width: 72, height: 72, borderRadius: 36, borderWidth: 4, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  shutterOff: { opacity: 0.4 },
  shutterInner: { width: 54, height: 54, borderRadius: 27, backgroundColor: '#fff' },
  guide: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12, backgroundColor: '#fff' },
  guideTitle: { fontSize: 18, fontWeight: '700', color: '#1F2430' },
  guideText: { fontSize: 14, color: '#5B6270', textAlign: 'center' },
  guideButton: { backgroundColor: '#F7585C', paddingHorizontal: 18, paddingVertical: 10, borderRadius: 10 },
  guideButtonText: { color: '#fff', fontWeight: '700' },
  guideBack: { paddingVertical: 8 },
  guideBackText: { color: '#5B6270', fontSize: 14 },
});
