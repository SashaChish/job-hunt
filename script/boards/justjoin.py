"""JustJoin.it: its API pages through the offers of the chosen categories, and gives each offer's ad on its own."""
import datetime
import time
import urllib.parse

import matching
import pay
import vocab
from boards.common import REQUEST_PAUSE_SECONDS, board_settings, build_role, fetch_json, iso_date, rows_to_roles

NAME = "JustJoin.it"
KEY = "justjoin"
# What the reader is built around; a row of the search rules with the key of the board may override one.
CONSTANTS = {
    "api_url": "https://justjoin.it/api/candidate-api/offers",
    "job_url_format": "https://justjoin.it/job-offer/{slug}",
    # A bound of the pages a run reads, like the page limits of the other boards: a run after the first does not ask
    # for offers published before it. It is not a rule of age, as the window of what is judged is the dashboard's.
    "lookback_days": 10,
    "page_size": 100,
    "max_pages": 50,
}


def justjoin_role(offer, config):
    salary_from, contracts = pay.justjoin_salary(offer.get("employmentTypes") or [])
    locations = offer.get("locations") or []
    closes_on = iso_date(offer.get("expiredAt"))
    office_days = (offer.get("hybridWorkSchedule") or {}).get("officeDays")
    listing_notes = []
    if closes_on:
        listing_notes.append(f"closes {closes_on.day} {closes_on:%b %Y}")
    if office_days is not None:
        listing_notes.append(f"{office_days} office day{'s' if office_days != 1 else ''} a week")
    seniorities = [offer.get("experienceLevel")]
    role = build_role(
        source="JustJoin.it",
        source_id="jj",
        listing_id=offer["guid"],
        title=offer["title"],
        company=offer["companyName"],
        work_mode=offer.get("workplaceType"),
        cities=sorted({location["city"] for location in locations if location.get("city")}),
        seniorities=seniorities,
        salary_from=salary_from,
        salary_text="; ".join(contracts),
        url=board_settings(config, KEY, CONSTANTS)["job_url_format"].format(slug=offer["slug"]),
        detail_ref=offer["slug"],
        musts=[skill["name"] for skill in offer.get("requiredSkills") or []],
    )
    role["levels"] = vocab.levels_of_tag(seniorities[0]) if seniorities[0] else set()
    role["languages"] = offer.get("languages") or []
    role["closes_on"] = closes_on
    role["posted_on"] = iso_date(offer.get("lastPublishedAt")) or iso_date(offer.get("publishedAt"))
    role["notes"] = listing_notes
    return role


def justjoin_listings(config, is_first_run):
    """Read the offers page by page, each page pointing to the next, up to max_pages. A page that points back to one
    already read ends the reading, so a board that repeats its pages cannot keep a run reading."""
    source_config = board_settings(config, KEY, CONSTANTS)
    params = {
        "categories": ",".join(config["justjoin"]["categories"]),
        "sortBy": "publishedAt",
        "orderBy": "descending",
        "itemsCount": source_config["page_size"],
    }
    if not is_first_run:
        lookback_start = datetime.date.today() - datetime.timedelta(days=source_config["lookback_days"])
        params["publishedAfter"] = lookback_start.isoformat()
    offers, notes, cursor, cursors_read = [], [], 0, set()
    for _ in range(source_config["max_pages"]):
        page = fetch_json(f"{source_config['api_url']}?{urllib.parse.urlencode(params)}&from={cursor}")
        offers.extend(page.get("data") or [])
        next_cursor = ((page.get("meta") or {}).get("next") or {}).get("cursor")
        if not page.get("data") or next_cursor is None:
            break
        cursors_read.add(cursor)
        if next_cursor in cursors_read:
            notes.append("the next page pointed back to one already read; the reading stopped there")
            break
        cursor = next_cursor
        time.sleep(REQUEST_PAUSE_SECONDS)
    else:
        notes.append(f"stopped at {source_config['max_pages']} pages; some offers were missed")
    roles, malformed = rows_to_roles(offers, lambda offer: justjoin_role(offer, config))
    return roles, notes + malformed


def justjoin_enrich(role, config):
    """Return a JustJoin.it job page's data: ad text, contract lines and required languages."""
    details = fetch_json(f"{board_settings(config, KEY, CONSTANTS)['api_url']}/{role['detail_ref']}")
    ad_text = matching.plain_text(details.get("body"))
    return {
        "musts": role["musts"],
        "requirement_text": ad_text,
        "ad_text": ad_text,
        "contracts": pay.justjoin_salary(details.get("employmentTypes") or [])[1],
        "languages": details.get("languages") or [],
        "notes": [],
    }


SOURCE = {"listings": justjoin_listings, "enrich": justjoin_enrich}
