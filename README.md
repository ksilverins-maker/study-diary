# 공부 인증 다이어리

친구들과 매일 기상 시간·계획·공부 시간을 인증하고 벌금을 관리하는 웹 앱이에요.

## 처음 한 번만: Firebase 준비

1. https://console.firebase.google.com 에서 **프로젝트 추가** (이름 예: study-diary, 애널리틱스는 꺼도 돼요).
2. **빌드 → Authentication → 시작하기 → 로그인 방법 → 이메일/비밀번호 사용 설정**.
3. **빌드 → Firestore Database → 데이터베이스 만들기** → 위치 `asia-northeast3 (서울)` → **프로덕션 모드**.
4. Firestore의 **규칙** 탭에 이 저장소의 `firestore.rules` 내용을 그대로 붙여 넣고 **게시**.
5. 프로젝트 설정(톱니바퀴) → **내 앱 → 웹(</>)** 앱 추가 → 나오는 `firebaseConfig`의 값을 `config.js`에 넣기.
6. **Authentication → 설정 → 승인된 도메인**에 `ksilverins-maker.github.io` 추가.

`config.js`의 값은 공개돼도 괜찮은 값이에요. 기록 보호는 `firestore.rules`가 해요.

## 사이트 공개 (GitHub Pages)

저장소 **Settings → Pages → Branch: `main` / `(root)` → Save**.
잠시 뒤 `https://ksilverins-maker.github.io/study-diary/` 에서 열려요.
(무료 계정은 저장소가 Public이어야 Pages를 쓸 수 있어요.)

## 코드를 고친 뒤

```bash
npm install
node build.mjs   # src/ → app.js
```
`src/style.css`를 고쳤다면 루트의 `style.css`에도 복사해 주세요.
