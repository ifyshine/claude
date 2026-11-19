# 🚀 Focus & Life Web Applications Portal

생산성과 매일의 라이프스타일을 높여주는 모던 웹 애플리케이션 모음 저장소입니다.

## 📂 저장소 구조

```text
git_test/
├── index.html            # 프로젝트 통합 메인 대시보드 포털
├── pomodoro/             # 🍅 뽀모도로 타이머 & 투두 앱
│   ├── index.html
│   └── README.md
├── menu-picker/          # 🍱 오늘 뭐 먹지? 랜덤 메뉴 추천기 앱
│   ├── index.html
│   └── README.md
└── guitar-fretboard/     # 🎸 기타 지판 다이어그램 스튜디오
    ├── index.html
    ├── style.css
    ├── audio.js
    ├── fretboard.js
    └── app.js
```

---

## 🛠️ 제공 서비스 소개

### 1. 🍅 FocusPulse (뽀모도로 타이머 & 할 일 관리)
- **위치**: [`pomodoro/index.html`](pomodoro/index.html)
- **주요 기능**:
  - 25분 집중, 5분/15분 휴식 몰입 타이머 (원형 SVG 애니메이션)
  - 웹 오디오 API 알림음 및 브라우저 팝업 알림
  - 할 일(Todo) 목록 작성, 뽀모도로 목표 🎯 지정 및 예상/완료 카운터

### 2. 🍱 MenuPicker (오늘 뭐 먹지? 랜덤 메뉴 추천기)
- **위치**: [`menu-picker/index.html`](menu-picker/index.html)
- **주요 기능**:
  - 슬롯머신 룰렛 애니메이션 & 팡파레 효과음
  - 카테고리별(한식/중식/일식/양식/분식/디저트) 메뉴 필터링
  - 당첨 메뉴 네이버 지도 및 배달 앱 연결 검색

### 3. 🎸 기타 지판 스튜디오 (Guitar Fretboard Studio)
- **위치**: [`guitar-fretboard/index.html`](guitar-fretboard/index.html)
- **주요 기능**:
  - 클릭으로 음 생성, 루트음 지정, Web Audio API 기타 사운드 & 전체 스트럼 연주
  - 다양한 튜닝, 프렛 구간 프리셋/직접 지정, 목재 테마 및 음명/도수/커스텀 라벨 표시
  - 고화질 PNG 이미지 저장 및 클립보드 복사 지원

---

## 🚀 실행 방법

웹 브라우저에서 `index.html` 또는 각 앱 폴더의 `index.html`을 열어 즉시 실행할 수 있습니다.

```bash
# 통합 포털 바로 열기 (macOS 예시)
open index.html

# 뽀모도로 타이머 앱 바로 열기
open pomodoro/index.html
```

---
© 2026 Focus & Life Suite. All rights reserved.
