"""Bulldogjob: the listing pages of the specializations and technologies that match the words of the Role section, at the
levels accepted, and a job page that says the pay and the work mode."""
import json
import time
import urllib.parse

import matching
import pay
import vocab
from boards.common import (
    NEXT_DATA_PATTERN, REQUEST_PAUSE_SECONDS, board_settings, build_role, fetch_text, iso_date, next_page_props, role_words, rows_to_roles,
)

NAME = "Bulldogjob"
KEY = "bulldogjob"
# What the reader is built around; a row of the search rules with the key of the board may override one.
CONSTANTS = {
    "listing_url": "https://bulldogjob.pl/companies/jobs/s",
    "job_url_format": "https://bulldogjob.pl/companies/jobs/{slug}",
    "page_size": 50,
    "max_pages": 12,
}
BULLDOGJOB_TEXT_FIELDS = ("details", "requirements", "offer", "howWeCode", "howWeManage", "howWeTest", "recruitmentProcess")


def bulldogjob_listing(html):
    """The cards of a page, how many the listing holds, and the filters the page names. The board drops a filter it does
    not know and answers the whole list, so what it was asked for is the only proof that it was asked."""
    page = next_page_props(html, "Bulldogjob listing")
    if not isinstance(page.get("jobs"), list):
        raise ValueError("Bulldogjob listing page has no offers")
    return page["jobs"], page.get("totalCount") or 0, (page.get("slugState") or {}).get("filters") or {}


def bulldogjob_streams(config):
    """The listings to read, each the filters of its address with the values the page must name."""
    levels = vocab.level_words_for(vocab.BULLDOGJOB_LEVELS, config["level"]["accepted"])
    words = role_words(config)
    specializations = vocab.board_values(vocab.BULLDOGJOB_ROLE_OF, words)
    technologies = vocab.board_values(vocab.BULLDOGJOB_SKILL_OF, words)
    # A role the board has no value for is still read: with nothing to ask for, every role at the levels accepted.
    if not specializations and not technologies:
        return [{"experienceLevel": levels}]
    return [
        {kind: values, "experienceLevel": levels}
        for kind, values in (("role", specializations), ("skills", technologies))
        if values
    ]


def bulldogjob_path(filters):
    return "/".join(f"{kind},{','.join(values)}" for kind, values in filters.items())


def refused_filter(page_filters, asked):
    for kind, values in asked.items():
        echoed = [entry.get("value") if isinstance(entry, dict) else entry for entry in page_filters.get(kind) or []]
        if sorted(echoed, key=str) != sorted(values):
            return kind
    return None


def unique_jobs(rows):
    """A role that several listings give is read once. A row without an id is kept, for rows_to_roles to count it."""
    seen, unique = set(), []
    for row in rows:
        job_id = row.get("id") if isinstance(row, dict) else None
        if job_id is not None:
            if job_id in seen:
                continue
            seen.add(job_id)
        unique.append(row)
    return unique


def bulldogjob_contract_label(job):
    if job.get("contractB2b") and job.get("contractEmployment"):
        return "B2B/UoP"
    return "UoP" if job.get("contractEmployment") else "B2B" if job.get("contractB2b") else "Salary"


def bulldogjob_role(job, config):
    """It does not say whether a role is hybrid or on-site; the job page does."""
    salary = job.get("denominatedSalaryLong") or {}
    bounds = pay.bulldogjob_bounds(salary.get("money"))
    cities = [city.strip() for city in (job.get("city") or "").split(",") if city.strip()]
    allowed = {vocab.spell_key(city) for city in config["location"]["hybrid_cities"]}
    hybrid_here = any(vocab.spell_key(city) in allowed for city in cities)
    slug = job["id"]
    seniority = str(job.get("experienceLevel") or "")
    role = build_role(
        source="Bulldogjob",
        source_id="bd",
        listing_id=slug,
        title=job["position"],
        company=job["company"]["name"],
        work_mode="remote" if job.get("remote") else "hybrid" if hybrid_here else "onsite",
        cities=cities,
        seniorities=[seniority.title()] if seniority else [],
        # The card does not say whether the pay is per hour, month or year, so the floor is checked on the job page.
        salary_from=None,
        salary_text=f"{bulldogjob_contract_label(job)} {salary['money']} {salary.get('currency') or ''}".strip()
        if bounds and not salary.get("hidden") else "",
        url=job.get("redirectTo") or board_settings(config, KEY, CONSTANTS)["job_url_format"].format(slug=urllib.parse.quote(slug)),
        detail_ref=slug,
        musts=[tag["name"] if isinstance(tag, dict) else tag for tag in job.get("technologyTags") or []],
    )
    role["levels"] = vocab.levels_of_tag(seniority) if seniority else set()
    return role


