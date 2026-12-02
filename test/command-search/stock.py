"""Exercise the built web-apps in stock Community DocumentServer using synthetic files."""
import argparse
import io
import json
import subprocess
import tempfile
import uuid
from pathlib import Path
from urllib.parse import urlencode, urlsplit

from docx import Document
from openpyxl import load_workbook
from playwright.sync_api import expect, sync_playwright

from server import IMAGE, server


class Session:
    def __init__(self, browser, port, file, mode='edit', lang='en'):
        self.ctx = browser.new_context(viewport={'width': 1024, 'height': 730}, service_workers='block')
        self.page = self.ctx.new_page()
        self.page.set_default_timeout(7000)
        self.errors = []
        self.page.on('pageerror', lambda error: self.errors.append(str(error)))
        query = urlencode(dict(file=file, key=uuid.uuid4().hex, mode=mode, lang=lang))
        self.page.goto(f'http://palette.test:{port}/command-search-test/index.html?{query}')
        self.page.wait_for_function('window.ready || window.errors.length', timeout=90000)
        assert self.page.evaluate('errors') == []
        self.frame = next(f for f in self.page.frames if 'editor/main/' in f.url)
        self.f = self.frame
        self.dialog = self.f.locator('.command-search-dialog')
        self.input = self.dialog.get_by_role('combobox')
        assert self.f.evaluate('!isSecureContext && typeof crypto.randomUUID === "undefined"')
        self.app = 'DE' if file.endswith('.docx') else 'SSE'
        self.ext = file.split('.')[-1]
        self.f.wait_for_function(f"!!{self.app}.getController('Main').commandSearch")
        self.f.locator('#editor_sdk').click(position={'x': 220, 'y': 150})
        self.page.keyboard.press('Control+Home')
        if mode == 'edit' and file in ('Notes.docx', 'Budget.xlsx'):
            expect(self.f.locator('#area_id')).to_be_focused()

    def open(self):
        self.page.keyboard.press('Alt+/')
        expect(self.input).to_be_focused()
        expect(self.dialog).to_have_css('width', '460px')

    def find(self, text, id):
        self.input.fill(text)
        result = self.dialog.locator(f'[data-command="{id}"]')
        expect(result).to_be_visible()
        return result

    def run(self, text, id):
        self.open()
        row = self.find(text, id)
        expect(row).to_have_attribute('aria-disabled', 'false')
        for _ in range(self.dialog.get_by_role('option').count()):
            if row.get_attribute('aria-selected') == 'true':
                break
            self.input.press('ArrowDown')
        expect(row).to_have_attribute('aria-selected', 'true')
        self.input.press('Enter')
        expect(self.dialog).not_to_be_visible()

    def select(self, ref):
        self.f.evaluate('ref => Asc.editor.asc_findCell(ref)', ref)

    def export(self):
        self.page.evaluate('ext => {files.length=0; editor.downloadAs(ext)}', self.ext)
        self.page.wait_for_function('files.length || errors.length', timeout=45000)
        assert self.page.evaluate('errors') == []
        # Resolve the stock signed download path through the loopback-only listener.
        url = urlsplit(self.page.evaluate('files[0]'))
        response = self.ctx.request.get(f'http://127.0.0.1:{url.port}{url.path}?{url.query}')
        assert response.ok, response.status
        return io.BytesIO(response.body())

    def close(self):
        self.ctx.close()
        assert not self.errors, self.errors


def launch(playwright, name):
    if name == 'chromium':
        return playwright.chromium.launch(args=['--host-resolver-rules=MAP palette.test 127.0.0.1', '--no-proxy-server'])
    return playwright.firefox.launch(firefox_user_prefs={'network.dns.localDomains': 'palette.test', 'network.proxy.type': 0})

def file_menu(session):
    session.f.locator('[data-layout-name=toolbar-file]').first.click()
    session.f.locator('#fm-btn-command-search').click()
    expect(session.input).to_be_focused()
    session.input.press('Escape')


def capture(session, directory, frame):
    if directory:
        session.page.screenshot(path=directory / (frame + '.png'), animations='disabled')


