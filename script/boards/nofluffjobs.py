"""No Fluff Jobs: one search page whose embedded data holds every result, and a job page for each role."""
import datetime
import json
import re
import urllib.parse

import matching
import pay
import vocab
from boards.common import board_settings, build_role, fetch_text, rows_to_roles

NAME = "No Fluff Jobs"
KEY = "nofluffjobs"
# What the reader is built around; a row of the search rules with the key of the board may override one.
CONSTANTS = {
    "search_url": "https://nofluffjobs.com/pl",
    "max_result_pages": 5,
    "job_url_format": "https://nofluffjobs.com/pl/job/{slug}",
    "job_page_url_format": "https://nofluffjobs.com/job/{slug}",
}
NOFLUFFJOBS_STATE_PATTERN = re.compile(r'<script id="serverApp-state" type="application/json">(.*?)</script>', re.S)


def epoch_date(milliseconds):
    """The UTC date of a timestamp in milliseconds, or None."""
    return datetime.datetime.fromtimestamp(milliseconds / 1000, datetime.timezone.utc).date() if isinstance(milliseconds, (int, float)) else None


def nofluffjobs_state(html, page):
    """The JSON that a No Fluff Jobs page embeds for its own scripts."""
    match = NOFLUFFJOBS_STATE_PATTERN.search(html)
    if not match:
        raise ValueError(f"No Fluff Jobs {page} has no embedded data")
    return json.loads(match.group(1))


def nofluffjobs_city_slug(city):
    """A city as the search of No Fluff Jobs names it: folded, with a dash for a space, so Łódź is lodz."""
    return re.sub(r"\s+", "-", vocab.fold(city).strip())


def nofluffjobs_search_url(source_config, config):
    """Search for the wanted categories: remote roles, plus hybrid roles with an office in an allowed city. The levels
    the board has no word for are not asked for; the level rule drops what they let in."""
    location = config["location"]
    criteria = ["category=" + ",".join(source_config["categories"])]
    criteria.append("city=" + ",".join(dict.fromkeys(["remote"] + [nofluffjobs_city_slug(city) for city in location["hybrid_cities"]])))
    levels = vocab.level_words_for(vocab.NOFLUFFJOBS_LEVELS, config["level"]["accepted"])
    if levels:
        criteria.append("seniority=" + ",".join(levels))
    params = {"sort": "newest", "page": source_config["max_result_pages"], "criteria": " ".join(criteria)}
    return f"{source_config['search_url']}?{urllib.parse.urlencode(params)}"


def nofluffjobs_search_result(html):
    for value in nofluffjobs_state(html, "search page").values():
        if isinstance(value, dict) and isinstance(value.get("postings"), list):
            return value
    raise ValueError("No Fluff Jobs search page has no results list")


def nofluffjobs_role(posting, config):
    location = posting.get("location") or {}
    salary_from, salary_text = pay.nofluffjobs_pay(posting.get("salary") or {})
    seniorities = posting.get("seniority") or []
    role = build_role(
        source="No Fluff Jobs",
        source_id="nfj",
        listing_id=posting["id"],
        title=posting["title"],
        company=posting["name"],
        work_mode="remote" if location.get("fullyRemote") or posting.get("fullyRemote") else location.get("type"),
        cities=[place["city"] for place in location.get("places") or [] if place.get("city")],
        seniorities=seniorities,
        salary_from=salary_from,
        salary_text=salary_text,
        url=board_settings(config, KEY, CONSTANTS)["job_url_format"].format(slug=posting["url"]),
        detail_ref=posting["url"],
        musts=[],
    )
    role["levels"] = set().union(*(vocab.levels_of_tag(level) for level in seniorities)) if seniorities else set()
    role["posted_on"] = epoch_date(posting.get("posted"))
    return role


def nofluffjobs_listings(config, is_first_run):
    """Read the search page, whose embedded results already hold salary, location and level for each posting."""
    source_config = board_settings(config, KEY, CONSTANTS)
    result = nofluffjobs_search_result(fetch_text(nofluffjobs_search_url(source_config, config)))
    roles, notes = rows_to_roles(result["postings"], lambda posting: nofluffjobs_role(posting, config))
    pages = result.get("totalPages") or 0
    if pages > source_config["max_result_pages"]:
        notes.insert(0, f"search has {pages} pages and only {source_config['max_result_pages']} are readable; some roles were missed")
    return roles, notes


def nofluffjobs_posting(html):
    for value in nofluffjobs_state(html, "job page").values():
        if isinstance(value, dict) and "requirements" in value:
            return value
    raise ValueError("No Fluff Jobs job page has no posting data")


def nofluffjobs_enrich(role, config):
    """Return a No Fluff Jobs job page's data: required skills, texts, contract lines and required languages."""
    posting = nofluffjobs_posting(fetch_text(board_settings(config, KEY, CONSTANTS)["job_page_url_format"].format(slug=role["detail_ref"])))
    requirements = posting.get("requirements") or {}
    musts = [item["value"] for item in requirements.get("musts") or [] if item.get("type") == "main"]
    requirement_text = matching.plain_text(requirements.get("description"))
    ad_text = matching.plain_text(
        requirement_text,
        (posting.get("details") or {}).get("description"),
        " ".join((posting.get("specs") or {}).get("dailyTasks") or []),
    )
    contract_types = (posting.get("essentials") or {}).get("originalSalary", {}).get("types") or {}
    return {
        "musts": musts,
        "requirement_text": requirement_text,
        "ad_text": ad_text,
        "contracts": pay.nofluffjobs_contracts(contract_types),
        "languages": requirements.get("languages") or [],
        "notes": [],
    }


SOURCE = {"listings": nofluffjobs_listings, "enrich": nofluffjobs_enrich}
