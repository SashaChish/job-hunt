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
    if isinstance(error, urllib.error.HTTPError) and error.code == TOO_MANY_REQUESTS and error.headers is not None:
        asked = retry_after_seconds(error.headers.get("Retry-After"))
        if asked is not None:
            return min(asked, MAX_RETRY_AFTER_SECONDS)
    return RETRY_PAUSE_SECONDS * (retry + 1)


def fetch_text(url):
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
    """A missing, empty or non-text value is left out, so the report holds lists of strings only."""
    return [value for value in values or [] if isinstance(value, str) and value.strip()]


def title_words(config):
    """What a board with a text search is asked for: the words of the Role section a title must contain."""
    words = text_values(config["role"]["titles_any"])
    if not words:
        raise ValueError("the Role section names no word to search for")
    return words


def role_words(config):
    """The words of the Role section, for a board that is asked for values of its own: the words a title must contain,
    then the skills that make the role."""
    return text_values(config["role"]["titles_any"]) + text_values(config["role"]["skills_core"])


def asked_for(config, value_of_word, kind):
    """The values of its own a board is asked for. None is an error and never an empty search, which would read the
    whole board or nothing."""
    values = vocab.board_values(value_of_word, role_words(config))
    if not values:
        raise ValueError(f"no {kind} of the board matches a word of the Role section")
    return values


def required_text(value, name):
    """A listing that lacks it is malformed, and rows_to_roles counts it so."""
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"the listing has no {name}")
    return value


def build_role(
    source, source_id, listing_id, title, company, work_mode, cities, seniorities, salary_from, salary_text, url, detail_ref, musts
):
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
    match = DATE_PREFIX.match(value or "")
    return datetime.date.fromisoformat(match.group()) if match else None


def next_page_props(html, source):
    match = NEXT_DATA_PATTERN.search(html)
    if not match:
        raise ValueError(f"{source} page has no embedded data")
    return json.loads(match.group(1)).get("props", {}).get("pageProps") or {}


def section_texts(sections):
    return [section.get("plainText") or "" for section in sections or [] if isinstance(section, dict)]


def allowed_cities(names, config):
    wanted = {}
    for city in config["location"]["hybrid_cities"]:
        wanted.setdefault(vocab.spell_key(city), city)
    return sorted({wanted[vocab.spell_key(name)] for name in names if name and vocab.spell_key(name) in wanted})


def expected_technologies(data):
    return [item["name"] for item in (data.get("technologies") or {}).get("expected") or [] if isinstance(item, dict) and item.get("name")]


def feed_work_mode(tag, location, config):
    if tag != "remote":
        return tag
    accepted = set(vocab.region_words(config["location"]["remote_regions"]))
    if accepted.intersection(vocab.tokens(location)) or vocab.names_in(location, config["location"]["remote_words"]):
        return "remote"
    return "restricted"