def word(browser, port, demo):
    s = Session(browser, port, 'Notes.docx')
    try:
        assert s.f.evaluate("DE.getController('Toolbar').toolbar.isCompactView")
        file_menu(s)
        s.page.keyboard.press('Control+Home')
        s.page.keyboard.press('Shift+End')
        s.open()
        expect(s.find('bold', 'bold')).to_contain_text('Mixed')
        s.input.press('Escape')
        s.page.keyboard.press('Home')
        s.open()
        assert s.dialog.get_by_role('option').count() == 34
        s.find('add sp after', 'add-space-after')
        s.input.press('Enter')
        assert s.f.evaluate('Asc.editor.asc_haveSpaceAfterParagraph()')
        s.page.keyboard.type('Q4 ')
        s.run('keep lines', 'keep-lines')
        doc = Document(s.export())
        assert doc.paragraphs[0].text == 'Q4 Workshop notes'
        assert doc.paragraphs[0].paragraph_format.keep_together is True
        # Removing the direct zero inherits the document's nonzero paragraph spacing.
        assert doc.paragraphs[0].paragraph_format.space_after is None
        s.open()
        row = s.find('keep lines', 'keep-lines')
        expect(row).to_contain_text('On')
        s.input.press('Escape')
        capture(s, demo, 'word-1')
        s.open()
        capture(s, demo, 'word-2')
        s.find('horizontal line', 'horizontal-line')
        capture(s, demo, 'word-3')
        s.input.press('Enter')
        assert 'o:hr="t"' in Document(s.export())._element.xml
        capture(s, demo, 'word-4')
        s.run('undo', 'undo')
        assert 'o:hr="t"' not in Document(s.export())._element.xml
        s.run('redo', 'redo')
        assert 'o:hr="t"' in Document(s.export())._element.xml
        s.page.keyboard.press('Control+End')
        s.page.keyboard.press('ArrowUp')
        s.run('insert row above', 'table-insert-2')
        assert len(Document(s.export()).tables[0].rows) == 2
        s.page.keyboard.press('Control+Home')
        s.run('paragraph advanced', 'paragraph-settings')
        expect(s.f.locator('.asc-window:visible').first).to_contain_text('Paragraph')
        s.page.keyboard.press('Alt+/')
        expect(s.dialog).not_to_be_visible()
        s.page.keyboard.press('Escape')
        # Replacing the document selection while a result is highlighted invalidates Enter.
        s.open()
        s.find('horizontal', 'horizontal-line')
        s.f.evaluate('Asc.editor.asc_EditSelectAll()')
        s.input.press('Enter')
        exported = Document(s.export())
        rules = exported._element.xml.count('o:hr="t"')
        assert rules == 1
        return dict(paragraph=doc.paragraphs[0].text, keepLines=doc.paragraphs[0].paragraph_format.keep_together,
                    horizontalRules=rules, tableRows=len(exported.tables[0].rows))
    finally:
        s.close()


def rows(session):
    return [row[0] for row in load_workbook(session.export()).active.values]


def formats(session, refs):
    ws = load_workbook(session.export()).active
    return [(ws[ref].value, ws[ref].number_format) for ref in refs]


def sheet(browser, port, demo):
    s = Session(browser, port, 'Budget.xlsx')
    try:
        assert s.f.evaluate("SSE.getController('Toolbar').toolbar.isCompactView")
        file_menu(s)
        s.select('2:3')
        assert s.f.evaluate('Asc.editor.asc_getCellInfo().asc_getSelectionType() === Asc.c_oAscSelectionType.RangeRow')
        capture(s, demo, 'sheet-1')
        s.open()
        capture(s, demo, 'sheet-2')
        s.find('insert rows above', 'insert-rows')
        capture(s, demo, 'sheet-3')
        s.input.press('Enter')
        moved = ['Department', None, None, 'Supplies', 'Shipping']
        assert rows(s) == moved
        capture(s, demo, 'sheet-4')
        s.run('undo', 'undo')
        assert rows(s) == ['Department', 'Supplies', 'Shipping']
        s.run('redo', 'redo')
        assert rows(s) == moved
        s.select('B4:B5')
        s.open()
        expect(s.find('bold', 'bold')).to_contain_text('active cell')
        s.input.press('Escape')
        s.run('dec dec', 'decrease-decimal')
        palette = formats(s, ['B4', 'B5'])
        s.run('undo', 'undo')
        original = formats(s, ['B4', 'B5'])
        assert original[0][1] != original[1][1] and palette != original
        # Compare the exact exported result of clicking the stock toolbar on the same selection.
        s.page.set_viewport_size({'width': 1550, 'height': 830})
        s.f.get_by_text('Home', exact=True).filter(visible=True).first.dblclick()
        s.f.locator('#id-toolbar-btn-decdecimal').click()
        toolbar = formats(s, ['B4', 'B5'])
        assert toolbar == palette
        # The actual row-header menu still prepares and dispatches its leaf.
        s.select('2:3')
        s.page.keyboard.press('Shift+F10')
        item = s.f.get_by_text('Insert row above', exact=True).filter(visible=True)
        expect(item).to_be_visible()
        item.click()
        assert rows(s) == ['Department', None, None, None, None, 'Supplies', 'Shipping']
        s.select('C2')
        s.open()
        s.find('insert row above', 'insert-rows')
        s.select('C3')
        s.input.press('Enter')
        expect(s.dialog).not_to_be_visible()
        assert rows(s).index('Supplies') == 5
        # First typed character after Escape starts a new cell edit.
        s.open()
        s.input.press('Escape')
        s.page.keyboard.type('draft')
        assert s.f.evaluate('Asc.editor.isCellEdited')
        s.page.keyboard.press('Alt+/')
        expect(s.dialog).not_to_be_visible()
        s.page.keyboard.press('Enter')
        assert load_workbook(s.export()).active['C3'].value == 'draft'
        return dict(afterInsert=moved, originalFormats=original, paletteFormats=palette, toolbarFormats=toolbar)
    finally:
        s.close()


