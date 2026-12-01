# Command search in the desktop web editors

Press **Alt+/** or choose **File → Search commands…** in a document or spreadsheet. Type words from a menu label or tooltip. Each word can be a prefix. Use the arrow keys and Enter to run the selected command, or Escape to return to the editor. A disabled result shows why it cannot run. Search yields to native dialogs, IME composition, AltGraph and in-progress cell edits.

### Commands

The English reference document exposes 34 entries and the spreadsheet exposes 23. Menus and lock state depend on the selection and permissions. The paragraph spacing labels change between Add and Remove. Number precision uses the spreadsheet toolbar handler, including its behavior on mixed formats. Spreadsheet toggle state on a range describes the active cell.

| Surface | Searchable commands |
| --- | --- |
| Both toolbars | Undo, redo, grow and shrink font, bold, italic, underline, strikethrough |
| Word toolbar | Superscript, subscript, clear style, insert blank page, horizontal line, spacing before and after a paragraph |
| Word context menus | Keep lines together, page break before, advanced paragraph and table settings, distribute rows or columns, select/insert/delete table cells, rows and columns, select or delete a table, insert several rows/columns |
| Spreadsheet toolbar | Increase and decrease decimal places, percent/comma/accounting styles, wrap text, add link |
| Spreadsheet context menus | Insert or delete rows and columns, insert or delete cells with a shift |

Providers register specific controls and use their current widget handlers and locks. Search does not enumerate document text, installed plugins or dynamic gallery contents. The feature covers the desktop web Word and spreadsheet editors. Existing translated widget captions and hints are searchable. The new interface strings have English defaults and entries in the editors’ English locale files.

### Reproduce

Use the upstream desktop Grunt build from a checkout with the matching `sdkjs` release alongside `web-apps`. Grunt inlines its `common/device_scale.js` into the editor pages. The reference container is Community 10.0.0-169. The matching SDK tag is `v10.0.0.169`.

```sh
cd build
npm ci
PRODUCT_VERSION=10.0.0 BUILD_NUMBER=169 ./node_modules/.bin/grunt \
  init-build-common deploy-apps-common \
  init-build-documenteditor deploy-app-main \
  init-build-spreadsheeteditor deploy-app-main
cd ..
python3 -m venv /tmp/command-search-venv
. /tmp/command-search-venv/bin/activate
python -m pip install -r test/command-search/requirements.txt
python -m playwright install chromium firefox
python test/command-search/unit.py
python test/command-search/stock.py --output /tmp/command-search-results --screenshots
```

The unit command serves `test/unit-tests/common/command-search.html` on loopback and runs its Mocha/RequireJS tests in Chromium and Firefox. The existing common unit index uses a checkout-specific path and an AMD Chai configuration. The command above runs the dedicated page.

The stock command needs Podman, the matching Community image pinned by digest in `server.py`, browser system libraries and enough memory for DocumentServer (container limit 8 GiB). Use a new output directory. The harness creates synthetic files, mounts the built editor directories and four common JavaScript modules, and publishes a random loopback port. Both browsers map `palette.test` to loopback and verify that the editor runs in a non-secure context. The container and its volumes are removed on exit.

The tests click the stock editor, invoke the actual shortcut and File menu, and check keyboard focus and selection. They compare exported mixed-format cells after palette and real toolbar actions, use the actual row-header context menu, inspect native DOCX paragraph, horizontal rule and table elements, and exercise undo/redo, viewer and protection modes, permission and selection changes, host teardown, cell editing and French captions. The output contains a JSON receipt and, with `--screenshots`, synthetic demo frames.
