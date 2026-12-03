# 한강선 · 서울 1호선 한강철교 (Seoul Line 1 · Hangang Line)

Three.js WebGPU 기반의 **서울 지하철 1호선 한강철교 실시간 3D 주행 시뮬레이션**입니다.  
노을에서 일몰·황혼·야간으로 이어지는 하늘 아래, 한강철교 워렌 트러스와 서울 스카이라인(여의도·남산·잠실·한강변 아파트 단지)을 따라 끝없이 달리는 6량 전동차를 감상할 수 있습니다.

별도의 외부 3D 모델이나 이미지 텍스처 없이 100% 코드와 절차적 셰이더·Web Audio 합성으로 동작하며, 빌드 결과물(`index.html`)은 단일 파일로 로컬 실행 및 Vercel 배포가 가능합니다.

## 주요 특징

- **서울 한강 스카이라인 (`src/structures/seoul-skyline.js`)**
  - **여의도**: 63빌딩(금빛 커튼월), 파크원(레드 외골격 X-브레이싱 타워 A/B), IFC 서울 3개 동, LG트윈타워, 국회의사당(24열 열주·청록 돔)
  - **남산·강변·잠실**: N서울타워(야간 항공장애등·전망대), 용산 업무지구, 롯데월드타워, 노들섬·세빛섬 수변 파빌리온
  - **한강변 아파트 단지**: 이촌·노량진·흑석 일대 고층 아파트 단지(`101`~`309`동 7-세그먼트 동 번호, 야간 세대 조명, 강변도로 차량 불빛)
- **서울 1호선 6량 전동차 & 한강철교 (`src/train/`, `src/structures/viaduct.js`)**
  - 청록색 한강철교 워렌 트러스, 원통형 콘크리트 교각, 전차선 포털 및 코레일 1호선 스테인리스 6량 편성
  - 객차 내부(종방향 롱시트, 손잡이, 노선도, LED 조명) 및 선두 운전실 구현
- **시간대 및 날씨 프리셋 + 강수 효과 (`src/effects/precipitation.js`)**
  - **시간대 (`T`)**: 노을(Golden hour) → 일몰(Sunset) → 황혼(Dusk) → 야간(Night)
  - **날씨 (`F`)**: 맑음 · 구름 많음 · 한강 물안개 · 흐림 · **비** · **눈**
  - `비` / `눈` 날씨에서는 실외 사선 빗줄기·눈송이뿐만 아니라, 객실·운전실 유리창의 미세 물방울·비드 궤적·속도 연동 대각선 물줄기·서리 효과를 실시간 렌더링합니다(터널 진입 시 자동 차단).
- **Web Audio 절차적 사운드 (`src/audio/`)**
  - 레일 이음매 타격음(덜컹덜컹), 주행 소음, 터널·강변 반향, 바람·귀뚜라미·새소리, 비 오는 날 실외/객실 유리창 빗소리 합성

## 조작법 및 HUD

하단 버튼 바 또는 키보드로 모든 시점·시간대·날씨를 즉시 제어할 수 있습니다.

| 키 / 버튼 | 기능 |
|---|---|
| **1** / `1 드론` | 드론 추격 뷰 |
| **2** / `2 선로` | 선로변 로우앵글 뷰 |
| **3** / `3 철교` | 한강철교 전경 뷰 |
| **4** / `4 객실` | 객실 내부 뷰 (**WASD / 방향키**로 객실 내부 자유 이동 가능) |
| **5** / `5 터널` | 터널 출구 뷰 |
| **C** / `C 운전실` | 선두 전동차 운전실 시점 |
| **D** / `D 감독` | 감독 모드 (UI 숨김, 시점 자동 교차 편집) |
| **T** / 해 아이콘 | 시간대 전환 (노을 · 일몰 · 황혼 · 야간) |
| **F** / 구름 아이콘 | 날씨 전환 (맑음 · 구름 많음 · 한강 물안개 · 흐림 · 비 · 눈) |
| **W / S** | 열차 가속 / 감속 (객실 뷰에서는 전후 이동) |
| **마우스 드래그 / 클릭** | 시선 회전 (자유 둘러보기) |
| **H** / 카메라 아이콘 | 사진 모드 (UI 숨김, 클릭/`H`/`Esc`로 복귀) |
| **M** / 스피커 아이콘 | 사운드 켜기 / 끄기 |
| **?** | 단축키 안내 표시 |

### URL 파라미터

- `?director=1`: 감독 모드로 바로 시작
- `?hud=0`: HUD 없이 전체 화면으로 시작
- `?time=0..1`: 시작 시간대 지정 (`0.1` 노을, `0.44` 일몰, `0.68` 황혼, `0.96` 야간)
- `?dayspeed=2`: 시간 경과 속도 배율
- `?cam=hero|drone|trackside|bridge|interior|tunnel|sunset|dusk|cab`: 특정 카메라 프리셋으로 시작

## 로컬 실행 및 빌드

WebGPU를 지원하는 최신 **Chrome** 또는 **Edge**에서 실행하세요.

```bash
npm install
npm run dev      # 개발 서버 실행
npm run build    # 단일 파일 index.html 빌드 (dist/ 및 루트 index.html 갱신)
```

빌드된 루트 `index.html`은 외부 에셋 요청 없이 단독 실행되며 Vercel 등 정적 호스팅에 바로 배포할 수 있습니다.

### YuE2 BGM 생성 (선택)

`night_series`의 `yue2_worker.py` 파이프라인을 참조한 `tools/generate_bgm.py`가 포함되어 있습니다. 로컬에 YuE Studio가 설치된 환경에서 실행하면 시간대·날씨별 BGM MP3를 생성합니다.

```bash
python3 tools/generate_bgm.py
```

## 프로젝트 구조

```
index.html                  빌드된 단일 실행 파일
src/
  main.js                   초기화, 프레임 루프, 시간/날씨 프리셋, URL 옵션
  world/                    선로, 지형, 터널/교량/역 배치, 청크 스트리밍
  render/                   WebGPU 파이프라인, 대기/하늘/안개, 태양광/그림자
  train/                    1호선 6량 전동차 외형, 대차, 객실 및 운전실
  structures/               한강철교, 서울 스카이라인(seoul-skyline.js), 역사, 선로변 시설
  vegetation/               GPU 인스턴싱 수목·풀·갈대
  water/                    한강 수면 및 평면 반사
  effects/                  비/눈 오버레이(precipitation.js), 새, 먼지 입자
  camera/                   5종 시네마틱 리그, 운전실, 객실 WASD 이동, 감독 모드
  audio/                    Web Audio 절차적 사운드 엔진 및 빗소리 레이어
  ui/                       HUD, 하단 시야/날씨/시간대 버튼, 키보드·마우스 제어
tools/                      빌드(publish.mjs), YuE2 BGM 생성(generate_bgm.py), 캡처 스크립트
```

## 라이선스 및 출처

- MIT License ([LICENSE](LICENSE))
- Built with [three.js](https://threejs.org) (WebGPU) and Vite (`vite-plugin-singlefile`).
- Original procedural train engine architecture based on *The Golden Line* by Prasenjit Nayak.
