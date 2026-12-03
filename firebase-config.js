// =============================================================================
// Firebase 공유 설정 파일 (Focus & Life Portal 전체 앱 공용)
// =============================================================================
// Firebase 콘솔(https://console.firebase.google.com) > 프로젝트 설정 > 일반 >
// "내 앱(웹)"에서 발급받은 firebaseConfig 값을 아래에 붙여넣으세요.
//
// ※ Firebase의 apiKey / projectId 등은 클라이언트 식별용 공개 값이므로
//   GitHub 저장소에 포함되어도 괜찮으며, 실제 데이터 보호는 Firestore 보안 규칙으로
//   로그인한 본인 계정(request.auth.uid == userId)만 접근 가능하도록 잠급니다.
// =============================================================================

window.APP_FIREBASE_CONFIG = {
  apiKey: 'AIzaSyD5FnuS4p57LpG3aKiFHnz-KHpGe2vg4VU',
  authDomain: 'web-app-ifyshine.firebaseapp.com',
  projectId: 'web-app-ifyshine',
  storageBucket: 'web-app-ifyshine.firebasestorage.app',
  messagingSenderId: '546766668101',
  appId: '1:546766668101:web:d35a56f173156ded013e2c',
  measurementId: 'G-TTMZNGW3NN'
};

window.isFirebaseConfigured = function isFirebaseConfigured() {
  const cfg = window.APP_FIREBASE_CONFIG;
  if (!cfg) return false;
  return Boolean(
    cfg.apiKey &&
    cfg.authDomain &&
    cfg.projectId &&
    !cfg.apiKey.includes('YOUR_') &&
    !cfg.projectId.includes('YOUR_')
  );
};
