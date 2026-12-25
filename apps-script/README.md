# 가족 일정 → 네이버 캘린더 연동

Apps Script 웹앱의 일정을 네이버 캘린더에 5분마다 반영합니다(앱 → 네이버 단방향).

## 설정

1. 네이버 내정보 → 보안설정에서 2단계 인증을 켜고 **애플리케이션 비밀번호**를 발급합니다.
2. PC에서 `python find_naver_calendar.py` 를 실행해 넣을 캘린더의 주소를 확인합니다.
3. Apps Script 편집기에서 파일 추가(+) → 스크립트 → 이름 `NaverSync` → `NaverSync.gs` 내용을 붙여넣습니다.
4. 프로젝트 설정 → 스크립트 속성에 `NAVER_ID`, `NAVER_APP_PW`, `NAVER_CAL_URL` 을 입력합니다.
5. 편집기에서 `setupNaverSync` 를 선택해 실행하고 권한을 승인합니다.

## 참고

- 네이버에서 직접 고치거나 입력한 일정은 앱에 반영되지 않습니다.
- 실패하면 Apps Script "실행" 기록에 남습니다.
- 해제: 트리거 메뉴에서 `syncNaver` 트리거를 삭제합니다.
