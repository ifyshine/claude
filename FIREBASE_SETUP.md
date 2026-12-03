# ☁️ Firebase 클라우드 동기화 설정 가이드 (3분 완료)

`menu-picker`의 메뉴 목록과 뽑기 기록을 **PC ↔ 모바일(여러 기기)**에서 Google 계정으로 실시간 자동 동기화하기 위한 설정 방법입니다. (Spark 무료 플랜 사용, 비활성 일시정지 없음)

---

## 1단계: Firebase 프로젝트 & 웹 앱 생성
1. [Firebase 콘솔](https://console.firebase.google.com/)에 접속해 **프로젝트 추가**를 클릭합니다. (Google 애널리틱스는 꺼도 됩니다.)
2. 프로젝트 홈에서 **`</>` (웹 앱 추가)** 아이콘을 클릭하고 앱 닉네임(예: `focus-life-portal`)을 입력해 등록합니다.
3. 화면에 표시되는 `firebaseConfig` 객체 값을 복사해 둡니다.

---

## 2단계: Google 로그인 활성화 + GitHub Pages 도메인 승인
1. 좌측 메뉴 **빌드 → Authentication → 시작하기**를 클릭합니다.
2. **Sign-in method(로그인 방법)** 탭에서 **Google**을 선택하고 **사용 설정**을 켠 뒤 저장합니다.
3. **Settings(설정) → 승인된 도메인(Authorized domains)** 탭에서 **도메인 추가**를 눌러 GitHub Pages 도메인을 추가합니다:
   - 예: `ifyshine.github.io`
   - *(로컬 테스트용 `localhost`는 기본 등록되어 있습니다.)*

---

## 3단계: Firestore 데이터베이스 생성 & 보안 규칙 적용
1. 좌측 메뉴 **빌드 → Firestore Database → 데이터베이스 만들기**를 클릭합니다.
   - 위치: `asia-northeast3 (서울)` 추천
   - 시작 모드: **프로덕션 모드**로 시작
2. 생성 완료 후 상단 **규칙(Rules)** 탭으로 이동해 아래 보안 규칙을 그대로 붙여넣고 **게시**를 클릭합니다:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // 로그인한 본인(UID)의 데이터만 읽고 쓸 수 있도록 잠금
    match /users/{userId}/{document=**} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
  }
}
```

---

## 4단계: 설정값 붙여넣기 & Git 푸시
1. 저장소 루트의 [`firebase-config.js`](firebase-config.js) 파일을 열어 1단계에서 복사한 `firebaseConfig` 값을 붙여넣습니다:

```javascript
window.APP_FIREBASE_CONFIG = {
  apiKey: 'AIza...',
  authDomain: 'your-project.firebaseapp.com',
  projectId: 'your-project',
  storageBucket: 'your-project.firebasestorage.app',
  messagingSenderId: '1234567890',
  appId: '1:1234567890:web:abcdef...'
};
```

2. 변경 사항을 Git에 커밋·푸시합니다.
3. 웹(`https://ifyshine.github.io/claude/menu-picker/`)을 열고 우측 상단 **Google 로그인**을 한 번만 누르면, 이후 PC와 폰에서 메뉴를 추가/삭제할 때마다 자동으로 실시간 동기화됩니다!
