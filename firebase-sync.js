// =============================================================================
// Firebase 공용 실시간 클라우드 동기화 헬퍼 (Auth + Firestore)
// =============================================================================
// 사용법:
//   const sync = await window.createFirebaseAppSync({
//     appId: 'guitar-fretboard',
//     onStatusChange(state, text) {},
//     onAuthChange(user) {},
//     onRemoteData(data) {},
//     getLocalPayload() { return { ... }; }
//   });
//   sync.push(payload);
//   sync.toggleAuth();
// =============================================================================

window.createFirebaseAppSync = async function createFirebaseAppSync(options) {
  const {
    appId,
    onStatusChange = () => {},
    onAuthChange = () => {},
    onRemoteData = () => {},
    getLocalPayload = () => ({})
  } = options || {};

  const noopController = {
    configured: false,
    isSignedIn: () => false,
    push: () => {},
    toggleAuth: () => {}
  };

  if (typeof window.isFirebaseConfigured !== 'function' || !window.isFirebaseConfigured()) {
    onStatusChange('local', '로컬 저장');
    onAuthChange(null);
    return noopController;
  }

  try {
    onStatusChange('syncing', '연결 중...');
    const [
      { initializeApp, getApps },
      { getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult, signOut, onAuthStateChanged },
      { getFirestore, doc, setDoc, onSnapshot, serverTimestamp }
    ] = await Promise.all([
      import('https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js'),
      import('https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js'),
      import('https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js')
    ]);

    const app = getApps().length > 0 ? getApps()[0] : initializeApp(window.APP_FIREBASE_CONFIG);
    const auth = getAuth(app);
    const db = getFirestore(app);
    const provider = new GoogleAuthProvider();

    let currentUser = null;
    let unsubscribeSnapshot = null;
    let isApplyingRemote = false;

    getRedirectResult(auth).catch((err) => {
      console.warn('Redirect sign-in warning:', err);
    });

    async function push(payload) {
      if (!currentUser || isApplyingRemote) return;
      try {
        onStatusChange('syncing', '저장 중...');
        const ref = doc(db, 'users', currentUser.uid, 'apps', appId);
        await setDoc(ref, {
          ...payload,
          updatedAt: serverTimestamp()
        }, { merge: true });
        onStatusChange('synced', '실시간 동기화');
      } catch (err) {
        console.error(`[${appId}] Firestore 저장 오류:`, err);
        onStatusChange('error', '동기화 오류');
      }
    }

    onAuthStateChanged(auth, (user) => {
      currentUser = user;
      onAuthChange(user);

      if (unsubscribeSnapshot) {
        unsubscribeSnapshot();
        unsubscribeSnapshot = null;
      }

      if (!user) {
        onStatusChange('local', '로컬 저장');
        return;
      }

      onStatusChange('syncing', '동기화 중...');
      const docRef = doc(db, 'users', user.uid, 'apps', appId);

      unsubscribeSnapshot = onSnapshot(docRef, (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          isApplyingRemote = true;
          try {
            onRemoteData(data);
          } finally {
            isApplyingRemote = false;
          }
          onStatusChange('synced', '실시간 동기화');
        } else {
          // 클라우드에 아직 문서가 없으면 현재 로컬 데이터를 최초 업로드
          push(getLocalPayload());
        }
      }, (err) => {
        console.error(`[${appId}] Firestore 구독 오류:`, err);
        onStatusChange('error', '권한/네트워크 오류');
      });
    });

    async function toggleAuth() {
      if (currentUser) {
        if (confirm('로그아웃하고 로컬 저장 모드로 전환할까요?')) {
          await signOut(auth);
        }
        return;
      }

      try {
        onStatusChange('syncing', '로그인 중...');
        await signInWithPopup(auth, provider);
      } catch (err) {
        if (err && (err.code === 'auth/popup-blocked' || err.code === 'auth/cancelled-popup-request')) {
          await signInWithRedirect(auth, provider);
        } else {
          console.error(`[${appId}] Google 로그인 오류:`, err);
          onStatusChange('error', '로그인 실패');
          alert('Google 로그인에 실패했습니다. 네트워크 또는 브라우저 팝업 차단을 확인해 주세요.');
        }
      }
    }

    return {
      configured: true,
      isSignedIn: () => Boolean(currentUser),
      push,
      toggleAuth
    };
  } catch (err) {
    console.error(`[${appId}] Firebase 초기화 실패:`, err);
    onStatusChange('error', '연결 실패');
    return noopController;
  }
};
