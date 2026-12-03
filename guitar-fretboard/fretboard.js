// 기타 지판 데이터 및 렌더링 엔진

const NOTE_NAMES_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const NOTE_NAMES_FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

// 튜닝 프리셋 정의 (1번줄 -> 6번줄 순서: 높은 음에서 낮은 음)
const TUNING_PRESETS = {
  standard: {
    name: '스탠다드 (E A D G B E)',
    notes: [
      { name: 'E', octave: 4, midi: 64 }, // 1번줄
      { name: 'B', octave: 3, midi: 59 }, // 2번줄
      { name: 'G', octave: 3, midi: 55 }, // 3번줄
      { name: 'D', octave: 3, midi: 50 }, // 4번줄
      { name: 'A', octave: 2, midi: 45 }, // 5번줄
      { name: 'E', octave: 2, midi: 40 }  // 6번줄
    ]
  },
  dropD: {
    name: '드롭 D (D A D G B E)',
    notes: [
      { name: 'E', octave: 4, midi: 64 },
      { name: 'B', octave: 3, midi: 59 },
      { name: 'G', octave: 3, midi: 55 },
      { name: 'D', octave: 3, midi: 50 },
      { name: 'A', octave: 2, midi: 45 },
      { name: 'D', octave: 2, midi: 38 }
    ]
  },
  dadgad: {
    name: 'DADGAD (D A D G A D)',
    notes: [
      { name: 'D', octave: 4, midi: 62 },
      { name: 'A', octave: 3, midi: 57 },
      { name: 'G', octave: 3, midi: 55 },
      { name: 'D', octave: 3, midi: 50 },
      { name: 'A', octave: 2, midi: 45 },
      { name: 'D', octave: 2, midi: 38 }
    ]
  },
  halfStepDown: {
    name: '반음 다운 (Eb Ab Db Gb Bb Eb)',
    notes: [
      { name: 'Eb', octave: 4, midi: 63 },
      { name: 'Bb', octave: 3, midi: 58 },
      { name: 'Gb', octave: 3, midi: 54 },
      { name: 'Db', octave: 4, midi: 49 },
      { name: 'Ab', octave: 2, midi: 44 },
      { name: 'Eb', octave: 2, midi: 39 }
    ]
  }
};

// 도수(Interval) 계산용 반음 거리 명칭
const INTERVAL_NAMES = {
  0: 'R',
  1: 'b2',
  2: '2',
  3: 'b3',
  4: '3',
  5: '4',
  6: 'b5',
  7: '5',
  8: 'b6',
  9: '6',
  10: 'b7',
  11: '7'
};

class FretboardEngine {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    
    // 논리적 치수 (CSS 픽셀 단위)
    this.logicalWidth = 1000;
    this.logicalHeight = 280;

    // 설정 상태 (프렛 구간 표시 지원)
    this.startFret = 0;  // 시작 프렛 (0: 개방현/너트 포함)
    this.endFret = 15;   // 종료 프렛
    this.currentTuningKey = 'standard';
    this.useFlats = false; // 플랫 표기 여부
    this.displayMode = 'notes'; // 'notes', 'intervals'
    this.inputMode = 'chord'; // 'chord' (한 줄 1음), 'scale' (한 줄 다중 음)
    this.scaleOverlay = null; // 지판 위 스케일 가이드 오버레이 정보
    this.title = '기타 지판 다이어그램';
    this.theme = 'rosewood'; // 'rosewood', 'ebony', 'modern-dark'

    // 마커 데이터: key: `${stringIndex}_${fret}` -> MarkerObject
    this.markers = new Map();
    this.mutedStrings = new Set(); // 치지 않는(뮤트) 줄 인덱스 (0: 1번줄 ~ 5: 6번줄)
    this.selectedMarkerKey = null;

    // 호버 상태
    this.hoveredCell = null;

    // 지판 물리 레이아웃 좌표 캐시
    this.layout = {};

    this.onMarkerChange = null;

