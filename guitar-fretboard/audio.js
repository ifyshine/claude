// Web Audio API 기반 어쿠스틱/일렉 기타 사운드 엔진 (Karplus-Strong 알고리즘)

class GuitarAudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.isMuted = false;
    this.volume = 0.75;
    this.audioBufferCache = new Map();
  }

  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.volume, this.ctx.currentTime);

      // 캐비닛/바디 어쿠스틱 느낌을 주는 필터링
      this.bodyFilter = this.ctx.createBiquadFilter();
      this.bodyFilter.type = 'peaking';
      this.bodyFilter.frequency.setValueAtTime(450, this.ctx.currentTime);
      this.bodyFilter.Q.setValueAtTime(1.2, this.ctx.currentTime);
      this.bodyFilter.gain.setValueAtTime(3.0, this.ctx.currentTime);

      this.bodyFilter.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  setVolume(val) {
    this.volume = Math.max(0, Math.min(1, val));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(this.isMuted ? 0 : this.volume, this.ctx.currentTime);
    }
  }

  toggleMute() {
    this.isMuted = !this.isMuted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(this.isMuted ? 0 : this.volume, this.ctx.currentTime);
    }
    return this.isMuted;
  }

  // Karplus-Strong 알고리즘으로 기타 현 소리 생성
  createPluckBuffer(freq, duration = 2.2) {
    const cacheKey = `${Math.round(freq * 10) / 10}_${duration}`;
    if (this.audioBufferCache.has(cacheKey)) {
      return this.audioBufferCache.get(cacheKey);
    }

    const sampleRate = this.ctx.sampleRate;
    const totalSamples = Math.floor(sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, totalSamples, sampleRate);
    const channelData = buffer.getChannelData(0);

    const period = Math.round(sampleRate / freq);
    if (period <= 0) return buffer;

    // 초기 노이즈 버퍼 (피크로 현을 튕기는 충격파)
    const noise = new Float32Array(period);
    for (let i = 0; i < period; i++) {
      // 핑크 노이즈 성향을 섞어 금속성 현의 타건감 연출
      noise[i] = (Math.random() * 2 - 1) * (1 - (i / period) * 0.4);
    }

    // 피드백 감쇠 계수 (낮은 음일수록 길게 지속, 높은 음일수록 감쇠가 빠름)
    const decay = 0.992 - (freq / 1200) * 0.015;
    const clampedDecay = Math.max(0.97, Math.min(0.996, decay));

    // 딜레이 라인 & 로우패스 필터링 반복
    for (let i = 0; i < period; i++) {
      channelData[i] = noise[i];
    }

    for (let i = period; i < totalSamples; i++) {
      // 인접 2샘플 평균 (로우패스 필터) + 감쇠
      const prev1 = channelData[i - period];
      const prev2 = channelData[i - period - 1 >= 0 ? i - period - 1 : 0];
      const filtered = 0.5 * (prev1 + prev2) * clampedDecay;
      channelData[i] = filtered;
    }

    this.audioBufferCache.set(cacheKey, buffer);
    return buffer;
  }

  // 단음 재생 (주파수 또는 MIDI 번호)
  playNote(freq, velocity = 0.85, delaySec = 0) {
    if (this.isMuted || !freq || freq < 20) return;
    this.init();

    try {
      const buffer = this.createPluckBuffer(freq);
      const source = this.ctx.createBufferSource();
      source.buffer = buffer;

      const noteGain = this.ctx.createGain();
      const startTime = this.ctx.currentTime + delaySec;
      
      // 피킹 세기 및 다이내믹 엔벨로프
      noteGain.gain.setValueAtTime(velocity, startTime);
      noteGain.gain.exponentialRampToValueAtTime(0.001, startTime + 2.0);

      source.connect(noteGain);
      noteGain.connect(this.bodyFilter);

      source.start(startTime);
    } catch (err) {
      console.warn('Audio playback error:', err);
    }
  }

  // 코드 스트럼 재생 (여러 음을 30~45ms 간격으로 아르페지오/스트럼)
  strumNotes(noteList, direction = 'down') {
    if (!noteList || noteList.length === 0) return;
    this.init();

    // 6번줄(낮은음)부터 1번줄(높은음) 순서 정렬
    const sorted = [...noteList].sort((a, b) => {
      return direction === 'down' ? a.stringIndex - b.stringIndex : b.stringIndex - a.stringIndex;
    });

    const strumInterval = 0.038; // 38ms 인간적인 스트럼 타이밍
    sorted.forEach((item, index) => {
      const delay = index * strumInterval;
      // 스트럼할 때 미세한 벨로시티 변동으로 실제 기타 느낌 부여
      const velocity = 0.8 + (Math.random() * 0.15 - 0.05);
      this.playNote(item.freq, velocity, delay);
    });
  }
}

window.guitarAudio = new GuitarAudioEngine();
