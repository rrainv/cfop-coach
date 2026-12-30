"""The line about tips: nothing without an address, and never anything but a plain https link."""
from tests.test_player import node, pytestmark  # noqa: F401  (needs node)


def test_shown_only_for_a_real_address():
    urls = ["", "http://ko-fi.com/x", "javascript:alert(1)", 'https://a.com/"onclick=x', "https://ko-fi.com/someone"]
    got = node("const S = await import(web + '/support.js'); console.log(JSON.stringify(data.map(u => S.supportHtml(u)))); process.exit(0)", urls)
    assert got[:4] == [""] * 4 and 'href="https://ko-fi.com/someone"' in got[4]


def test_the_page_of_the_app_is_a_real_address():
    link, html = node("const S = await import(web + '/support.js'); console.log(JSON.stringify([S.SUPPORT, S.supportHtml()])); process.exit(0)", None)
    assert link == "https://ko-fi.com/rainvv" and f'href="{link}"' in html
