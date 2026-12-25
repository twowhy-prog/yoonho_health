"""네이버 캘린더의 CalDAV 주소(NAVER_CAL_URL)를 찾습니다. 본인 PC에서 1회 실행합니다.

    python find_naver_calendar.py
"""
import base64
import getpass
import urllib.request
import xml.etree.ElementTree as ET
from urllib.parse import urljoin

BASE = "https://caldav.calendar.naver.com/"
NS = {"d": "DAV:", "c": "urn:ietf:params:xml:ns:caldav"}


def propfind(url, auth, props, depth="0"):
    body = (
        '<d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav">'
        f"<d:prop>{props}</d:prop></d:propfind>"
    )
    req = urllib.request.Request(
        url,
        data=body.encode(),
        method="PROPFIND",
        headers={"Authorization": auth, "Depth": depth, "Content-Type": "application/xml; charset=utf-8"},
    )
    with urllib.request.urlopen(req, timeout=30) as res:
        return res.geturl(), ET.fromstring(res.read())


def find_calendars(base, auth):
    url, root = propfind(base, auth, "<d:current-user-principal/>")
    principal = urljoin(url, root.findtext(".//d:current-user-principal/d:href", namespaces=NS))
    url, root = propfind(principal, auth, "<c:calendar-home-set/>")
    home = urljoin(url, root.findtext(".//c:calendar-home-set/d:href", namespaces=NS))
    url, root = propfind(home, auth, "<d:displayname/><d:resourcetype/>", depth="1")
    for item in root.findall("d:response", NS):
        if item.find(".//d:resourcetype/c:calendar", NS) is not None:
            name = item.findtext(".//d:displayname", default="(이름 없음)", namespaces=NS)
            yield name, urljoin(url, item.findtext("d:href", namespaces=NS))


if __name__ == "__main__":
    user = input("네이버 아이디: ").strip()
    password = getpass.getpass("애플리케이션 비밀번호(화면에 표시되지 않음): ").strip()
    auth = "Basic " + base64.b64encode(f"{user}:{password}".encode()).decode()
    for name, url in find_calendars(BASE, auth):
        print(f"\n[{name}]\n{url}")
