"""What the boards of the companies' own career pages share: Greenhouse, Lever and Ashby each serve the job boards of
the companies the owner lists, and their roles have the same shape."""
import re
import time
import urllib.error

import vocab
from boards.common import CONNECTION_ERRORS, RETRY_PAUSE_SECONDS, ROW_ERRORS, board_settings, build_role, feed_work_mode, fetch_json, rows_to_roles

CAREER_WORK_MODES = {"remote": "remote", "hybrid": "hybrid", "onsite": "onsite", "on-site": "onsite"}
CAREER_PAUSE_SECONDS = 1
CAREER_RETRIES = 2


def career_mode(workplace, location_text):
    """Remote, hybrid or on-site: the page's own field when it has one, otherwise the wording of the location."""
    mode = CAREER_WORK_MODES.get(str(workplace or "").lower().replace("_", "-"))
    if mode:
        return mode
    if re.search(r"\bhybrid\b", location_text, re.IGNORECASE):
        return "hybrid"
    if re.search(r"remot|home[- ]?based|anywhere|work from home", location_text, re.IGNORECASE):
        return "remote"
    return "onsite"


def career_cities(location_text, work_mode, config):
    """The cities the owner accepts for the work mode of a role that its location text names, matched however they are
    spelled ("Krakow, Poland" names Kraków): the hybrid cities for a hybrid role, the on-site ones for an on-site role."""
    location = config["location"]
    accepted = {"hybrid": location["hybrid_cities"], "onsite": location["onsite_cities"]}.get(work_mode, [])
    return [city for city in accepted if vocab.title_has(location_text, city)]


def career_role(
    *,
    source,
    source_id,
    company,
    title,
    location_text,
    workplace,
    posted,
    url,
    listing_id,
    # What a pay range comes to a month in PLN, and its text, for each contract of the posting.
    salaries,
    closes_on,
    ad_text,
    detail_ref,
    config,
):
    """A role on a company's own career page: no level field (the title gives it), and a remote role counts only
    when its location is open to an accepted region."""
    work_mode = career_mode(workplace, location_text)
    if work_mode == "remote":
        work_mode = feed_work_mode("remote", location_text, config)
    bounds = [bound for bound, _ in salaries if bound is not None]
    return dict(
        build_role(
            source=source,
            source_id=source_id,
            listing_id=listing_id,
            title=title,
            company=company,
            work_mode=work_mode,
            cities=career_cities(location_text, work_mode, config),
            seniorities=[],
            salary_from=max(bounds) if bounds else None,
            salary_text="; ".join(text for _, text in salaries if text),
            url=url,
            detail_ref=detail_ref,
            musts=[],
        ),
        posted_on=posted,
        closes_on=closes_on,
        ad_text=ad_text,
        notes=[f"posted {posted.day} {posted:%b %Y}"] if posted else [],
    )


def career_listings(kind, constants, to_role, config):
    """Read every company's own job board. A company page that cannot be read is reported; the others still run."""
    source_config = board_settings(config, kind, constants)
    roles, notes, read = [], [], 0
    for token, company in source_config["companies"].items():
        suffix = f"{source_config.get('path', '')}{source_config.get('query', '')}"
        try:
            jobs = fetch_career_board(kind, token, source_config, suffix)
            board_roles, problems = rows_to_roles(jobs, lambda job: to_role(token, company, job, config))
            roles.extend(board_roles)
            notes.extend(f"{company}: {problem}" for problem in problems)
            read += 1
        except CONNECTION_ERRORS + ROW_ERRORS as error:
            notes.append(f"{company}: page could not be read ({type(error).__name__})")
        time.sleep(CAREER_PAUSE_SECONDS)
    if source_config["companies"] and not read:
        raise ValueError(f"none of the {len(source_config['companies'])} company pages could be read")
    return roles, notes


def fetch_career_board(kind, token, source_config, suffix):
    """A company's job list; some companies are served by a second host, tried when the first does not know them."""
    for api_url in [source_config["api_url"]] + list(source_config.get("fallback_api_urls") or []):
        try:
            return fetch_career_jobs(kind, f"{api_url}/{token}{suffix}")
        except urllib.error.HTTPError:
            continue
    return fetch_career_jobs(kind, f"{source_config['api_url']}/{token}{suffix}")


def fetch_career_jobs(kind, url):
    """A company's job list, asked again when the service answers with something else (seen once, probably a rate limit)."""
    for attempt in range(CAREER_RETRIES + 1):
        payload = fetch_json(url)
        try:
            return to_career_jobs(kind, payload)
        except ValueError:
            if attempt == CAREER_RETRIES:
                raise ValueError(f"unexpected answer: {str(payload)[:120]}") from None
            time.sleep(RETRY_PAUSE_SECONDS * (attempt + 1))


def to_career_jobs(kind, payload):
    if kind == "greenhouse" and isinstance(payload.get("jobs"), list):
        return payload["jobs"]
    if kind == "lever" and isinstance(payload, list):
        return payload
    if kind == "ashby" and isinstance(payload.get("jobs"), list):
        return payload["jobs"]
    raise ValueError("unexpected page format")