def bulldogjob_listings(config, is_first_run):
    """Cards carry no date, so new offers are known by their id."""
    source_config = board_settings(config, KEY, CONSTANTS)
    rows, notes = [], []
    for filters in bulldogjob_streams(config):
        asked = ", ".join(value for kind, values in filters.items() if kind != "experienceLevel" for value in values) or "every role"
        for page_number in range(1, source_config["max_pages"] + 1):
            page_jobs, total, page_filters = bulldogjob_listing(
                fetch_text(f"{source_config['listing_url']}/{bulldogjob_path(filters)}/page,{page_number}")
            )
            refused = refused_filter(page_filters, filters)
            if refused:
                raise ValueError(f"the listing page does not name the {refused} it was asked for")
            rows.extend(page_jobs)
            if len(page_jobs) < source_config["page_size"] or page_number * source_config["page_size"] >= total:
                break
            time.sleep(REQUEST_PAUSE_SECONDS)
        else:
            notes.append(f"stopped at {source_config['max_pages']} pages of {asked}; some were missed")
    roles, malformed = rows_to_roles(unique_jobs(rows), lambda job: bulldogjob_role(job, config))
    return roles, notes + malformed


def bulldogjob_text(field, locale):
    """A section can be one text or one text per language."""
    if isinstance(field, str):
        return field
    if isinstance(field, dict):
        for language in (locale, "en", "pl"):
            if isinstance(field.get(language), str):
                return field[language]
    return ""


def bulldogjob_enrich(role, config):
    html = fetch_text(board_settings(config, KEY, CONSTANTS)["job_url_format"].format(slug=urllib.parse.quote(role["detail_ref"])))
    match = NEXT_DATA_PATTERN.search(html)
    state = (json.loads(match.group(1)).get("props", {}).get("pageProps", {}).get("__APOLLO_STATE__") or {}) if match else {}
    job = next((value for key, value in state.items() if key.startswith("Job:") and isinstance(value, dict)), None)
    if job is None:
        raise ValueError("Bulldogjob job page has no posting data")
    locale = job.get("locale") or "en"
    ad_text = matching.plain_text(*(bulldogjob_text(job.get(field), locale) for field in BULLDOGJOB_TEXT_FIELDS))
    years = job.get("minExperienceInYears")
    requirement_text = ad_text + (f" Minimum {years} years of experience." if years else "")
    salary_from, contracts = pay.bulldogjob_pay(job)
    work_modes = job.get("workModes") or []
    work_mode = next((mode for mode in ("full-remote", "hybrid") if mode in work_modes), "onsite").replace("full-remote", "remote") if work_modes else None
    cities = [(location.get("location") or {}).get("cityPl") for location in job.get("locations") or []]
    posted = iso_date(job.get("publishedAt"))
    notes = [f"posted {posted.day} {posted:%b %Y}"] if posted else []
    return {
        "musts": [tag["name"] if isinstance(tag, dict) else tag for tag in job.get("technologyTags") or []],
        "requirement_text": requirement_text,
        "ad_text": ad_text,
        "contracts": contracts,
        "salary_from": salary_from,
        "languages": [],
        "notes": notes,
        "work_mode": work_mode,
        "cities": [city for city in cities if city],
        "closes_on": iso_date(job.get("endsAt")),
        "posted_on": posted,
        "ad_in_polish": job.get("locale") == "pl",
    }


SOURCE = {"listings": bulldogjob_listings, "enrich": bulldogjob_enrich}
