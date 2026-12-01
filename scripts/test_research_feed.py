#!/usr/bin/env python3
"""Build a temporary source tree to test RSS eligibility, escaping and links."""

import shutil
import subprocess
import tempfile
import threading
import urllib.request
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

import feedparser
from pathlib import Path

from check_research_feed import ROOT, check


def main():
    with tempfile.TemporaryDirectory(prefix='marin-rss-test-') as temporary:
        source = Path(temporary) / 'source'
        source.mkdir()
        for name in ('_config.yml', '_includes', '_layouts', 'research-notes', '_research_notes'):
            origin = ROOT / name
            if origin.is_dir():
                shutil.copytree(origin, source / name)
            else:
                shutil.copy(origin, source / name)
        notes = source / '_research_notes'
        fixtures = {
            'rss-punctuation': ('2020-01-01', '', 'A <em>measured</em> & “quoted” result', 'A <strong>bold</strong> result & a <span>scope</span> < 2×.'),
            'rss-backdated': ('2000-01-01', '', 'A newly published old result', 'A backdated public note.'),
            'rss-future': ('2099-01-01', '', 'FUTURE SECRET', 'Not public yet.'),
            'rss-draft': ('2020-01-01', 'draft: true', 'DRAFT SECRET', 'Not public yet.'),
            'rss-unpublished': ('2020-01-01', 'published: false', 'UNPUBLISHED SECRET', 'Not public yet.'),
        }
        for slug, (date, extra, title, description) in fixtures.items():
            (notes / (slug + '.md')).write_text(f'---\ntitle: \'{title}\'\ndate: {date}\ndescription: \'{description}\'\n{extra}\n---\n\nPublic body.\n')
        destination = Path(temporary) / 'site'
        subprocess.run(['bundle', 'exec', 'jekyll', 'build', '--source', str(source), '--destination', str(destination), '--future', '--unpublished'], cwd=ROOT, check=True)
        items = check(destination)
        by_slug = {item.findtext('link').strip('/').rsplit('/', 1)[-1]: item for item in items}
        assert 'rss-future' not in by_slug and 'rss-draft' not in by_slug and 'rss-unpublished' not in by_slug
        assert 'rss-backdated' in by_slug
        special = by_slug['rss-punctuation']
        assert special.findtext('title') == 'A <em>measured</em> & “quoted” result'
        assert special.findtext('description') == 'A bold result & a scope < 2×.'
        assert not special.find('description').findall('*')
        # Exercise the generated artifact as a feed reader would, with real HTTP.
        handler = partial(SimpleHTTPRequestHandler, directory=str(destination))
        with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server:
            worker = threading.Thread(target=server.serve_forever, daemon=True)
            worker.start()
            origin = f'http://127.0.0.1:{server.server_port}'
            opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
            try:
                with opener.open(origin + '/research-notes/feed.xml', timeout=5) as response:
                    assert response.status == 200
                    parsed = feedparser.parse(response.read())
                    assert not parsed.bozo and len(parsed.entries) == len(items)
                for item in items:
                    with opener.open(origin + urlsplit(item.findtext('link')).path, timeout=5) as response:
                        assert response.status == 200
            finally:
                server.shutdown()
                worker.join()
        print('PASS: real Jekyll fixture build excludes drafts/future/unpublished; includes backdated note; XML markup, ampersands and Unicode round-trip; machine reader and every linked article return HTTP 200')


if __name__ == '__main__':
    main()