    this.initEvents();
  }

  // 표시할 프렛 범위 설정 (예: 5~7, 10~12, 0~15 등)
  setFretRange(start, end) {
    let s = parseInt(start, 10);
    let e = parseInt(end, 10);
    if (isNaN(s)) s = 0;
    if (isNaN(e)) e = 15;
    s = Math.max(0, Math.min(23, s));
    e = Math.max(s + 1, Math.min(24, e));
    this.startFret = s;
    this.endFret = e;
    this.render();
  }

  get fretCount() {
    return this.endFret - this.startFret;
  }

  get tuning() {
    return TUNING_PRESETS[this.currentTuningKey].notes;
  }

  midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  getNoteInfo(stringIndex, fret) {
    const stringData = this.tuning[stringIndex];
    if (!stringData) return null;

    const midi = stringData.midi + fret;
    const noteIndex = midi % 12;
    const noteName = this.useFlats ? NOTE_NAMES_FLAT[noteIndex] : NOTE_NAMES_SHARP[noteIndex];
    const octave = Math.floor(midi / 12) - 1;
    const freq = this.midiToFreq(midi);

    return {
      stringIndex,
      fret,
      noteName,
      octave,
      midi,
      freq,
      displayName: `${noteName}${octave}`
    };
  }

  findActiveRootMidi() {
    for (const marker of this.markers.values()) {
      if (marker.type === 'root') {
        return marker.midi;
      }
    }
    return null;
  }

  getIntervalString(midi) {
    const rootMidi = this.findActiveRootMidi();
    if (rootMidi === null) return '';
    const semitones = ((midi - rootMidi) % 12 + 12) % 12;
    return INTERVAL_NAMES[semitones] || '';
  }

  // 줄 뮤트(X) 토글: 뮤트 설정 시 해당 줄의 마커 제거
  toggleStringMute(stringIndex) {
    if (stringIndex < 0 || stringIndex > 5) return null;

    if (this.mutedStrings.has(stringIndex)) {
      this.mutedStrings.delete(stringIndex);
      this.render();
      return { action: 'unmuted', stringIndex };
    }

    // 해당 줄에 찍힌 기존 마커들 제거 후 뮤트 표시
    for (const [key, marker] of Array.from(this.markers.entries())) {
      if (marker.stringIndex === stringIndex) {
        this.markers.delete(key);
        if (this.selectedMarkerKey === key) {
          this.selectedMarkerKey = null;
        }
      }
    }
    this.mutedStrings.add(stringIndex);
    this.render();
    return { action: 'muted', stringIndex };
  }

  // 클릭 상호작용:
  // - 좌측 줄 이름 영역(fret === -1): X 뮤트 원클릭 토글
  // - 0번 개방현 영역(fret === 0): 일반음 -> 루트음 -> X 뮤트 -> 해제
  // - 일반 프렛(fret > 0): 일반음 -> 루트음 -> 제거 (찍으면 해당 줄 뮤트 자동 해제)
  handleCellClick(stringIndex, fret) {
    if (fret === -1) {
      return this.toggleStringMute(stringIndex);
    }

    const key = `${stringIndex}_${fret}`;
    const info = this.getNoteInfo(stringIndex, fret);
    if (!info) return null;

    // 0번 개방현 자리에서 이미 뮤트(X)가 켜져 있으면 클릭 시 뮤트 해제
    if (fret === 0 && this.mutedStrings.has(stringIndex)) {
      this.mutedStrings.delete(stringIndex);
      this.render();
      return { action: 'unmuted', stringIndex };
    }

    if (!this.markers.has(key)) {
      // 음을 찍으면 해당 줄의 X 뮤트는 자동 해제
      this.mutedStrings.delete(stringIndex);

      // 코드 모드일 때만 한 줄당 1개 음 유지 (스케일 모드에서는 한 줄 다중 음 허용)
      if (this.inputMode === 'chord') {
        for (const [mKey, m] of Array.from(this.markers.entries())) {
          if (m.stringIndex === stringIndex) {
            this.markers.delete(mKey);
            if (this.selectedMarkerKey === mKey) this.selectedMarkerKey = null;
          }
        }
      }

      // 1번째 클릭: 일반 음 생성
      const newMarker = {
        stringIndex,
        fret,
        noteName: info.noteName,
        octave: info.octave,
        midi: info.midi,
        freq: info.freq,
        type: 'normal',
        customText: '',
        color: null
      };
      this.markers.set(key, newMarker);
      this.selectedMarkerKey = key;

      if (window.guitarAudio) {
        window.guitarAudio.playNote(info.freq);
      }
      this.render();
      return { action: 'added_normal', marker: newMarker, key };
    }

    const currentMarker = this.markers.get(key);

    if (currentMarker.type === 'normal') {
      // 2번째 클릭: 루트음으로 승격!
      currentMarker.type = 'root';
      this.selectedMarkerKey = key;

      if (window.guitarAudio) {
        window.guitarAudio.playNote(info.freq, 0.95);
      }
      this.render();
      return { action: 'changed_root', marker: currentMarker, key };
    }

    // 3번째 클릭: 마커 제거 (0번 개방현은 X 뮤트로 전환)
    this.markers.delete(key);
    if (this.selectedMarkerKey === key) {
      this.selectedMarkerKey = null;
    }

    if (fret === 0) {
      for (const [mKey, m] of Array.from(this.markers.entries())) {
        if (m.stringIndex === stringIndex) {
          this.markers.delete(mKey);
          if (this.selectedMarkerKey === mKey) this.selectedMarkerKey = null;
        }
      }
      this.mutedStrings.add(stringIndex);
      this.render();
      return { action: 'muted', stringIndex };
    }

    this.render();
    return { action: 'deleted', key };
  }

  updateMarkerText(key, text) {
    if (this.markers.has(key)) {
      const marker = this.markers.get(key);
      marker.customText = text.trim();
      this.render();
    }
  }

  updateMarkerType(key, type) {
    if (this.markers.has(key)) {
      const marker = this.markers.get(key);
      marker.type = type;
      this.render();
    }
  }

  updateMarkerColor(key, color) {
    if (this.markers.has(key)) {
      const marker = this.markers.get(key);
      marker.color = color;
      this.render();
    }
  }

  deleteMarker(key) {
    if (this.markers.has(key)) {
      this.markers.delete(key);
      if (this.selectedMarkerKey === key) {
        this.selectedMarkerKey = null;
      }
      this.render();
    }
  }

  clearAllMarkers() {
    this.markers.clear();
    this.mutedStrings.clear();
    this.selectedMarkerKey = null;
    this.render();
  }

  setUseFlats(useFlats) {
    this.useFlats = Boolean(useFlats);
    for (const marker of this.markers.values()) {
      const info = this.getNoteInfo(marker.stringIndex, marker.fret);
      if (info) {
        marker.noteName = info.noteName;
        marker.octave = info.octave;
        marker.midi = info.midi;
        marker.freq = info.freq;
      }
    }
    this.render();
  }

  setMarkers(markerDefs, options = {}) {
    if (typeof options.useFlats === 'boolean') {
      this.useFlats = options.useFlats;
    }
    this.markers.clear();
    this.mutedStrings.clear();
    this.selectedMarkerKey = null;

    if (Array.isArray(options.mutedStrings)) {
      for (const s of options.mutedStrings) {
        if (s >= 0 && s <= 5) this.mutedStrings.add(s);
      }
    }

    let firstRootKey = null;
    let firstKey = null;

    for (const item of markerDefs || []) {
      const info = this.getNoteInfo(item.stringIndex, item.fret);
      if (!info) continue;
      this.mutedStrings.delete(item.stringIndex);
      const key = `${item.stringIndex}_${item.fret}`;
      this.markers.set(key, {
        stringIndex: item.stringIndex,
        fret: item.fret,
        noteName: info.noteName,
        octave: info.octave,
        midi: info.midi,
        freq: info.freq,
        type: item.type === 'root' ? 'root' : 'normal',
        customText: item.customText || '',
        color: item.color || null
      });
      if (!firstKey) firstKey = key;
      if (item.type === 'root' && !firstRootKey) firstRootKey = key;
    }

    if (options.selectRoot) {
      this.selectedMarkerKey = firstRootKey || firstKey;
    }

    this.render();
  }

  setRootByPitchClass(rootPc) {
    let firstRootKey = null;
    for (const [key, marker] of this.markers.entries()) {
      const isRoot = (marker.midi % 12) === ((rootPc % 12) + 12) % 12;
      marker.type = isRoot ? 'root' : 'normal';
      if (isRoot && !firstRootKey) firstRootKey = key;
    }
    if (firstRootKey) {
      this.selectedMarkerKey = firstRootKey;
    }
    this.render();
  }

  setScaleOverlay(scaleInfo) {
    this.scaleOverlay = scaleInfo || null;
    this.render();
  }

  serializeState() {
    return {
      tuningKey: this.currentTuningKey,
      startFret: this.startFret,
      endFret: this.endFret,
      displayMode: this.displayMode,
      inputMode: this.inputMode,
      useFlats: this.useFlats,
      title: this.title,
      mutedStrings: Array.from(this.mutedStrings).sort((a, b) => a - b),
      markers: Array.from(this.markers.values()).map(m => ({
        stringIndex: m.stringIndex,
        fret: m.fret,
        type: m.type,
        customText: m.customText || '',
        color: m.color || null
      }))
    };
  }

  strumAll() {
    if (!window.guitarAudio || this.markers.size === 0) return;
    const noteList = Array.from(this.markers.values());
    window.guitarAudio.strumNotes(noteList);
  }

  // 프리셋 로드 (예: C 메이저 코드, Am7, 펜타토닉 등)
  loadPreset(presetName) {
    this.clearAllMarkers();

    const presets = {
      c_major_chord: [
        { stringIndex: 4, fret: 3, type: 'root', customText: '' },   // 5번줄 C3
        { stringIndex: 3, fret: 2, type: 'normal', customText: '' }, // 4번줄 E3
        { stringIndex: 2, fret: 0, type: 'normal', customText: '' }, // 3번줄 G3 (개방현)
        { stringIndex: 1, fret: 1, type: 'root', customText: '' },   // 2번줄 C4
        { stringIndex: 0, fret: 0, type: 'normal', customText: '' }  // 1번줄 E4 (개방현)
      ],
      am7_chord: [
        { stringIndex: 4, fret: 0, type: 'root', customText: '' },   // 5번줄 A2 (개방현)
        { stringIndex: 3, fret: 2, type: 'normal', customText: '' }, // 4번줄 E3
        { stringIndex: 2, fret: 0, type: 'normal', customText: '' }, // 3번줄 G3 (개방현)
        { stringIndex: 1, fret: 1, type: 'normal', customText: '' }, // 2번줄 C4
        { stringIndex: 0, fret: 0, type: 'normal', customText: '' }  // 1번줄 E4 (개방현)
      ],
      a_minor_pentatonic: [
        // 6번줄 5(A-Root), 8(C)
        { stringIndex: 5, fret: 5, type: 'root', customText: '' },
        { stringIndex: 5, fret: 8, type: 'normal', customText: '' },
        // 5번줄 5(D), 7(E)
        { stringIndex: 4, fret: 5, type: 'normal', customText: '' },
        { stringIndex: 4, fret: 7, type: 'normal', customText: '' },
        // 4번줄 5(G), 7(A-Root)
        { stringIndex: 3, fret: 5, type: 'normal', customText: '' },
        { stringIndex: 3, fret: 7, type: 'root', customText: '' },
        // 3번줄 5(C), 7(D)
        { stringIndex: 2, fret: 5, type: 'normal', customText: '' },
        { stringIndex: 2, fret: 7, type: 'normal', customText: '' },
        // 2번줄 5(E), 8(G)
        { stringIndex: 1, fret: 5, type: 'normal', customText: '' },
        { stringIndex: 1, fret: 8, type: 'normal', customText: '' },
        // 1번줄 5(A-Root), 8(C)
        { stringIndex: 0, fret: 5, type: 'root', customText: '' },
        { stringIndex: 0, fret: 8, type: 'normal', customText: '' }
      ]
    };

    const presetMutes = {
      c_major_chord: [5], // 6번줄(E) 뮤트
      am7_chord: [5],     // 6번줄(E) 뮤트
      a_minor_pentatonic: []
    };

    const selected = presets[presetName];
    if (!selected) return;

    for (const s of (presetMutes[presetName] || [])) {
      this.mutedStrings.add(s);
    }

    for (const item of selected) {
      const info = this.getNoteInfo(item.stringIndex, item.fret);
      if (info) {
        const key = `${item.stringIndex}_${item.fret}`;
        this.markers.set(key, {
          stringIndex: item.stringIndex,
          fret: item.fret,
          noteName: info.noteName,
          octave: info.octave,
          midi: info.midi,
          freq: info.freq,
          type: item.type,
          customText: item.customText || '',
          color: null
        });
      }
    }

    this.render();
  }

  // 지판 레이아웃 수치 계산 (논리적 픽셀 기준, 구간 프렛 startFret ~ endFret 완벽 지원)
  calculateLayout(width, height, isExport = false) {
    const s = this.startFret;
    const e = this.endFret;
    const isNutVisible = (s === 0);

    const padding = {
      top: isExport ? 62 : 44,
      right: 36,
      bottom: isExport ? 66 : 48,
      left: isNutVisible ? 82 : 72
    };

    const boardWidth = width - padding.left - padding.right;
    const boardHeight = height - padding.top - padding.bottom;

    const stringCount = 6;
    const stringSpacing = boardHeight / (stringCount - 1);
    const stringY = [];
    for (let str = 0; str < stringCount; str++) {
      stringY.push(padding.top + str * stringSpacing);
    }

    const nutWidth = isNutVisible ? 14 : 0;
    const startX = padding.left + nutWidth;
    const availableWidth = boardWidth - nutWidth;

    // 실제 기타 스케일 공식: D(f) = 1 - 2^(-f / 17.817)
    const dFunc = (f) => 1 - Math.pow(2, -f / 17.817);
    const baseFret = isNutVisible ? 0 : (s - 1);
    const dStart = dFunc(baseFret);
    const dEnd = dFunc(e);
    const dRange = Math.max(0.0001, dEnd - dStart);

    const fretXMap = new Map();

    if (isNutVisible) {
      fretXMap.set(0, {
        fret: 0,
        lineX: padding.left,
        centerX: padding.left - 14,
        leftX: padding.left - 30,
        width: nutWidth
      });
    }

    const firstFret = isNutVisible ? 1 : s;
    let prevLineX = startX;

    for (let f = firstFret; f <= e; f++) {
      const norm = (dFunc(f) - dStart) / dRange;
      const currentLineX = startX + norm * availableWidth;
      const leftX = prevLineX;
      const fWidth = currentLineX - leftX;
      const centerX = leftX + fWidth / 2;

      fretXMap.set(f, {
        fret: f,
        lineX: currentLineX,
        centerX: centerX,
        leftX: leftX,
        width: fWidth
      });
      prevLineX = currentLineX;
    }

    const layout = {
      padding,
      boardWidth,
      boardHeight,
      stringY,
      fretXMap,
      startFret: s,
      endFret: e,
      isNutVisible,
      nutWidth,
      boardLeft: padding.left,
      boardTop: padding.top,
      boardRight: padding.left + boardWidth,
      boardBottom: padding.top + boardHeight
    };

    if (!isExport) {
      this.layout = layout;
    }

    return layout;
  }

  // 논리 좌표 (x, y)를 (stringIndex, fret)으로 변환
  getCellFromCoords(x, y) {
    const layout = this.layout;
    if (!layout.stringY || !layout.fretXMap) return null;

    let closestString = -1;
    let minStringDist = Infinity;
    for (let s = 0; s < layout.stringY.length; s++) {
      const dist = Math.abs(y - layout.stringY[s]);
      if (dist < minStringDist) {
        minStringDist = dist;
        closestString = s;
      }
    }

    const stringTolerance = (layout.boardHeight / 5) * 0.7;
    if (minStringDist > stringTolerance) return null;

    // 좌측 줄 이름 영역 클릭 -> X 뮤트 토글 (너트 유무 상관없이 항상 접근 가능)
    const muteZoneRight = layout.isNutVisible ? (layout.boardLeft - 30) : layout.boardLeft;
    if (x >= 4 && x < muteZoneRight) {
      return { stringIndex: closestString, fret: -1, isMuteZone: true };
    }

    // 개방현(너트 왼쪽 영역: 0번 프렛)
    if (layout.isNutVisible && x >= layout.boardLeft - 30 && x <= layout.boardLeft + 4) {
      return { stringIndex: closestString, fret: 0 };
    }

    // 프렛 영역 탐색
    for (const item of layout.fretXMap.values()) {
      if (item.fret === 0) continue;
      if (x >= item.leftX && x <= item.lineX) {
        return { stringIndex: closestString, fret: item.fret };
      }
    }

    return null;
  }

  render(targetCtx = null, exportMode = false, exportWidth = 1100, exportHeight = 360) {
    const ctx = targetCtx || this.ctx;
    const width = exportMode ? exportWidth : this.logicalWidth;
    const height = exportMode ? exportHeight : this.logicalHeight;

    const layout = this.calculateLayout(width, height, exportMode);

    // 1. 배경
    this.drawBackground(ctx, width, height, exportMode);

    // 2. 지판 목재 바디
    this.drawFretboardBody(ctx, layout);

    // 3. 인레이 마커 (지판 점들: 3, 5, 7, 9, 12(더블), 15, 17, 19, 21, 24)
    this.drawInlays(ctx, layout);

    // 4. 프렛 와이어 (금속 프렛 선) 및 프렛 번호
    this.drawFrets(ctx, layout);

    // 5. 기타 현(Strings)
    this.drawStrings(ctx, layout);

    // 6. 너트 (Nut)
    this.drawNut(ctx, layout);

    // 6.5. 배경 스케일 가이드 오버레이 (활성화된 경우)
    if (this.scaleOverlay) {
      this.drawScaleOverlay(ctx, layout);
    }

    // 7. 호버 가이드
    if (!exportMode && this.hoveredCell) {
      this.drawHoverGhost(ctx, layout, this.hoveredCell);
    }

    // 8. 찍힌 음 마커 (일반 음 / 루트 음) 및 뮤트(X) 표시
    this.drawMarkers(ctx, layout);
    this.drawMutedStrings(ctx, layout);

    // 9. 내보내기 전용 헤더/정보 카드
    if (exportMode) {
      this.drawExportHeader(ctx, width, layout);
    }
  }

  drawBackground(ctx, width, height, exportMode) {
    if (exportMode) {
      const bgGrad = ctx.createLinearGradient(0, 0, width, height);
      bgGrad.addColorStop(0, '#10141e');
      bgGrad.addColorStop(1, '#090b10');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // 세련된 외곽 테두리 프레임
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, width - 2, height - 2);
    } else {
      ctx.clearRect(0, 0, width, height);
    }
  }

  drawFretboardBody(ctx, layout) {
    const { boardLeft, boardTop, boardWidth, boardHeight, nutWidth, isNutVisible } = layout;
    const bodyX = isNutVisible ? (boardLeft + nutWidth) : boardLeft;
    const bodyW = isNutVisible ? (boardWidth - nutWidth) : boardWidth;

    ctx.save();

    let woodGrad;
    if (this.theme === 'rosewood') {
      woodGrad = ctx.createLinearGradient(bodyX, boardTop, bodyX, boardTop + boardHeight);
      woodGrad.addColorStop(0, '#2d1810');
      woodGrad.addColorStop(0.3, '#3b2218');
      woodGrad.addColorStop(0.7, '#2a1610');
      woodGrad.addColorStop(1, '#1e0e0a');
    } else if (this.theme === 'ebony') {
      woodGrad = ctx.createLinearGradient(bodyX, boardTop, bodyX, boardTop + boardHeight);
      woodGrad.addColorStop(0, '#191a1e');
      woodGrad.addColorStop(0.5, '#23252b');
      woodGrad.addColorStop(1, '#141518');
    } else {
      woodGrad = ctx.createLinearGradient(bodyX, boardTop, bodyX + bodyW, boardTop + boardHeight);
      woodGrad.addColorStop(0, '#182030');
      woodGrad.addColorStop(1, '#0f1420');
    }

    ctx.fillStyle = woodGrad;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 6;
    ctx.fillRect(bodyX, boardTop, bodyW, boardHeight);
    ctx.restore();

    // 나뭇결 라인
    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.02)';
    for (let i = 0; i < boardHeight; i += 7) {
      ctx.fillRect(bodyX, boardTop + i, bodyW, 1.2);
    }
    ctx.restore();

    // 지판 상/하단 바인딩
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(bodyX, boardTop);
    ctx.lineTo(bodyX + bodyW, boardTop);
    ctx.moveTo(bodyX, boardTop + boardHeight);
    ctx.lineTo(bodyX + bodyW, boardTop + boardHeight);
    ctx.stroke();
  }

  drawInlays(ctx, layout) {
    const { fretXMap, boardTop, boardHeight } = layout;
    const centerY = boardTop + boardHeight / 2;
    const singleDotFrets = [3, 5, 7, 9, 15, 17, 19, 21];

    ctx.save();
    for (const item of fretXMap.values()) {
      const f = item.fret;
      if (f === 0) continue;

      if (singleDotFrets.includes(f)) {
        this.drawMotherOfPearlDot(ctx, item.centerX, centerY, 6.5);
      } else if (f === 12 || f === 24) {
        const offset = boardHeight * 0.22;
        this.drawMotherOfPearlDot(ctx, item.centerX, centerY - offset, 6.0);
        this.drawMotherOfPearlDot(ctx, item.centerX, centerY + offset, 6.0);
      }
    }
    ctx.restore();
  }

  drawMotherOfPearlDot(ctx, x, y, radius) {
    const dotGrad = ctx.createRadialGradient(x - radius * 0.3, y - radius * 0.3, 1, x, y, radius);
    dotGrad.addColorStop(0, '#ffffff');
    dotGrad.addColorStop(0.5, '#e2e8f0');
    dotGrad.addColorStop(0.85, '#94a3b8');
    dotGrad.addColorStop(1, '#64748b');

    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = dotGrad;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.4)';
    ctx.shadowBlur = 4;
    ctx.fill();

    ctx.strokeStyle = 'rgba(0, 0, 0, 0.6)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }

  drawFrets(ctx, layout) {
    const { fretXMap, boardTop, boardHeight, boardLeft, startFret, isNutVisible } = layout;

    ctx.save();

    // 1) 시작 프렛 와이어 (Nut가 아닌 경우 지판 좌측 끝 금속 와이어 및 위치 배지)
    if (!isNutVisible) {
      ctx.strokeStyle = '#c8d1dc';
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.moveTo(boardLeft, boardTop);
      ctx.lineTo(boardLeft, boardTop + boardHeight);
      ctx.stroke();

      // 시작 포지션 표시 배지 (예: 5fr. / 10fr.)
      const badgeW = 44;
      const badgeH = 20;
      const badgeX = boardLeft + 8;
      const badgeY = boardTop - 18;

      ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
      ctx.beginPath();
      ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 4);
      ctx.fill();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 11px "Outfit", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${startFret}fr.`, badgeX + badgeW / 2, badgeY + badgeH / 2);
    }

    // 2) 각 프렛 와이어 및 하단 프렛 번호
    for (const item of fretXMap.values()) {
      if (item.fret === 0) continue;
      const x = item.lineX;

      // 프렛 그림자
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.6)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(x - 1, boardTop);
      ctx.lineTo(x - 1, boardTop + boardHeight);
      ctx.stroke();

      // 프렛 니켈 실버 하이라이트
      ctx.strokeStyle = '#d5dde6';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(x, boardTop);
      ctx.lineTo(x, boardTop + boardHeight);
      ctx.stroke();

      // 하단 프렛 번호 표시
      const isKeyFret = [3, 5, 7, 9, 12, 15, 17, 19, 21, 24].includes(item.fret);
      ctx.fillStyle = isKeyFret ? '#38bdf8' : '#94a3b8';
      ctx.font = (item.fret === 12 || item.fret === 24)
        ? 'bold 13px "Outfit", sans-serif'
        : 'bold 11px "Outfit", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${item.fret}`, item.centerX, boardTop + boardHeight + 20);
    }

    ctx.restore();
  }

  drawNut(ctx, layout) {
    if (!layout.isNutVisible) return;
    const { boardLeft, boardTop, boardHeight, nutWidth } = layout;

    ctx.save();
    const nutGrad = ctx.createLinearGradient(boardLeft, boardTop, boardLeft + nutWidth, boardTop);
    nutGrad.addColorStop(0, '#cbd5e1');
    nutGrad.addColorStop(0.4, '#ffffff');
    nutGrad.addColorStop(0.8, '#f1f5f9');
    nutGrad.addColorStop(1, '#94a3b8');

    ctx.fillStyle = nutGrad;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
    ctx.shadowBlur = 8;
    ctx.fillRect(boardLeft, boardTop - 2, nutWidth, boardHeight + 4);

    ctx.strokeStyle = 'rgba(0, 0, 0, 0.4)';
    ctx.lineWidth = 1;
    ctx.strokeRect(boardLeft, boardTop - 2, nutWidth, boardHeight + 4);

    ctx.fillStyle = '#64748b';
    ctx.font = '10px "Outfit", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('0 (Nut)', boardLeft + nutWidth / 2, boardTop + boardHeight + 20);
    ctx.restore();
  }

  drawStrings(ctx, layout) {
    const { boardLeft, boardWidth, stringY } = layout;
    const tuning = this.tuning;

    ctx.save();

    const stringConfig = [
      { gauge: 1.2, wound: false, color: '#f1f5f9', shadow: 1.5 },
      { gauge: 1.6, wound: false, color: '#e2e8f0', shadow: 1.8 },
      { gauge: 2.1, wound: false, color: '#cbd5e1', shadow: 2.2 },
      { gauge: 2.8, wound: true,  color: '#eab308', shadow: 2.8 },
      { gauge: 3.6, wound: true,  color: '#ca8a04', shadow: 3.4 },
      { gauge: 4.5, wound: true,  color: '#a16207', shadow: 4.0 }
    ];

    for (let s = 0; s < stringY.length; s++) {
      const y = stringY[s];
      const cfg = stringConfig[s];
      const startX = boardLeft - 20;
      const endX = boardLeft + boardWidth;
      const isMuted = this.mutedStrings.has(s);

      ctx.save();
      if (isMuted) {
        ctx.globalAlpha = 0.28;
      }

      // 현 그림자
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.lineWidth = cfg.gauge + 1.2;
      ctx.beginPath();
      ctx.moveTo(startX, y + cfg.shadow);
      ctx.lineTo(endX, y + cfg.shadow);
      ctx.stroke();

      // 현 본체
      ctx.strokeStyle = cfg.color;
      ctx.lineWidth = cfg.gauge;
      ctx.beginPath();
      ctx.moveTo(startX, y);
      ctx.lineTo(endX, y);
      ctx.stroke();

      // 와운드 현 결
      if (cfg.wound) {
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.3)';
        ctx.lineWidth = 1;
        for (let wx = layout.boardLeft + layout.nutWidth; wx < endX; wx += 4) {
          ctx.beginPath();
          ctx.moveTo(wx, y - cfg.gauge / 2);
          ctx.lineTo(wx + 1.5, y + cfg.gauge / 2);
          ctx.stroke();
        }
      }
      ctx.restore();

      // 좌측 줄 튜닝 음명 & 줄 번호 (클릭 시 X 뮤트 토글)
      const stringData = tuning[s];
      const stringNum = s + 1;
      ctx.fillStyle = isMuted ? '#f87171' : '#ffffff';
      ctx.font = 'bold 13px "Outfit", sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${stringData.name}`, boardLeft - 36, y);

      ctx.fillStyle = isMuted ? 'rgba(248, 113, 113, 0.8)' : '#64748b';
      ctx.font = '10px "Outfit", sans-serif';
      ctx.fillText(`${stringNum}번`, boardLeft - 56, y);
    }

    ctx.restore();
  }

  // 배경 스케일 가이드 오버레이 렌더링 (1도 빨강 · 3/5도 주황 · 부수음 작은 노랑)
  drawScaleOverlay(ctx, layout) {
    const overlay = this.scaleOverlay;
    if (!overlay || !overlay.pcMap) return;

    const firstFret = layout.isNutVisible ? 0 : layout.startFret;
    const lastFret = layout.endFret;

    ctx.save();
    for (let s = 0; s < 6; s++) {
      if (this.mutedStrings.has(s)) continue;
      const y = layout.stringY[s];

      for (let f = firstFret; f <= lastFret; f++) {
        const key = `${s}_${f}`;
        if (this.markers.has(key)) continue; // 실제 찍힌 마커가 있으면 덮지 않음

        const info = this.getNoteInfo(s, f);
        if (!info) continue;

        const pc = ((info.midi % 12) + 12) % 12;
        const scaleNote = overlay.pcMap.get(pc);
        if (!scaleNote) continue;

        let x;
        if (f === 0) {
          if (!layout.isNutVisible) continue;
          x = layout.boardLeft - 14;
        } else {
          const item = layout.fretXMap.get(f);
          if (!item) continue;
          x = item.centerX;
        }

        const isRoot = scaleNote.isRoot;
        const isTriad = !isRoot && (scaleNote.degree === '3' || scaleNote.degree === 'b3' || scaleNote.degree === '5');
        const radius = isRoot ? 13 : (isTriad ? 12 : 9.5);

        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);

        if (isRoot) {
          ctx.fillStyle = 'rgba(220, 38, 38, 0.38)';
          ctx.strokeStyle = 'rgba(248, 113, 113, 0.92)';
          ctx.lineWidth = 2;
        } else if (isTriad) {
          ctx.fillStyle = 'rgba(234, 88, 12, 0.34)';
          ctx.strokeStyle = 'rgba(251, 146, 60, 0.88)';
          ctx.lineWidth = 1.8;
        } else {
          ctx.fillStyle = 'rgba(250, 204, 21, 0.22)';
          ctx.strokeStyle = 'rgba(254, 240, 138, 0.72)';
          ctx.lineWidth = 1.3;
        }

        ctx.fill();
        ctx.stroke();

        const label = this.displayMode === 'intervals'
          ? (isRoot ? '1' : scaleNote.degree)
          : scaleNote.name;

        ctx.fillStyle = isRoot ? '#fecaca' : (isTriad ? '#ffedd5' : '#fef08a');
        ctx.font = `bold ${isRoot || isTriad ? 10 : 8.5}px "Outfit", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, x, y + 0.5);
      }
    }
    ctx.restore();
  }

  drawHoverGhost(ctx, layout, cell) {
    const { stringIndex, fret, isMuteZone } = cell;
    const y = layout.stringY[stringIndex];

    // 좌측 줄 이름 호버 시 X 뮤트 토글 프리뷰
    if (isMuteZone) {
      const mx = layout.isNutVisible ? (layout.boardLeft - 14) : (layout.boardLeft - 16);
      const isMuted = this.mutedStrings.has(stringIndex);
      ctx.save();
      ctx.beginPath();
      ctx.arc(mx, y, 12, 0, Math.PI * 2);
      ctx.fillStyle = isMuted ? 'rgba(148, 163, 184, 0.22)' : 'rgba(239, 68, 68, 0.2)';
      ctx.fill();
      ctx.strokeStyle = isMuted ? 'rgba(148, 163, 184, 0.7)' : 'rgba(248, 113, 113, 0.8)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 3]);
      ctx.stroke();

      ctx.fillStyle = isMuted ? '#cbd5e1' : '#fca5a5';
      ctx.font = 'bold 12px "Outfit", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('✕', mx, y + 0.5);
      ctx.restore();
      return;
    }

    let x;

    if (fret === 0) {
      if (!layout.isNutVisible) return;
      x = layout.boardLeft - 14;
    } else {
      const item = layout.fretXMap.get(fret);
      if (!item) return;
      x = item.centerX;
    }

    const info = this.getNoteInfo(stringIndex, fret);
    if (!info) return;

    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, 14, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.2)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.7)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([3, 3]);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px "Outfit", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(info.noteName, x, y);
    ctx.restore();
  }

  drawMarkers(ctx, layout) {
    for (const [key, marker] of this.markers.entries()) {
      const { stringIndex, fret, type, customText, color, midi } = marker;
      const y = layout.stringY[stringIndex];
      let x;

      if (fret === 0) {
        if (!layout.isNutVisible) continue;
        x = layout.boardLeft - 14;
      } else {
        const item = layout.fretXMap.get(fret);
        if (!item) continue;
        x = item.centerX;
      }

      const isSelected = this.selectedMarkerKey === key;
      const isRoot = type === 'root';

      let displayText = marker.noteName;

      if (customText && customText.length > 0) {
        displayText = customText;
      } else if (this.displayMode === 'intervals') {
        displayText = isRoot ? 'R' : (this.getIntervalString(midi) || marker.noteName);
      } else {
        displayText = marker.noteName;
      }

      this.drawMarkerBadge(ctx, x, y, displayText, {
        isRoot,
        isSelected,
        color,
        isOpenString: fret === 0,
        originalNote: marker.noteName
      });
    }
  }

  // 치지 않는 줄(뮤트) X 표시 렌더링
  drawMutedStrings(ctx, layout) {
    if (!this.mutedStrings || this.mutedStrings.size === 0) return;

    const x = layout.isNutVisible ? (layout.boardLeft - 14) : (layout.boardLeft - 16);

    ctx.save();
    for (const s of this.mutedStrings) {
      const y = layout.stringY[s];
      if (typeof y !== 'number') continue;

      // 어두운 원형 배경 뱃지
      ctx.beginPath();
      ctx.arc(x, y, 12, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(248, 113, 113, 0.85)';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // 선명한 X 스트로크
      const r = 5.2;
      ctx.strokeStyle = '#f87171';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x - r, y - r);
      ctx.lineTo(x + r, y + r);
      ctx.moveTo(x + r, y - r);
      ctx.lineTo(x - r, y + r);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawMarkerBadge(ctx, x, y, text, options) {
    const { isRoot, isSelected, color } = options;
    const radius = isRoot ? 17 : 15;

    ctx.save();

    // 1) 선택된 마커 포커스 링
    if (isSelected) {
      ctx.beginPath();
      ctx.arc(x, y, radius + 5, 0, Math.PI * 2);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }

    // 2) 루트음 외곽 강조 골드 링 & 글로우
    if (isRoot) {
      ctx.beginPath();
      ctx.arc(x, y, radius + 3, 0, Math.PI * 2);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.shadowColor = '#ef4444';
      ctx.shadowBlur = 14;
    } else {
      ctx.shadowColor = color || '#0284c7';
      ctx.shadowBlur = 8;
    }

    // 3) 마커 본체 그라데이션
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);

    let grad;
    if (color) {
      grad = ctx.createRadialGradient(x - 3, y - 3, 1, x, y, radius);
      grad.addColorStop(0, color);
      grad.addColorStop(1, '#000000');
    } else if (isRoot) {
      grad = ctx.createRadialGradient(x - 4, y - 4, 1, x, y, radius);
      grad.addColorStop(0, '#f87171');
      grad.addColorStop(0.4, '#ef4444');
      grad.addColorStop(1, '#991b1b');
    } else {
      grad = ctx.createRadialGradient(x - 3, y - 3, 1, x, y, radius);
      grad.addColorStop(0, '#38bdf8');
      grad.addColorStop(0.4, '#0284c7');
      grad.addColorStop(1, '#075985');
    }

    ctx.fillStyle = grad;
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.strokeStyle = isRoot ? '#fef08a' : '#e0f2fe';
    ctx.lineWidth = isRoot ? 2.2 : 1.6;
    ctx.stroke();

    // 4) 루트음 전용 "ROOT" 왕관 태그 배지
    if (isRoot) {
      const tagW = 30;
      const tagH = 12;
      const tagY = y - radius - 6;
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.roundRect(x - tagW / 2, tagY - tagH / 2, tagW, tagH, 3);
      ctx.fill();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 8.5px "Outfit", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('ROOT', x, tagY);
    }

    // 5) 메인 텍스트 렌더링
    ctx.fillStyle = '#ffffff';
    const fontSize = text.length > 3 ? 10 : (text.length > 2 ? 11 : 13);
    ctx.font = `bold ${fontSize}px "Outfit", "Pretendard", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);

    ctx.restore();
  }

  drawExportHeader(ctx, width, layout) {
    ctx.save();
    
    // 타이틀
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 22px "Outfit", "Pretendard", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(this.title || 'Guitar Fretboard Diagram', layout.padding.left, 32);

    // 튜닝 정보, 구간 및 날짜
    const tuningName = TUNING_PRESETS[this.currentTuningKey].name;
    const posText = layout.isNutVisible
      ? (layout.startFret === 0 && layout.endFret >= 24 ? '전체 지판' : `0 ~ ${layout.endFret}프렛`)
      : `${layout.startFret} ~ ${layout.endFret}프렛`;
    const now = new Date().toLocaleDateString('ko-KR');

    ctx.fillStyle = '#94a3b8';
    ctx.font = '12px "Outfit", "Pretendard", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`튜닝: ${tuningName}  |  구간: ${posText}  |  ${now}`, width - layout.padding.right, 32);

    // 하단 범례 (Legend)
    const legendY = layout.boardBottom + 36;
    let lx = layout.padding.left;

    // 루트음 범례
    ctx.beginPath();
    ctx.arc(lx + 8, legendY, 7, 0, Math.PI * 2);
    ctx.fillStyle = '#ef4444';
    ctx.fill();
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 11px "Outfit", "Pretendard", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('루트음 (Root)', lx + 22, legendY);

    // 일반음 범례
    lx += 120;
    ctx.beginPath();
    ctx.arc(lx + 8, legendY, 6, 0, Math.PI * 2);
    ctx.fillStyle = '#0284c7';
    ctx.fill();
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = '#94a3b8';
    ctx.font = '11px "Outfit", "Pretendard", sans-serif';
    ctx.fillText('일반 구성음 (Note)', lx + 22, legendY);

    // 뮤트(X) 범례
    if (this.mutedStrings.size > 0) {
      lx += 132;
      ctx.strokeStyle = '#f87171';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(lx + 4, legendY - 4);
      ctx.lineTo(lx + 12, legendY + 4);
      ctx.moveTo(lx + 12, legendY - 4);
      ctx.lineTo(lx + 4, legendY + 4);
      ctx.stroke();

      ctx.fillStyle = '#fca5a5';
      ctx.font = '11px "Outfit", "Pretendard", sans-serif';
      ctx.fillText('뮤트 (치지 않음)', lx + 18, legendY);
    }

    // 활성 음 목록 요약
    const activeNoteNames = Array.from(
      new Set(Array.from(this.markers.values()).map(m => m.noteName))
    ).join(' - ');
    if (activeNoteNames) {
      lx += 140;
      ctx.fillStyle = '#38bdf8';
      ctx.font = '12px "Outfit", "Pretendard", sans-serif';
      ctx.fillText(`포함된 음: [ ${activeNoteNames} ]`, lx, legendY);
    }

    ctx.restore();
  }

  generateExportCanvas(scale = 2) {
    const exportCanvas = document.createElement('canvas');
    const width = 1100;
    const height = 360;

    exportCanvas.width = width * scale;
    exportCanvas.height = height * scale;

    const expCtx = exportCanvas.getContext('2d');
    expCtx.scale(scale, scale);

    this.render(expCtx, true, width, height);

    return exportCanvas;
  }

  async copyImageToClipboard() {
    const canvas = this.generateExportCanvas(2);
    return new Promise((resolve, reject) => {
      canvas.toBlob(async (blob) => {
        if (!blob) {
          reject(new Error('이미지 생성에 실패했습니다.'));
          return;
        }

        try {
          const item = new ClipboardItem({ 'image/png': blob });
          await navigator.clipboard.write([item]);
          resolve(true);
        } catch (err) {
          reject(err);
        }
      }, 'image/png');
    });
  }

  downloadImage(fileName = null) {
    const canvas = this.generateExportCanvas(2);
    const link = document.createElement('a');
    const safeTitle = (this.title || 'guitar_fretboard')
      .replace(/[/\\?%*:|"<>]/g, '_')
      .trim();
    link.download = fileName || `${safeTitle}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  }

  initEvents() {
    this.resize();
    window.addEventListener('resize', () => {
      this.resize();
    });

    this.canvas.addEventListener('mousemove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      const cell = this.getCellFromCoords(x, y);
      if (cell) {
        this.hoveredCell = cell;
        this.canvas.style.cursor = 'pointer';
      } else {
        this.hoveredCell = null;
        this.canvas.style.cursor = 'default';
      }
      this.render();
    });

    this.canvas.addEventListener('mouseleave', () => {
      this.hoveredCell = null;
      this.canvas.style.cursor = 'default';
      this.render();
    });

    this.canvas.addEventListener('click', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      const cell = this.getCellFromCoords(x, y);
      if (cell) {
        const result = this.handleCellClick(cell.stringIndex, cell.fret);
        if (this.onMarkerChange) {
          this.onMarkerChange(result);
        }
      }
    });

    this.canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      const rect = this.canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      const cell = this.getCellFromCoords(x, y);
      if (cell) {
        if (cell.fret === -1 || (cell.fret === 0 && this.mutedStrings.has(cell.stringIndex))) {
          const result = this.toggleStringMute(cell.stringIndex);
          if (this.onMarkerChange) this.onMarkerChange(result);
          return;
        }
        const key = `${cell.stringIndex}_${cell.fret}`;
        this.deleteMarker(key);
        if (this.onMarkerChange) {
          this.onMarkerChange({ action: 'deleted', key });
        }
      }
    });
  }

  resize() {
    const parent = this.canvas.parentElement;
    if (!parent) return;

    const rect = parent.getBoundingClientRect();
    const width = Math.max(900, Math.floor(rect.width));
    const height = 280;

    this.logicalWidth = width;
    this.logicalHeight = height;

    const dpr = window.devicePixelRatio || 2;
    this.canvas.width = Math.floor(width * dpr);
    this.canvas.height = Math.floor(height * dpr);
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;

    this.ctx.resetTransform();
    this.ctx.scale(dpr, dpr);

    this.render();
  }
}

window.FretboardEngine = FretboardEngine;
