// 애플리케이션 메인 컨트롤러 및 이벤트 바인딩

document.addEventListener('DOMContentLoaded', () => {
  const canvas = document.getElementById('fretboardCanvas');
  const fretboard = new FretboardEngine(canvas);

  // DOM 요소 참조
  const inputTitle = document.getElementById('inputDiagramTitle');
  const selectTuning = document.getElementById('selectTuning');
  const selectFretPreset = document.getElementById('selectFretPreset');
  const selectStartFret = document.getElementById('selectStartFret');
  const selectEndFret = document.getElementById('selectEndFret');
  const selectTheme = document.getElementById('selectTheme');
  const selectPreset = document.getElementById('selectPreset');
  const btnClearAll = document.getElementById('btnClearAll');
  const btnStrum = document.getElementById('btnStrum');
  const btnMuteToggle = document.getElementById('btnMuteToggle');
  const soundIcon = document.getElementById('soundIcon');
  const btnCopyClipboard = document.getElementById('btnCopyClipboard');
  const btnDownloadImage = document.getElementById('btnDownloadImage');
  const displayModeButtons = document.querySelectorAll('#displayModeControl .seg-btn');

  // 인스펙터 요소
  const markerInspector = document.getElementById('markerInspector');
  const inspectorBadge = document.getElementById('inspectorBadge');
  const inspectorCoords = document.getElementById('inspectorCoords');
  const inspectorFreq = document.getElementById('inspectorFreq');
  const btnTypeNormal = document.getElementById('btnTypeNormal');
  const btnTypeRoot = document.getElementById('btnTypeRoot');
  const inputCustomLabel = document.getElementById('inputCustomLabel');
  const chipButtons = document.querySelectorAll('.chip-btn');
  const btnDeleteSelected = document.getElementById('btnDeleteSelectedMarker');

  // 하단 상태 표시
  const activeNotesList = document.getElementById('activeNotesList');
  const currentRootDisplay = document.getElementById('currentRootDisplay');
  const toastContainer = document.getElementById('toastContainer');

  // 토스트 메시지 띄우기 함수
  function showToast(message, type = 'normal') {
    const toast = document.createElement('div');
    toast.className = `toast ${type === 'success' ? 'toast-success' : ''}`;
    toast.innerHTML = message;
    toastContainer.appendChild(toast);

    setTimeout(() => {
      toast.style.transition = 'opacity 0.3s, transform 0.3s';
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(10px)';
      setTimeout(() => toast.remove(), 300);
    }, 2800);
  }

  // 인스펙터 패널 갱신
  function updateInspector(markerKey) {
    if (!markerKey || !fretboard.markers.has(markerKey)) {
      markerInspector.style.display = 'none';
      return;
    }

    const marker = fretboard.markers.get(markerKey);
    markerInspector.style.display = 'flex';

    const stringNum = marker.stringIndex + 1;
    const fretText = marker.fret === 0 ? '개방현 (Nut)' : `${marker.fret}프렛`;
    const noteInfo = `${stringNum}번줄 ${fretText} (${marker.noteName}${marker.octave})`;

    inspectorCoords.textContent = noteInfo;
    inspectorFreq.textContent = `주파수: ${Math.round(marker.freq * 10) / 10} Hz`;

    // 뱃지 표시
    const isRoot = marker.type === 'root';
    inspectorBadge.textContent = marker.customText || (isRoot ? 'R' : marker.noteName);
    inspectorBadge.classList.toggle('is-root', isRoot);

    // 버튼 활성 상태
    btnTypeNormal.classList.toggle('active', !isRoot);
    btnTypeRoot.classList.toggle('active', isRoot);

    // 인풋 값
    inputCustomLabel.value = marker.customText || '';
  }

  // 상태 바 요약 갱신
  function updateStatusBar() {
    const markers = Array.from(fretboard.markers.values());
    
    if (markers.length === 0) {
      activeNotesList.innerHTML = '<span class="note-pill">선택된 음 없음</span>';
      currentRootDisplay.textContent = '미지정';
      currentRootDisplay.style.color = '#94a3b8';
      return;
    }

    // 고유 음 목록 수집
    const uniqueNotes = Array.from(new Set(markers.map(m => m.noteName)));
    activeNotesList.innerHTML = uniqueNotes
      .map(n => `<span class="note-pill">${n}</span>`)
      .join('');

    // 루트음 찾기
    const rootMarker = markers.find(m => m.type === 'root');
    if (rootMarker) {
      currentRootDisplay.textContent = `${rootMarker.noteName} (Root)`;
      currentRootDisplay.style.color = '#ef4444';
    } else {
      currentRootDisplay.textContent = '지정되지 않음 (더블클릭으로 지정)';
      currentRootDisplay.style.color = '#94a3b8';
    }
  }

  // 마커 변경 콜백 등록
  fretboard.onMarkerChange = (event) => {
    updateStatusBar();
    if (event.action === 'deleted') {
      updateInspector(null);
    } else {
      updateInspector(fretboard.selectedMarkerKey);
    }
  };

  // 제목 입력
  inputTitle.addEventListener('input', (e) => {
    fretboard.title = e.target.value.trim();
  });

  // 튜닝 변경
  selectTuning.addEventListener('change', (e) => {
    fretboard.currentTuningKey = e.target.value;
    fretboard.clearAllMarkers();
    updateStatusBar();
    updateInspector(null);
    showToast(`기타 튜닝이 <b>${TUNING_PRESETS[e.target.value].name}</b>(으)로 변경되었습니다.`);
  });

  // 프렛 선택 옵션 동적 생성
  for (let i = 0; i <= 23; i++) {
    const opt = document.createElement('option');
    opt.value = i;
    opt.textContent = i === 0 ? '0(Nut)' : `${i}`;
    selectStartFret.appendChild(opt);
  }

  for (let i = 1; i <= 24; i++) {
    const opt = document.createElement('option');
    opt.value = i;
    opt.textContent = `${i}`;
    if (i === 15) opt.selected = true;
    selectEndFret.appendChild(opt);
  }

  // 프렛 프리셋 변경 이벤트 (예: 5~7, 10~12, 0~15 등)
  selectFretPreset.addEventListener('change', (e) => {
    const val = e.target.value;
    if (val === 'custom') return;

    const [startStr, endStr] = val.split('_');
    const start = parseInt(startStr, 10);
    const end = parseInt(endStr, 10);

    selectStartFret.value = start;
    selectEndFret.value = end;

    fretboard.setFretRange(start, end);
    showToast(`프렛 구간이 <b>${start} ~ ${end}프렛</b>으로 설정되었습니다.`);
  });

  // 시작 프렛 직접 변경
  selectStartFret.addEventListener('change', (e) => {
    let start = parseInt(e.target.value, 10);
    let end = parseInt(selectEndFret.value, 10);

    if (start >= end) {
      end = Math.min(24, start + 1);
      selectEndFret.value = end;
    }

    selectFretPreset.value = 'custom';
    fretboard.setFretRange(start, end);
    showToast(`프렛 구간이 <b>${start} ~ ${end}프렛</b>으로 변경되었습니다.`);
  });

  // 종료 프렛 직접 변경
  selectEndFret.addEventListener('change', (e) => {
    let start = parseInt(selectStartFret.value, 10);
    let end = parseInt(e.target.value, 10);

    if (end <= start) {
      start = Math.max(0, end - 1);
      selectStartFret.value = start;
    }

    selectFretPreset.value = 'custom';
    fretboard.setFretRange(start, end);
    showToast(`프렛 구간이 <b>${start} ~ ${end}프렛</b>으로 변경되었습니다.`);
  });

  // 목재 테마 변경
  selectTheme.addEventListener('change', (e) => {
    fretboard.theme = e.target.value;
    fretboard.render();
  });

  // 표시 모드 전환 (음명, 도수, 커스텀)
  displayModeButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      displayModeButtons.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      fretboard.displayMode = btn.dataset.mode;
      fretboard.render();
    });
  });

  // 프리셋 불러오기
  selectPreset.addEventListener('change', (e) => {
    const val = e.target.value;
    if (!val) return;

    if (val === 'c_major_chord') {
      inputTitle.value = 'C 메이저 오픈 코드';
      fretboard.title = 'C 메이저 오픈 코드';
    } else if (val === 'am7_chord') {
      inputTitle.value = 'Am7 오픈 코드';
      fretboard.title = 'Am7 오픈 코드';
    } else if (val === 'a_minor_pentatonic') {
      inputTitle.value = 'A 마이너 펜타토닉 스케일 (1번 폼)';
      fretboard.title = 'A 마이너 펜타토닉 스케일 (1번 폼)';
    }

    fretboard.loadPreset(val);
    updateStatusBar();
    updateInspector(fretboard.selectedMarkerKey);
    showToast(`<b>${inputTitle.value}</b> 프리셋을 불러왔습니다!`, 'success');
    e.target.value = ''; // 선택 초기화
  });

  // 초기화 버튼
  btnClearAll.addEventListener('click', () => {
    if (fretboard.markers.size === 0) return;
    fretboard.clearAllMarkers();
    updateStatusBar();
    updateInspector(null);
    showToast('지판의 모든 음이 초기화되었습니다.');
  });

  // 스트럼 연주
  btnStrum.addEventListener('click', () => {
    if (fretboard.markers.size === 0) {
      showToast('⚠️ 지판을 클릭하여 연주할 음을 먼저 찍어주세요.');
      return;
    }
    fretboard.strumAll();
    btnStrum.classList.add('btn-active');
    setTimeout(() => btnStrum.classList.remove('btn-active'), 400);
  });

  // 사운드 토글
  btnMuteToggle.addEventListener('click', () => {
    if (window.guitarAudio) {
      const isMuted = window.guitarAudio.toggleMute();
      if (isMuted) {
        soundIcon.textContent = '🔇';
        btnMuteToggle.innerHTML = `<span>🔇</span> 사운드 OFF`;
        btnMuteToggle.classList.add('btn-danger');
        showToast('사운드가 꺼졌습니다.');
      } else {
        soundIcon.textContent = '🔊';
        btnMuteToggle.innerHTML = `<span>🔊</span> 사운드 ON`;
        btnMuteToggle.classList.remove('btn-danger');
        showToast('사운드가 켜졌습니다.');
      }
    }
  });

  // 클립보드로 복사
  btnCopyClipboard.addEventListener('click', async () => {
    try {
      btnCopyClipboard.disabled = true;
      btnCopyClipboard.innerHTML = `<span>⏳</span> 생성 중...`;

      await fretboard.copyImageToClipboard();

      showToast('📸 <b>클립보드에 이미지가 복사되었습니다!</b><br>노션, 블로그, 카톡 등에 바로 붙여넣기(Cmd/Ctrl+V) 하세요.', 'success');
    } catch (err) {
      console.error(err);
      showToast('⚠️ 클립보드 복사에 실패했습니다. 이미지 저장 버튼을 이용해주세요.');
    } finally {
      btnCopyClipboard.disabled = false;
      btnCopyClipboard.innerHTML = `<span>📋</span> 클립보드 복사`;
    }
  });

  // 이미지 다운로드
  btnDownloadImage.addEventListener('click', () => {
    try {
      fretboard.downloadImage();
      showToast('💾 <b>지판 다이어그램 이미지가 다운로드되었습니다.</b>', 'success');
    } catch (err) {
      console.error(err);
      showToast('⚠️ 이미지 다운로드 중 오류가 발생했습니다.');
    }
  });

  // 인스펙터: 타입 전환
  btnTypeNormal.addEventListener('click', () => {
    if (fretboard.selectedMarkerKey) {
      fretboard.updateMarkerType(fretboard.selectedMarkerKey, 'normal');
      updateInspector(fretboard.selectedMarkerKey);
      updateStatusBar();
    }
  });

  btnTypeRoot.addEventListener('click', () => {
    if (fretboard.selectedMarkerKey) {
      fretboard.updateMarkerType(fretboard.selectedMarkerKey, 'root');
      updateInspector(fretboard.selectedMarkerKey);
      updateStatusBar();
    }
  });

  // 인스펙터: 커스텀 텍스트 입력
  inputCustomLabel.addEventListener('input', (e) => {
    if (fretboard.selectedMarkerKey) {
      fretboard.updateMarkerText(fretboard.selectedMarkerKey, e.target.value);
      const marker = fretboard.markers.get(fretboard.selectedMarkerKey);
      inspectorBadge.textContent = e.target.value || (marker.type === 'root' ? 'R' : marker.noteName);
    }
  });

  // 인스펙터: 빠른 입력 칩
  chipButtons.forEach((chip) => {
    chip.addEventListener('click', () => {
      if (!fretboard.selectedMarkerKey) return;

      if (chip.dataset.reset) {
        inputCustomLabel.value = '';
        fretboard.updateMarkerText(fretboard.selectedMarkerKey, '');
      } else {
        const text = chip.dataset.text;
        inputCustomLabel.value = text;
        fretboard.updateMarkerText(fretboard.selectedMarkerKey, text);
        if (text === 'R') {
          fretboard.updateMarkerType(fretboard.selectedMarkerKey, 'root');
        }
      }
      updateInspector(fretboard.selectedMarkerKey);
    });
  });

  // 인스펙터: 개별 삭제
  btnDeleteSelected.addEventListener('click', () => {
    if (fretboard.selectedMarkerKey) {
      const key = fretboard.selectedMarkerKey;
      fretboard.deleteMarker(key);
      updateInspector(null);
      updateStatusBar();
      showToast('선택한 음이 삭제되었습니다.');
    }
  });

  // 키보드 단축키
  window.addEventListener('keydown', (e) => {
    // 텍스트 인풋 중일 때는 단축키 비활성화
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') {
      return;
    }

    if (e.code === 'Space') {
      e.preventDefault();
      btnStrum.click();
    } else if (e.key === 'Escape') {
      fretboard.selectedMarkerKey = null;
      updateInspector(null);
      fretboard.render();
    } else if ((e.metaKey || e.ctrlKey) && e.key === 'c') {
      e.preventDefault();
      btnCopyClipboard.click();
    }
  });

  // 최초 로드 시 C 메이저 코드 프리셋으로 보기 좋게 시작!
  fretboard.loadPreset('c_major_chord');
  updateStatusBar();
  updateInspector('4_3'); // 5번줄 3프렛 (C3 루트음) 기본 선택
});
