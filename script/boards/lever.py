"""Lever: the job board of each listed company carries the whole ad of every posting, so no job page is opened."""
import datetime

import matching
import pay
from boards.career import career_listings, career_role

NAME = "Lever"
KEY = "lever"
# What the reader is built around; a row of the search rules with the key of the board may override one.
CONSTANTS = {
    "api_url": "https://api.lever.co/v0/postings",
    "query": "?mode=json",
    "fallback_api_urls": ["https://api.eu.lever.co/v0/postings"],
}


def lever_list_text(lists):
    """The text of a Lever posting's bullet lists; an item is either plain text or an object holding text."""
    parts = []
    for group in lists or []:
        if isinstance(group, dict):
            for item in group.get("content") or []:
                parts.append(item if isinstance(item, str) else item.get("content") or item.get("description") or "")
    return " ".join(parts)


def lever_role(token, company, posting, config):
    categories = posting.get("categories") or {}
    places = categories.get("allLocations") or categories.get("location") or categories.get("locations") or []
    location_text = " ".join([posting.get("country") or ""] + (places if isinstance(places, list) else [places]))
    salary = posting.get("salaryRange") or {}
    posted = datetime.datetime.fromtimestamp(posting["createdAt"] / 1000, datetime.timezone.utc).date() if posting.get("createdAt") else None
    ad_text = matching.plain_text(
        posting.get("descriptionPlain") or posting.get("description"),
        posting.get("descriptionBodyPlain") or posting.get("descriptionBody"),
        posting.get("additionalPlain") or posting.get("additional"),
        lever_list_text(posting.get("lists")),
    )
    salaries = [pay.career_salary(salary.get("currency"), salary.get("min"), salary.get("max"), salary.get("interval"), config["exchange_rates"])]
    return career_role(
        source="Lever",
        source_id="lv",
        company=company,
        title=posting["text"],
        location_text=location_text,
        workplace=posting.get("workplaceType"),
        posted=posted,
        url=posting["hostedUrl"],
        listing_id=posting["id"],
        salaries=salaries,
        closes_on=None,
        ad_text=ad_text,
        detail_ref=None,
        config=config,
    )


def lever_listings(config, is_first_run):
    return career_listings(KEY, CONSTANTS, lever_role, config)


def lever_enrich(role, config):
    """The listing already carries the whole ad, so no job page is opened."""
    return {
        "musts": matching.ad_musts(role["ad_text"], config["role"], config["cv"]["skills"]),
        "requirement_text": role["ad_text"],
        "ad_text": role["ad_text"],
        "contracts": role["contracts"],
        "languages": [],
        "notes": [],
    }


SOURCE = {"listings": lever_listings, "enrich": lever_enrich, "opens_job_page": False}
