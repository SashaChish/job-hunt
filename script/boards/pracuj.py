"""Pracuj.pl: a search page for each keyword, with the results as JSON in the page, and a job page for each ad."""
import time
import urllib.parse

import matching
import pay
import vocab
from boards.common import (
    REQUEST_PAUSE_SECONDS, allowed_cities, board_settings, build_role, expected_technologies, fetch_text, iso_date, next_page_props,
    rows_to_roles, section_texts,
)

NAME = "Pracuj.pl"
KEY = "pracuj"
# What the reader is built around; a row of the search rules with the key of the board may override one.
CONSTANTS = {"search_url": "https://www.pracuj.pl/praca", "page_size": 50, "max_pages": 3}
# The contracts of Pracuj.pl by their folded name, as the reader looks them up.
PRACUJ_CONTRACTS = {"kontrakt b2b": "B2B", "umowa o prace": "UoP", "umowa zlecenie": "Zlecenie", "umowa o dzielo": "Dzieło"}
PRACUJ_WORK_MODES = {"praca zdalna": "remote", "praca hybrydowa": "hybrid", "praca stacjonarna": "onsite", "praca mobilna": "onsite"}


def embedded_dict(value, key):
    """The first dictionary anywhere in a nested structure that holds `key`, or None."""
    if isinstance(value, dict):
        if key in value:
            return value
        for item in value.values():
            found = embedded_dict(item, key)
            if found is not None:
                return found
    elif isinstance(value, list):
        for item in value:
            found = embedded_dict(item, key)
            if found is not None:
                return found
    return None


def pracuj_levels(names):
    """The levels of an ad of Pracuj.pl: "Starszy specjalista / Starsza specjalistka (senior)" is senior."""
    return set().union(*(vocab.levels_of_tag(name, vocab.PRACUJ_LEVELS) for name in names or []))


def pracuj_work_modes(names):
    """The work modes an ad names: "Praca hybrydowa (3 dni w tyg. stacjonarnie)" is hybrid."""
    return {
        next((mode for start, mode in PRACUJ_WORK_MODES.items() if vocab.fold(name).startswith(start)), "onsite")
        for name in names or []
    }


def pracuj_role(offer, config):
    """One ad on Pracuj.pl. An ad placed in several cities is one group; the listing carries a short ad text. An ad that
    names no work mode is on-site, like one whose mode the reader does not know."""
    modes = pracuj_work_modes(offer.get("workModes"))
    work_mode = next((mode for mode in ("remote", "hybrid", "onsite") if mode in modes), "onsite")
    places = offer.get("offers") or []
    placed = [(place, str(place.get("displayWorkplace") or "").split(",")[0].strip()) for place in places]
    city_names = list(dict.fromkeys(city for _, city in placed if city))
    salary_from, salary_line = pay.pracuj_salary(offer.get("salaryDisplayText"))
    label = "/".join(dict.fromkeys(PRACUJ_CONTRACTS.get(vocab.fold(kind), kind) for kind in offer.get("typesOfContract") or []))
    if salary_line.startswith("Salary"):
        salary_line = (label or "Salary") + salary_line[len("Salary"):]
    # The link is that of the ad in a city accepted for a hybrid role, when there is one.
    accepted = {vocab.fold(city) for city in allowed_cities(city_names, config)}
    here = next((place for place, city in placed if vocab.fold(city) in accepted), places[0] if places else {})
    role = build_role(
        source="Pracuj.pl",
        source_id="pj",
        listing_id=offer["groupId"],
        title=offer["jobTitle"],
        company=offer["companyName"],
        work_mode=work_mode,
        cities=[] if work_mode == "remote" else [city for city in city_names if city],
        seniorities=offer.get("positionLevels") or [],
        salary_from=salary_from,
        salary_text=salary_line,
        url=here.get("offerAbsoluteUri"),
        detail_ref=here.get("offerAbsoluteUri"),
        musts=[],
    )
    role["levels"] = pracuj_levels(offer.get("positionLevels"))
    role.update(posted_on=iso_date(offer.get("initialPublicated")), closes_on=iso_date(offer.get("expirationDate")))
    return role


def pracuj_listings(config, is_first_run):
    """Search for each keyword; the results come as JSON in the page, 50 ads per page."""
    source_config = board_settings(config, KEY, CONSTANTS)
    groups, notes = {}, []
    for keyword in config["pracuj"]["keywords"]:
        for page_number in range(1, source_config["max_pages"] + 1):
            params = {"kw": keyword, "pn": page_number}
            props = next_page_props(fetch_text(f"{source_config['search_url']}?{urllib.parse.urlencode(params)}"), "Pracuj.pl")
            data = embedded_dict(props, "groupedOffers")
            if data is None:
                raise ValueError("Pracuj.pl search page has no offers list")
            page = data["groupedOffers"]
            for offer in page:
                groups.setdefault(offer.get("groupId") or len(groups), offer)
            if len(page) < source_config["page_size"]:
                break
            time.sleep(REQUEST_PAUSE_SECONDS)
        else:
            notes.append(f"“{keyword}” has more than {source_config['max_pages']} pages; some ads were missed")
    roles, malformed = rows_to_roles(list(groups.values()), lambda offer: pracuj_role(offer, config))
    return roles, notes + malformed


def pracuj_enrich(role, config):
    """Return a Pracuj.pl job page's data: the whole ad and the technologies it expects."""
    data = embedded_dict(next_page_props(fetch_text(role["detail_ref"]), "Pracuj.pl job"), "textSections")
    if data is None:
        raise ValueError("Pracuj.pl job page has no ad text")
    ad_text = matching.plain_text(*section_texts(data.get("textSections")))
    musts = expected_technologies(data) or matching.ad_musts(ad_text, config["role"], config["cv"]["skills"])
    return {
        "musts": musts,
        "requirement_text": ad_text,
        "ad_text": ad_text,
        "contracts": role["contracts"],
        "languages": [],
        "notes": [],
    }


SOURCE = {"listings": pracuj_listings, "enrich": pracuj_enrich}
