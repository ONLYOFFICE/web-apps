"""Isolated stock DocumentServer fixture for the browser tests. Requires Podman."""
import contextlib
import shutil
import subprocess
import time
import uuid
from pathlib import Path
from urllib.error import URLError
from urllib.request import urlopen

from docx import Document
from docx.shared import Pt
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from openpyxl import Workbook

IMAGE = 'docker.io/onlyoffice/documentserver@sha256:bff1a9fd46f2b79ada776fd0447c3fccf66cbf44c1996ec9316efa8ac4ee3fd5'
ROOT = Path(__file__).resolve().parents[2]


def fixtures(directory):
    shutil.copyfile(Path(__file__).with_name('fixture.html'), directory / 'index.html')
    book = Workbook()
    ws = book.active
    ws.title = 'Budget'
    ws.append(['Department', 'Amount'])
    ws.append(['Supplies', 12.345])
    ws.append(['Shipping', 0.325])
    ws['B2'].number_format = '$0.00'
    ws['B3'].number_format = '0.00%'
    book.save(directory / 'Budget.xlsx')
    ws.protection.sheet = True
    book.save(directory / 'Protected.xlsx')
    doc = Document()
    p = doc.add_paragraph('Workshop ')
    p.add_run('notes').bold = True
    p.paragraph_format.space_after = Pt(0)
    p.paragraph_format.keep_together = False
    row = doc.add_table(rows=1, cols=2).rows[0]
    row.cells[0].text = 'Item'
    row.cells[1].text = 'Quantity'
    doc.save(directory / 'Notes.docx')
    lock = OxmlElement('w:documentProtection')
    lock.set(qn('w:edit'), 'readOnly')
    lock.set(qn('w:enforcement'), '1')
    doc.settings.element.append(lock)
    doc.save(directory / 'Protected.docx')


@contextlib.contextmanager
def server(directory):
    directory.mkdir(parents=True, exist_ok=True)
    www = directory / 'www'
    www.mkdir(exist_ok=True)
    fixtures(www)
    conf = directory / 'locations.conf'
    conf.write_text("""location /command-search-test/ { alias /var/www/onlyoffice/documentserver/command-search-test/; }
location = /command-search-test/callback { default_type application/json; return 200 '{"error":0}'; }
""")
    name = 'command-search-' + uuid.uuid4().hex[:12]
    prefix = '/var/www/onlyoffice/documentserver'
    mounts = [(www, prefix + '/command-search-test'), (conf, '/etc/nginx/includes/ds-command-search.conf')]
    for ed in ('documenteditor', 'spreadsheeteditor'):
        apps = ROOT / 'deploy/web-apps/apps' / ed
        assert (apps / 'main/code.js').is_file(), 'Build both desktop editors first'
        mounts.append((apps, f'{prefix}/web-apps/apps/{ed}'))
    common = ROOT / 'deploy/web-apps/apps/common/main/lib'
    for module in ('component/CommandItems.js', 'component/CommandSearch.js',
                   'view/CommandSearchDialog.js', 'controller/CommandSearch.js'):
        mounts.append((common / module, f'{prefix}/web-apps/apps/common/main/lib/{module}'))
    args = ['podman', 'run', '-d', '--name', name, '--cpus=4', '--memory=8g', '--shm-size=1g',
            '-p', '127.0.0.1::80', '-e', 'JWT_ENABLED=false', '-e', 'ALLOW_PRIVATE_IP_ADDRESS=true']
    for source, destination in mounts:
        args.extend(['-v', f'{source.resolve()}:{destination}:ro'])
    subprocess.run([*args, IMAGE], check=True, stdout=subprocess.DEVNULL)
    try:
        port = subprocess.check_output(['podman', 'port', name, '80/tcp'], text=True).strip().split(':')[-1]
        for _ in range(180):
            try:
                with urlopen(f'http://127.0.0.1:{port}/healthcheck', timeout=2) as response:
                    if response.read() == b'true':
                        break
            except (OSError, URLError):
                pass
            time.sleep(1)
        else:
            raise RuntimeError('DocumentServer did not become healthy')
        yield port, name
    finally:
        subprocess.run(['podman', 'rm', '-f', '--volumes', name], check=True, stdout=subprocess.DEVNULL)
