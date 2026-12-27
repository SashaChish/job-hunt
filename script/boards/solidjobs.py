"""SolidJobs: a public API whose offers carry the whole ad, so no job page is opened."""
import re
import time
import urllib.parse

import matching
import pay
import vocab
from boards.common import REQUEST_PAUSE_SECONDS, board_settings, build_role, fetch_json, iso_date, rows_to_roles

NAME = "SolidJobs"
KEY = "solidjobs"
# What the reader is built around; a row of the search rules with the key of the board may override one.
CONSTANTS = {"api_url": "https://solid.jobs/public-api/offers/IT", "campaign": "job-shortlist", "page_size": 500, "max_pages": 20}
SOLIDJOBS_LANGUAGE_CODES = {
    "polski": "pl", "angielski": "en", "niemiecki": "de", "francuski": "fr", "hiszpanski": "es", "wloski": "it",
    "niderlandzki": "nl", "czeski": "cs", "slowacki": "sk", "wegierski": "hu", "rumunski": "ro", "turecki": "tr",
    "portugalski": "pt", "szwedzki": "sv", "norweski": "no", "dunski": "da", "finski": "fi", "chinski": "zh",
    "japonski": "ja", "arabski": "ar", "ukrainski": "ua", "rosyjski": "ru", "bialoruski": "be",
}
SOLIDJOBS_URL_CODE = re.compile(r"/o/([^/?#]+)")


def solidjobs_role(job, config):
    lower, contracts = pay.solidjobs_pay(job)
    code_match = SOLIDJOBS_URL_CODE.search(job.get("url") or "")
    code = code_match.group(1) if code_match else job["jobOfferKey"]
    seniority = job.get("experienceLevel")
    role = build_role(
        source="SolidJobs",
        source_id="sj",
        listing_id=job["jobOfferKey"],
        title=job["title"],
        company=job.get("company") or "SolidJobs offer",
        work_mode="remote" if job.get("isRemote") else "hybrid" if job.get("isHybrid") else "onsite",
        cities=job.get("locations") or [],
        seniorities=[seniority],
        salary_from=lower,
        salary_text="; ".join(contracts),
        url=f"https://solid.jobs/o/{code}",
        detail_ref="",
        musts=[skill["name"] for skill in job.get("skills") or []],
    )
    languages = [{"code": SOLIDJOBS_LANGUAGE_CODES.get(vocab.fold(language.get("name") or ""), "")} for language in job.get("languages") or []]
    role.update(
        levels=vocab.levels_of_tag(seniority) if seniority else set(),
        languages=languages, closes_on=iso_date(job.get("validTo")), posted_on=iso_date(job.get("validFrom")),
        ad_text=matching.plain_text(job.get("description")),
    )
    return role


def solidjobs_listings(config, is_first_run):
    """SolidJobs documents this API for public use. The division is read whole, newest first: the
    search of the board is an exact text, so it cannot be asked for the words of a role. An offer
    that two pages list is read once."""
    source_config = board_settings(config, KEY, CONSTANTS)
    offers, notes = {}, []
    for page_index in range(source_config["max_pages"]):
        params = {
            "campaign": source_config["campaign"],
            "pageIndex": page_index,
            "pageSize": source_config["page_size"],
            "sortActive": "validFrom",
            "sortDirection": "desc",
        }
        answer = fetch_json(f"{source_config['api_url']}?{urllib.parse.urlencode(params)}")
        jobs = answer.get("jobs")
        if not isinstance(jobs, list):
            raise ValueError("SolidJobs returned no offers list")
        for job in jobs:
            offers.setdefault(job.get("jobOfferKey") or len(offers), job)
        if page_index + 1 >= int(answer.get("totalPages") or 0):
            break
        time.sleep(REQUEST_PAUSE_SECONDS)
    else:
        notes.append(f"stopped at {source_config['max_pages']} pages; some offers were missed")
    roles, malformed = rows_to_roles(list(offers.values()), lambda job: solidjobs_role(job, config))
    return roles, notes + malformed


def solidjobs_enrich(role, config):
    """Everything needed is already in the listing, so no job page is opened."""
    return {
        "musts": role["musts"],
        "requirement_text": role["ad_text"],
        "ad_text": role["ad_text"],
        "contracts": role["contracts"],
        "languages": role["languages"],
        "notes": [],
    }


SOURCE = {"listings": solidjobs_listings, "enrich": solidjobs_enrich, "opens_job_page": False}
