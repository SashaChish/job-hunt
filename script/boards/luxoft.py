"""Luxoft: the list of its own career site for each keyword, and a job page with the data it gives search engines."""
import json
import re
import time
import urllib.parse
from html import unescape

import matching
from boards.common import REQUEST_PAUSE_SECONDS, allowed_cities, board_settings, build_role, feed_work_mode, fetch_text, iso_date, rows_to_roles

NAME = "Luxoft"
KEY = "luxoft"
# What the reader is built around; a row of the search rules with the key of the board may override one.
CONSTANTS = {
    "listing_url": "https://career.luxoft.com/jobs",
    "job_url_format": "https://career.luxoft.com{path}",
    "company": "Luxoft",
    "page_size": 100,
    "max_pages": 3,
}
LUXOFT_CARD_PATTERN = re.compile(r'<a\b[^>]*class="[^"]*jobs__list__job(?![\w-])[^"]*"[^>]*>.*?</a>', re.S)
LUXOFT_CARD_DATA = re.compile(r"\bdata-job='([^']*)'")
LUXOFT_POSTING_PATTERN = re.compile(r'<script[^>]+application/ld\+json[^>]*>(.*?)</script>', re.S)


def luxoft_cards(html):
    """The ads of one Luxoft listing page, from the JSON each card carries."""
    cards = []
    for card in LUXOFT_CARD_PATTERN.findall(html):
        match = LUXOFT_CARD_DATA.search(card)
        if match:
            cards.append(json.loads(unescape(match.group(1))))
    return cards


def luxoft_role(job, config):
    """A Luxoft ad card: title, subtitle (the stack), city. Cards carry no date and do not say hybrid or on-site."""
    source_config = board_settings(config, KEY, CONSTANTS)
    subtitle = (job.get("subtitle") or "").strip()
    title = f"{job['title']} ({subtitle})" if subtitle else job["title"]
    city = (job.get("city") or "").strip()
    location_text = f"{city} {job.get('location') or ''}"
    if re.search(r"remot", city, re.IGNORECASE):
        work_mode, cities = feed_work_mode("remote", location_text, config), []
    else:
        cities = [city] if city else []
        work_mode = "hybrid" if allowed_cities(cities, config) else "onsite"
    return build_role(
        source="Luxoft",
        source_id="lx",
        listing_id=job["url"],
        title=title,
        company=source_config["company"],
        work_mode=work_mode,
        cities=cities,
        seniorities=[],
        salary_from=None,
        salary_text="",
        url=source_config["job_url_format"].format(path=job["url"]),
        detail_ref=job["url"],
        musts=[],
    )


def luxoft_listings(config, is_first_run):
    """Search the list for each keyword. Cards carry no date, so a new ad is known by its address."""
    source_config = board_settings(config, KEY, CONSTANTS)
    jobs, notes = {}, []
    for keyword in config["luxoft"]["keywords"]:
        for page_number in range(1, source_config["max_pages"] + 1):
            params = {"perPage": source_config["page_size"], "page": page_number, "keyword": keyword}
            page = luxoft_cards(fetch_text(f"{source_config['listing_url']}?{urllib.parse.urlencode(params)}"))
            if not page:
                break
            for job in page:
                jobs.setdefault(job["url"], job)
            if len(page) < source_config["page_size"]:
                break
            time.sleep(REQUEST_PAUSE_SECONDS)
        else:
            notes.append(f"“{keyword}” has more than {source_config['max_pages']} pages; some ads were missed")
    roles, malformed = rows_to_roles(list(jobs.values()), lambda job: luxoft_role(job, config))
    return roles, notes + malformed


def luxoft_posting(html):
    """The JobPosting data a Luxoft job page carries for search engines."""
    for match in LUXOFT_POSTING_PATTERN.finditer(html):
        data = json.loads(match.group(1))
        for item in data if isinstance(data, list) else [data]:
            if isinstance(item, dict) and item.get("@type") == "JobPosting":
                return item
    raise ValueError("Luxoft job page has no posting data")


def luxoft_enrich(role, config):
    """Return a Luxoft job page's data: the ad text, the posting date and, for a remote ad, where it may be done from."""
    posting = luxoft_posting(fetch_text(board_settings(config, KEY, CONSTANTS)["job_url_format"].format(path=role["detail_ref"])))
    ad_text = matching.plain_text(
        *(posting.get(field) for field in ("description", "responsibilities", "skills", "experienceRequirements"))
    )
    posted = iso_date(posting.get("datePosted"))
    notes = [f"posted {posted.day} {posted:%b %Y}"] if posted else []
    details = {
        "musts": matching.ad_musts(ad_text, config["role"], config["cv"]["skills"]),
        "requirement_text": ad_text,
        "ad_text": ad_text,
        "contracts": [],
        "languages": [],
        "notes": notes,
        "posted_on": posted,
    }
    if posting.get("jobLocationType") == "TELECOMMUTE":
        allowed_from = (posting.get("applicantLocationRequirements") or {}).get("name") or ""
        details.update(work_mode=feed_work_mode("remote", allowed_from, config), cities=[])
    elif role["work_mode"] == "hybrid":
        notes.append(f"office in {role['cities'][0]}; Luxoft states neither hybrid nor on-site")
    return details


SOURCE = {"listings": luxoft_listings, "enrich": luxoft_enrich}
