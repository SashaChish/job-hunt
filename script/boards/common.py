"""What the readers of the boards share: asking a board for a page, the shape of a role, and reading the dates and the
embedded data of a page."""
import datetime
import gzip
import http.client
import json
import re
import socket
import sys
import time
import urllib.error
import urllib.request
import zlib
from email.utils import parsedate_to_datetime

import matching
import vocab

REQUEST_TIMEOUT_SECONDS = 120
REQUEST_RETRIES = 3
RETRY_PAUSE_SECONDS = 5
# The longest a "too many requests" answer is waited for, whatever its Retry-After asks.
MAX_RETRY_AFTER_SECONDS = 60
REQUEST_PAUSE_SECONDS = 1
USER_AGENT = "job-shortlist/1.0"
# socket.timeout is TimeoutError only from Python 3.10 on.
CONNECTION_ERRORS = (urllib.error.URLError, TimeoutError, socket.timeout, http.client.HTTPException, ConnectionError)
TOO_MANY_REQUESTS = 429
ROW_ERRORS = (KeyError, TypeError, ValueError, AttributeError, IndexError)
DATE_PREFIX = re.compile(r"\d{4}-\d{2}-\d{2}")
NEXT_DATA_PATTERN = re.compile(r'<script[^>]+id="__NEXT_DATA__"[^>]*>(.*?)</script>', re.S)


def board_settings(config, key, constants):
    """A board's settings: what the owner set, over the constants its reader is built around."""
    return dict(constants, **config.get(key, {}))


def fetch_text_once(url):
    request = urllib.request.Request(
        url,
        headers={"Accept-Encoding": "gzip, deflate", "User-Agent": USER_AGENT},
    )
    with urllib.request.urlopen(request, timeout=REQUEST_TIMEOUT_SECONDS) as response:
        body = response.read()
        encoding = response.headers.get("Content-Encoding", "")
    if encoding == "gzip":
        body = gzip.decompress(body)
    elif encoding == "deflate":
        body = zlib.decompress(body)
    return body.decode("utf-8")


def retry_after_seconds(value):
    """The seconds a Retry-After header asks to wait, given in seconds or as a date, or None when it says neither."""
    value = (value or "").strip()
    if value.isdecimal():
        return int(value)
    try:
        moment = parsedate_to_datetime(value)
    except (TypeError, ValueError, IndexError):
        return None
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=datetime.timezone.utc)
    return max(0, (moment - datetime.datetime.now(datetime.timezone.utc)).total_seconds())


def retry_pause(error, retry):
    """How long to wait before asking again: what a "too many requests" answer asks for in Retry-After, at most
    MAX_RETRY_AFTER_SECONDS, and otherwise a pause that grows with each retry."""
    if isinstance(error, urllib.error.HTTPError) and error.code == TOO_MANY_REQUESTS and error.headers is not None:
        asked = retry_after_seconds(error.headers.get("Retry-After"))
        if asked is not None:
            return min(asked, MAX_RETRY_AFTER_SECONDS)
    return RETRY_PAUSE_SECONDS * (retry + 1)


def fetch_text(url):
    """Fetch a URL as text, retrying when the connection stalls or is cut off part-way."""
    for retry in range(REQUEST_RETRIES + 1):
        try:
            return fetch_text_once(url)
        except CONNECTION_ERRORS as error:
            # A "not found" or "forbidden" answer is final, retrying it only delays the report; "too many requests" is not.
            is_final_answer = isinstance(error, urllib.error.HTTPError) and error.code < 500 and error.code != TOO_MANY_REQUESTS
            if retry == REQUEST_RETRIES or is_final_answer:
                raise
            print(
                f"Connection problem ({type(error).__name__}), retry {retry + 1} of {REQUEST_RETRIES}: {url}",
                file=sys.stderr,
                flush=True,
            )
            time.sleep(retry_pause(error, retry))


def fetch_json(url):
    return json.loads(fetch_text(url))


def text_values(values):
    """The texts of a list that say something: a missing, empty or non-text value is left out, so the report holds
    lists of strings only."""
    return [value for value in values or [] if isinstance(value, str) and value.strip()]


def required_text(value, name):
    """A text a role cannot be shown without. A listing that lacks it is malformed, and rows_to_roles counts it so."""
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"the listing has no {name}")
    return value


def build_role(
    source, source_id, listing_id, title, company, work_mode, cities, seniorities, salary_from, salary_text, url, detail_ref, musts
):
    """A listing in the shared role shape, with the types the report of a run must have: a listing without an id, a
    title, a company or a link is malformed, and a list keeps only its texts."""
    if listing_id is None or not str(listing_id).strip():
        raise ValueError("the listing has no id")
    title, company, url = required_text(title, "title"), required_text(company, "company"), required_text(url, "link")
    return {
        "source": source,
        "id": f"{source_id}:{listing_id}",
        "role_key": f"{source_id}:{company}|{title}",
        "title": title,
        "company": company,
        "work_mode": work_mode,
        "cities": text_values(cities),
        "seniorities": text_values(seniorities),
        "levels": set(),
        "salary_from": salary_from,
        "contracts": text_values([salary_text]),
        "url": url,
        "detail_ref": detail_ref,
        "musts": text_values(musts),
        "matched": [],
        "missing": [],
        "is_polish": False,
        "notes": [],
        "closes_on": None,
        "identity": matching.role_identity(company, title),
    }


def rows_to_roles(rows, to_role):
    """Convert listings one by one, so one malformed listing is reported instead of failing the whole board."""
    roles, malformed = [], 0
    for row in rows:
        try:
            roles.append(to_role(row))
        except ROW_ERRORS:
            malformed += 1
    return roles, [f"{malformed} malformed listing(s) could not be read"] if malformed else []


def iso_date(value):
    """The date an ISO timestamp starts with, or None."""
    match = DATE_PREFIX.match(value or "")
    return datetime.date.fromisoformat(match.group()) if match else None


def next_page_props(html, source):
    """The JSON a page embeds for its own scripts: `__NEXT_DATA__` → `props.pageProps`."""
    match = NEXT_DATA_PATTERN.search(html)
    if not match:
        raise ValueError(f"{source} page has no embedded data")
    return json.loads(match.group(1)).get("props", {}).get("pageProps") or {}


def section_texts(sections):
    """The plain text of a job page's sections (title and items, comma-separated)."""
    return [section.get("plainText") or "" for section in sections or [] if isinstance(section, dict)]


def allowed_cities(names, config):
    """The hybrid cities the owner accepts among a list of city names, matched however they are spelled ("Krakow" names Kraków)."""
    wanted = {}
    for city in config["location"]["hybrid_cities"]:
        wanted.setdefault(vocab.spell_key(city), city)
    return sorted({wanted[vocab.spell_key(name)] for name in names if name and vocab.spell_key(name) in wanted})


def expected_technologies(data):
    """The technology names a job page lists as expected."""
    return [item["name"] for item in (data.get("technologies") or {}).get("expected") or [] if isinstance(item, dict) and item.get("name")]


def feed_work_mode(tag, location, config):
    """Remote counts only when the location says the role is open to an accepted region; other tags keep their name."""
    if tag != "remote":
        return tag
    accepted = set(vocab.region_words(config["location"]["remote_regions"]))
    if accepted.intersection(vocab.tokens(location)) or vocab.names_in(location, config["location"]["remote_words"]):
        return "remote"
    return "restricted"
