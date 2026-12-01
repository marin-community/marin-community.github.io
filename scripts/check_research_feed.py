#!/usr/bin/env python3
"""Validate generated RSS against the published archive and article pages."""

import argparse
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path
from urllib.parse import urlsplit
import xml.etree.ElementTree as ET

from bs4 import BeautifulSoup
import feedparser

ROOT = Path(__file__).resolve().parents[1]
CANONICAL = 'https://marin.community'


def check(site):
    raw = (site / 'research-notes/feed.xml').read_bytes()
    root = ET.fromstring(raw)
    assert root.tag == 'rss' and root.get('version') == '2.0'
    channel = root.find('channel')
    assert channel.findtext('link') == CANONICAL + '/research-notes/'
    atom = channel.find('{http://www.w3.org/2005/Atom}link')
    assert atom.get('href') == CANONICAL + '/research-notes/feed.xml'
    archive = BeautifulSoup((site / 'research-notes/index.html').read_text(), 'html.parser')
    public_urls = [CANONICAL + a['href'] for a in archive.select('.research-notes-index li h3 a')]
    items = channel.findall('item')
    urls = [item.findtext('link') for item in items]
    assert urls == public_urls, (urls, public_urls)
    guids = [item.findtext('guid') for item in items]
    assert guids == urls and len(set(guids)) == len(guids)
    assert all(item.find('guid').get('isPermaLink') == 'true' for item in items)
    dates = [parsedate_to_datetime(item.findtext('pubDate')) for item in items]
    assert dates == sorted(dates, reverse=True)
    assert all(date <= datetime.now(timezone.utc) for date in dates)
    parsed = feedparser.parse(raw)
    assert not parsed.bozo, parsed.get('bozo_exception')
    assert len(parsed.entries) == len(items)
    assert [entry.id for entry in parsed.entries] == urls
    for item in items:
        url = item.findtext('link')
        split = urlsplit(url)
        assert split.scheme == 'https' and split.netloc == 'marin.community'
        assert not split.query and not split.fragment
        page = BeautifulSoup((site / split.path.strip('/') / 'index.html').read_text(), 'html.parser')
        assert page.select_one('link[rel="canonical"]')['href'] == url
        assert page.select_one('h1').get_text() == item.findtext('title')
        alternate = page.select_one('link[rel="alternate"][type="application/rss+xml"]')
        assert alternate['href'] == CANONICAL + '/research-notes/feed.xml'
    assert archive.select_one('a[href="/research-notes/feed.xml"]')
    assert archive.select_one('link[rel="alternate"][type="application/rss+xml"]')
    return items


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--site', type=Path, default=ROOT / '_site')
    args = parser.parse_args()
    items = check(args.site)
    print(f'PASS: {len(items)} RSS items match public archive order, GUIDs, dates, pages, canonicals and discovery links; feedparser accepts XML')


if __name__ == '__main__':
    main()
