"""Ashby: the job board of each listed company carries the whole ad and the pay, so no job page is opened."""
import matching
import pay
from boards.career import career_listings, career_role
from boards.common import iso_date

NAME = "Ashby"
KEY = "ashby"
# What the reader is built around; a row of the search rules with the key of the board may override one.
CONSTANTS = {"api_url": "https://api.ashbyhq.com/posting-api/job-board", "query": "?includeCompensation=true"}


def ashby_role(token, company, job, config):
    location_text = " ".join(
        [job.get("location") or ""]
        + [place.get("location") or "" for place in job.get("secondaryLocations") or []]
        + [(job.get("address") or {}).get("postalAddress", {}).get("addressCountry") or ""]
    )
    salaries = [
        pay.career_salary(tier.get("currency"), tier.get("minAmount"), tier.get("maxAmount"), tier.get("interval"), config["exchange_rates"])
        for tier in job.get("compensationTierCompensations") or []
        if tier.get("compensationType") == "BaseSalary"
    ]
    return career_role(
        source="Ashby",
        source_id="as",
        company=company,
        title=job["title"],
        location_text=location_text,
        workplace=job.get("workplaceType"),
        posted=iso_date(job.get("publishedAt")),
        url=job["jobUrl"],
        listing_id=job["id"],
        salaries=salaries,
        closes_on=None,
        ad_text=matching.plain_text(job.get("descriptionHtml") or job.get("descriptionPlain")),
        detail_ref=None,
        config=config,
    )


def ashby_listings(config, is_first_run):
    return career_listings(KEY, CONSTANTS, ashby_role, config)


def ashby_enrich(role, config):
    """The listing already carries the whole ad, so no job page is opened."""
    return {
        "musts": matching.ad_musts(role["ad_text"], config["role"], config["cv"]["skills"]),
        "requirement_text": role["ad_text"],
        "ad_text": role["ad_text"],
        "contracts": role["contracts"],
        "languages": [],
        "notes": [],
    }


SOURCE = {"listings": ashby_listings, "enrich": ashby_enrich, "opens_job_page": False}
