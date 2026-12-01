"""Run the command-search Mocha page in both browsers from a loopback server."""
import functools
import json
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import sync_playwright


def main():
    root = Path(__file__).resolve().parents[2]
    handler = functools.partial(SimpleHTTPRequestHandler, directory=str(root))
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server, sync_playwright() as p:
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            for name in ('chromium', 'firefox'):
                browser = getattr(p, name).launch()
                try:
                    page = browser.new_page()
                    errors = []
                    page.on('pageerror', lambda error: errors.append(str(error)))
                    page.goto(f'http://127.0.0.1:{server.server_port}/test/unit-tests/common/command-search.html')
                    page.wait_for_function('document.body.dataset.failures !== undefined')
                    failures = page.locator('body').get_attribute('data-failures')
                    assert failures == '0' and not errors, (page.locator('#mocha').inner_text(), errors)
                    print(json.dumps(dict(browser=name, version=browser.version,
                                          passes=page.locator('#mocha .test.pass').count(), failures=int(failures))))
                finally:
                    browser.close()
        finally:
            server.shutdown()
            thread.join()


if __name__ == '__main__':
    main()
