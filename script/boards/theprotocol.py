"""theprotocol.it: a search page for each keyword, and a job page for each ad."""
import time
import urllib.parse

import matching
import pay
import vocab
from boards.common import (
    REQUEST_PAUSE_SECONDS, board_settings, build_role, expected_technologies, fetch_text, iso_date, next_page_props, rows_to_roles,
    section_texts,
)

NAME = "theprotocol.it"
KEY = "theprotocol"
# What the reader is built around; a row of the search rules with the key of the board may override one.
CONSTANTS = {
    "search_url": "https://theprotocol.it/praca",
    "max_pages": 4,
    "job_url_format": "https://theprotocol.it/praca/{slug}",
}
PROTOCOL_WORK_MODES = (("zdaln", "remote"), ("remote", "remote"), ("hybri", "hybrid"), ("stacjon", "onsite"), ("office", "onsite"))


def protocol_role(offer, config):
    """One ad on theprotocol.it: the listing carries pay per contract, work mode, city, level, technologies and the ad's language."""
    folded_modes = [vocab.fold(mode) for mode in offer.get("workModes") or []]
    work_mode = next((mode for word, mode in PROTOCOL_WORK_MODES if any(word in folded for folded in folded_modes)), "onsite")
    cities = [city for city in dict.fromkeys(place.get("city") for place in offer.get("workplace") or []) if city]
    salary_from, lines = pay.protocol_salary(offer.get("typesOfContracts"))
    seniorities = [level for level in (str((item or {}).get("value") or "").title() for item in offer.get("positionLevels") or []) if level]
    role = build_role(
        source="theprotocol.it",
        source_id="tp",
        listing_id=offer["id"],
        title=offer["title"],
        company=offer.get("employer") or "theprotocol.it offer",
        work_mode=work_mode,
        cities=[] if work_mode == "remote" else cities,
        seniorities=seniorities,
        salary_from=salary_from,
        salary_text="; ".join(lines),
        url=board_settings(config, KEY, CONSTANTS)["job_url_format"].format(slug=offer["offerUrlName"]),
        detail_ref=offer["offerUrlName"],
        musts=offer.get("technologies") or [],
    )
    role["levels"] = set().union(*(vocab.levels_of_tag(level) for level in seniorities)) if seniorities else set()
    role["posted_on"] = iso_date(offer.get("publicationDateUtc"))
    return role


def protocol_listings(config, is_first_run):
    """Search for each keyword and read its result pages. Only the keyword narrows the list; a page holds 50 ads."""
    source_config = board_settings(config, KEY, CONSTANTS)
    offers, notes = {}, []
    for keyword in config["theprotocol"]["keywords"]:
        for page_number in range(1, source_config["max_pages"] + 1):
            params = {"kw": keyword, "pageNumber": page_number}
            props = next_page_props(fetch_text(f"{source_config['search_url']}?{urllib.parse.urlencode(params)}"), "theprotocol.it")
            response = props.get("offersResponse") or {}
            if not isinstance(response.get("offers"), list):
                raise ValueError("theprotocol.it search page has no offers list")
            for offer in response["offers"]:
                offers.setdefault(offer.get("id") or len(offers), offer)
            page = response.get("page") or {}
            if page.get("number") != page_number:
                if (page.get("count") or 1) > 1:
                    notes.append(f"“{keyword}” has {page['count']} pages and page {page_number} could not be read; some ads were missed")
                break
            if page_number >= int(page.get("count") or 1):
                break
            time.sleep(REQUEST_PAUSE_SECONDS)
        else:
            notes.append(f"“{keyword}” has more than {source_config['max_pages']} pages; some ads were missed")
    roles, malformed = rows_to_roles(list(offers.values()), lambda offer: protocol_role(offer, config))
    return roles, notes + malformed


def protocol_enrich(role, config):
    """Return a theprotocol.it job page's data: the whole ad, the expected technologies and the closing date."""
    offer = next_page_props(fetch_text(board_settings(config, KEY, CONSTANTS)["job_url_format"].format(slug=role["detail_ref"])), "theprotocol.it job").get("offer")
    if not isinstance(offer, dict):
        raise ValueError("theprotocol.it job page has no ad")
    ad_text = matching.plain_text(*section_texts(offer.get("textSections")))
    publication = offer.get("publicationDetails") or {}
    return {
        "musts": expected_technologies(offer) or role["musts"],
        "requirement_text": ad_text,
        "ad_text": ad_text,
        "contracts": role["contracts"],
        "languages": [],
        "notes": [],
        "closes_on": iso_date(publication.get("archivizationDateUtc")),
        "posted_on": iso_date(publication.get("dateOfInitialPublicationUtc")),
        "ad_in_polish": offer.get("language") == "pl",
    }


SOURCE = {"listings": protocol_listings, "enrich": protocol_enrich}
