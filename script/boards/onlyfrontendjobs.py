"""OnlyFrontendJobs: an RSS feed whose summary of each role holds all the reader needs, so no job page is opened."""
import xml.etree.ElementTree as ElementTree
from email.utils import parsedate_to_datetime

import matching
import pay
from boards.common import board_settings, build_role, feed_work_mode, fetch_text, rows_to_roles

NAME = "OnlyFrontendJobs"
KEY = "onlyfrontendjobs"
# What the reader is built around; a row of the search rules with the key of the board may override one.
CONSTANTS = {"feed_url": "https://www.onlyfrontendjobs.com/feed.xml"}


def feed_date(value):
    """The date of an RSS publication date such as "Mon, 14 Dec 2026 09:00:00 +0000", or None."""
    try:
        return parsedate_to_datetime(value).date() if value else None
    except (TypeError, ValueError):
        return None


def feed_title(title, location):
    """Split an RSS title such as "Senior Frontend Engineer — Plentific (Remote - Europe)" into role and company. A title
    that names no company is malformed: the feed says it nowhere else, and roles without one would share one company."""
    if "—" not in title:
        raise ValueError("the title names no company")
    role_title, company = title.split("—", 1)
    company = company.strip()
    location_suffix = f"({location})"
    if company.endswith(location_suffix):
        return role_title.strip(), company[: -len(location_suffix)].strip()
    return role_title.strip(), company.strip()


def onlyfrontendjobs_role(item, config):
    """A role of the RSS feed. The feed gives no level and, for a hybrid role, one place: the city it names."""
    categories = [category.text or "" for category in item.findall("category")]
    tag, location = (categories[0].lower(), categories[1]) if len(categories) >= 2 else ("", "")
    title, company = feed_title(item.findtext("title") or "", location)
    summary = (item.findtext("description") or "").split("📍")[0].strip()
    salary_from, salary_text = pay.foreign_salary_monthly_pln(summary, config["exchange_rates"])
    role = build_role(
        source="OnlyFrontendJobs",
        source_id="ofj",
        listing_id=item.findtext("guid") or item.findtext("link"),
        title=title,
        company=company,
        work_mode=feed_work_mode(tag, location, config),
        cities=[location.split(",")[0].strip()] if tag == "hybrid" and location else [],
        seniorities=[],
        salary_from=salary_from,
        salary_text=salary_text,
        url=item.findtext("link"),
        detail_ref="",
        musts=matching.ad_musts(f"{title}. {summary}", config["role"], config["cv"]["skills"]),
    )
    role["summary"] = summary
    role["posted_on"] = feed_date(item.findtext("pubDate"))
    return role


def onlyfrontendjobs_listings(config, is_first_run):
    """Read the RSS feed: its 50 newest roles each carry a summary with location, years, stack and pay."""
    feed = ElementTree.fromstring(fetch_text(board_settings(config, KEY, CONSTANTS)["feed_url"]))
    return rows_to_roles(list(feed.iter("item")), lambda item: onlyfrontendjobs_role(item, config))


def onlyfrontendjobs_enrich(role, config):
    """Everything needed is already in the feed summary, so no job page is opened."""
    return {
        "musts": role["musts"],
        "requirement_text": role["summary"],
        "ad_text": role["summary"],
        "contracts": role["contracts"],
        "languages": [],
        "notes": [],
    }


SOURCE = {"listings": onlyfrontendjobs_listings, "enrich": onlyfrontendjobs_enrich, "opens_job_page": False}
