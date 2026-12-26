"""Bulldogjob: listing pages for each accepted level, and a job page that says the pay and the work mode."""
import json
import time
import urllib.parse

import matching
import pay
import vocab
from boards.common import NEXT_DATA_PATTERN, REQUEST_PAUSE_SECONDS, board_settings, build_role, fetch_text, iso_date, next_page_props, rows_to_roles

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
    """The offers of one Bulldogjob listing page and how many the search has in total."""
    page = next_page_props(html, "Bulldogjob listing")
    if not isinstance(page.get("jobs"), list):
        raise ValueError("Bulldogjob listing page has no offers")
    return page["jobs"], page.get("totalCount") or 0


def bulldogjob_contract_label(job):
    if job.get("contractB2b") and job.get("contractEmployment"):
        return "B2B/UoP"
    return "UoP" if job.get("contractEmployment") else "B2B" if job.get("contractB2b") else "Salary"


def bulldogjob_role(job, config):
    """A Bulldogjob listing card. It does not say whether a role is hybrid or on-site; the job page does."""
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
    """Read every listing page for the accepted levels; cards carry no date, so new offers are known by their id."""
    source_config = board_settings(config, KEY, CONSTANTS)
    jobs, notes = [], []
    for level in vocab.level_words_for(vocab.BULLDOGJOB_LEVELS, config["level"]["accepted"]):
        for page_number in range(1, source_config["max_pages"] + 1):
            page_jobs, total = bulldogjob_listing(fetch_text(f"{source_config['listing_url']}/experienceLevel,{level}/page,{page_number}"))
            jobs.extend(page_jobs)
            if len(page_jobs) < source_config["page_size"] or page_number * source_config["page_size"] >= total:
                break
            time.sleep(REQUEST_PAUSE_SECONDS)
        else:
            notes.append(f"stopped at {source_config['max_pages']} pages of {level} roles; some were missed")
    roles, malformed = rows_to_roles(jobs, lambda job: bulldogjob_role(job, config))
    return roles, notes + malformed


def bulldogjob_text(field, locale):
    """One text section of a Bulldogjob job page; a section can be one text or one text per language."""
    if isinstance(field, str):
        return field
    if isinstance(field, dict):
        for language in (locale, "en", "pl"):
            if isinstance(field.get(language), str):
                return field[language]
    return ""


def bulldogjob_enrich(role, config):
    """Return a Bulldogjob job page's data: the ad text, the real work mode, contract lines and the posting dates."""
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
    # A page that names no work mode leaves the one of the listing, which knows a remote role.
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