def unavailable(browser, port):
    for file, mode, query, id in [
        ('Notes.docx', 'view', 'bold', 'bold'),
        ('Budget.xlsx', 'view', 'dec dec', 'decrease-decimal'),
        ('Protected.docx', 'edit', 'bold', 'bold'),
        ('Protected.xlsx', 'edit', 'dec dec', 'decrease-decimal'),
    ]:
        s = Session(browser, port, file, mode)
        try:
            s.open()
            row = s.find(query, id)
            expect(row).to_have_attribute('aria-disabled', 'true')
            s.input.press('Enter')
            expect(s.input).to_be_focused()
            s.input.press('Escape')
            if file == 'Protected.xlsx':
                s.select('2:3')
                s.open()
                expect(s.find('insert row', 'insert-rows')).to_have_attribute('aria-disabled', 'true')
                s.input.press('Escape')
        finally:
            s.close()


def transitions(browser, port):
    s = Session(browser, port, 'Budget.xlsx', lang='fr')
    try:
        s.open()
        expect(s.input).to_have_attribute('placeholder', 'Search commands')
        first = s.input.get_attribute('aria-activedescendant')
        s.input.press('ArrowDown')
        assert s.input.get_attribute('aria-activedescendant') != first
        s.input.press('ArrowUp')
        assert s.input.get_attribute('aria-activedescendant') == first
        expect(s.find('reduire dec', 'decrease-decimal')).to_contain_text('Réduire les décimales')
        s.input.fill('ins lig')
        expect(s.dialog.locator('[data-command="insert-rows"]')).to_contain_text('Insérer une ligne au-dessus')
        s.f.evaluate("SSE.getController('Main').disableEditing(true, 'reconnect')")
        s.input.press('Enter')
        s.f.evaluate("SSE.getController('Main').disableEditing(false, 'reconnect')")
        assert rows(s) == ['Department', 'Supplies', 'Shipping']
        s.select('C2')
        s.f.evaluate("SSE.getController('Main').onLongActionBegin(Asc.c_oAscAsyncActionType.BlockInteraction, Asc.c_oAscAsyncAction.LoadDocumentFonts)")
        s.page.keyboard.press('Alt+/')
        expect(s.dialog).not_to_be_visible()
        s.f.evaluate("SSE.getController('Main').onLongActionEnd(Asc.c_oAscAsyncActionType.BlockInteraction, Asc.c_oAscAsyncAction.LoadDocumentFonts)")
        s.open()
        # Hold the old result across teardown; a queued activation must do nothing.
        s.f.evaluate("""() => {
            const main = SSE.getController('Main');
            window.oldResult = document.querySelector('[data-command="insert-rows"]');
            main.commandSearch.dispose();
            main.commandSearch = null;
            oldResult.click();
        }""")
        expect(s.dialog).to_have_count(0)
        s.page.keyboard.type('live')
        s.page.keyboard.press('Enter')
        assert load_workbook(s.export()).active['C2'].value == 'live'
        s.f.evaluate("SSE.getController('Main').onDocumentContentReady()")
        expect(s.dialog).to_have_count(1)
        s.open()
        s.input.press('Escape')
        assert rows(s) == ['Department', 'Supplies', 'Shipping']
    finally:
        s.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', required=True, type=Path, help='New directory for receipt and optional screenshots')
    parser.add_argument('--screenshots', action='store_true')
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=False)
    report = dict(image=IMAGE, browsers={})
    with tempfile.TemporaryDirectory() as tmp, server(Path(tmp)) as (port, name), sync_playwright() as p:
        report['package'] = subprocess.check_output(['podman', 'exec', name, 'dpkg-query', '-W',
                                                      'onlyoffice-documentserver'], text=True).strip()
        for name in ('chromium', 'firefox'):
            browser = launch(p, name)
            try:
                passed, exports = [], {}
                for test in (word, sheet, unavailable, transitions):
                    if test in (word, sheet):
                        exports[test.__name__] = test(browser, port, args.output if args.screenshots and name == 'chromium' else None)
                    else:
                        test(browser, port)
                    passed.append(test.__name__)
                    print(name, test.__name__, 'passed', flush=True)
                report['browsers'][name] = dict(version=browser.version, passed=passed, exports=exports, pageErrors=[])
            finally:
                browser.close()
    (args.output / 'stock.json').write_text(json.dumps(report, indent=2) + '\n')


if __name__ == '__main__':
    main()
