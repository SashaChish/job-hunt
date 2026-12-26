"""Greenhouse: the job board of each listed company lists titles and places, and each job has its own page."""
import matching
from boards.career import career_listings, career_role
from boards.common import board_settings, fetch_json, iso_date

NAME = "Greenhouse"
KEY = "greenhouse"
# What the reader is built around; a row of the search rules with the key of the board may override one.
CONSTANTS = {"api_url": "https://boards-api.greenhouse.io/v1/boards", "path": "/jobs"}


def greenhouse_role(token, company, job, config):
    location_text = " ".join(
        [(job.get("location") or {}).get("name") or ""]
        + [part for office in job.get("offices") or [] for part in ((office.get("name") or ""), (office.get("location") or ""))]
    )
    return career_role(
        source="Greenhouse",
        source_id="gh",
        company=company,
        title=job["title"],
        location_text=location_text,
        workplace=None,
        posted=iso_date(job.get("first_published")),
        url=job["absolute_url"],
        listing_id=job["id"],
        salaries=[],
        closes_on=iso_date(job.get("application_deadline")),
        ad_text="",
        detail_ref=(token, job["id"]),
        config=config,
    )


def greenhouse_listings(config, is_first_run):
    return career_listings(KEY, CONSTANTS, greenhouse_role, config)


def greenhouse_enrich(role, config):
    """Read the job page: Greenhouse lists titles and places only, the ad text is on each job's own page."""
    token, job_id = role["detail_ref"]
    job = fetch_json(f"{board_settings(config, KEY, CONSTANTS)['api_url']}/{token}/jobs/{job_id}?content=true")
    ad_text = matching.plain_text(job.get("content"))
    return {
        "musts": matching.ad_musts(ad_text, config["role"], config["cv"]["skills"]),
        "requirement_text": ad_text,
        "ad_text": ad_text,
        "contracts": role["contracts"],
        "languages": [],
        "notes": [],
    }


SOURCE = {"listings": greenhouse_listings, "enrich": greenhouse_enrich}
