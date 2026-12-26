"""Readers for the job boards. Each returns listings in the shared role shape and enriches one with its details."""
import datetime
import gzip
import http.client
import json
import re
import socket
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ElementTree
import zlib
from email.utils import parsedate_to_datetime
from html import unescape

import matching
import pay
import vocab

REQUEST_TIMEOUT_SECONDS = 120
REQUEST_RETRIES = 3
RETRY_PAUSE_SECONDS = 5
# The longest a "too many requests" answer is waited for, whatever its Retry-After asks.
MAX_RETRY_AFTER_SECONDS = 60
REQUEST_PAUSE_SECONDS = 1
USER_AGENT = "job-shortlist/1.0"
# socket.timeout is TimeoutError only from Python 3.10 on.
CONNECTION_ERRORS = (urllib.error.URLError, TimeoutError, socket.timeout, http.client.HTTPException, ConnectionError)
TOO_MANY_REQUESTS = 429
ROW_ERRORS = (KeyError, TypeError, ValueError, AttributeError, IndexError)
NOFLUFFJOBS_STATE_PATTERN = re.compile(r'<script id="serverApp-state" type="application/json">(.*?)</script>', re.S)
DATE_PREFIX = re.compile(r"\d{4}-\d{2}-\d{2}")
EXCHANGE_RATES_URL = "https://api.nbp.pl/api/exchangerates/tables/a/?format=json"

# What each reader is built around. What the owner sets is the board's row of the search rules; these are constants,
# and a row with the key of the board may override one, as a check does that points a board at a listener.
BOARD_CONSTANTS = {
    "nofluffjobs": {
        "search_url": "https://nofluffjobs.com/pl",
        "max_result_pages": 5,
        "job_url_format": "https://nofluffjobs.com/pl/job/{slug}",
        "job_page_url_format": "https://nofluffjobs.com/job/{slug}",
    },
    "justjoin": {
        "api_url": "https://justjoin.it/api/candidate-api/offers",
        "job_url_format": "https://justjoin.it/job-offer/{slug}",
        # A bound of the pages a run reads, like the page limits of the other boards: a run after the first does not ask
        # for offers published before it. It is not a rule of age, as the window of what is judged is the dashboard's.
        "lookback_days": 10,
        "page_size": 100,
        "max_pages": 50,
    },
    "onlyfrontendjobs": {"feed_url": "https://www.onlyfrontendjobs.com/feed.xml"},
    "solidjobs": {"api_url": "https://solid.jobs/public-api/offers/IT", "campaign": "job-shortlist", "page_size": 500},
    "bulldogjob": {
        "listing_url": "https://bulldogjob.pl/companies/jobs/s",
        "job_url_format": "https://bulldogjob.pl/companies/jobs/{slug}",
        "page_size": 50,
        "max_pages": 12,
    },
    "pracuj": {"search_url": "https://www.pracuj.pl/praca", "page_size": 50, "max_pages": 3},
    "theprotocol": {
        "search_url": "https://theprotocol.it/praca",
        "max_pages": 4,
        "job_url_format": "https://theprotocol.it/praca/{slug}",
    },
    "luxoft": {
        "listing_url": "https://career.luxoft.com/jobs",
        "job_url_format": "https://career.luxoft.com{path}",
        "company": "Luxoft",
        "page_size": 100,
        "max_pages": 3,
    },
    "greenhouse": {"api_url": "https://boards-api.greenhouse.io/v1/boards", "path": "/jobs"},
    "lever": {
        "api_url": "https://api.lever.co/v0/postings",
        "query": "?mode=json",
        "fallback_api_urls": ["https://api.eu.lever.co/v0/postings"],
    },
    "ashby": {"api_url": "https://api.ashbyhq.com/posting-api/job-board", "query": "?includeCompensation=true"},
}


def board_settings(config, key):
    """A board's settings: what the owner set, over the constants its reader is built around."""
    return dict(BOARD_CONSTANTS[key], **config.get(key, {}))


def fetch_text_once(url):
    request = urllib.request.Request(
        url,
        headers={"Accept-Encoding": "gzip, deflate", "User-Agent": USER_AGENT},
    )
    with urllib.request.urlopen(request, timeout=REQUEST_TIMEOUT_SECONDS) as response:
        body = response.read()
        encoding = response.headers.get("Content-Encoding", "")
    if encoding == "gzip":
        body = gzip.decompress(body)
    elif encoding == "deflate":
        body = zlib.decompress(body)
    return body.decode("utf-8")


def retry_after_seconds(value):
    """The seconds a Retry-After header asks to wait, given in seconds or as a date, or None when it says neither."""
    value = (value or "").strip()
    if value.isdecimal():
        return int(value)
    try:
        moment = parsedate_to_datetime(value)
    except (TypeError, ValueError, IndexError):
        return None
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=datetime.timezone.utc)
    return max(0, (moment - datetime.datetime.now(datetime.timezone.utc)).total_seconds())


def retry_pause(error, retry):
    """How long to wait before asking again: what a "too many requests" answer asks for in Retry-After, at most
    MAX_RETRY_AFTER_SECONDS, and otherwise a pause that grows with each retry."""
    if isinstance(error, urllib.error.HTTPError) and error.code == TOO_MANY_REQUESTS and error.headers is not None:
        asked = retry_after_seconds(error.headers.get("Retry-After"))
        if asked is not None:
            return min(asked, MAX_RETRY_AFTER_SECONDS)
    return RETRY_PAUSE_SECONDS * (retry + 1)


def fetch_text(url):
    """Fetch a URL as text, retrying when the connection stalls or is cut off part-way."""
    for retry in range(REQUEST_RETRIES + 1):
        try:
            return fetch_text_once(url)
        except CONNECTION_ERRORS as error:
            # A "not found" or "forbidden" answer is final, retrying it only delays the report; "too many requests" is not.
            is_final_answer = isinstance(error, urllib.error.HTTPError) and error.code < 500 and error.code != TOO_MANY_REQUESTS
            if retry == REQUEST_RETRIES or is_final_answer:
                raise
            print(
                f"Connection problem ({type(error).__name__}), retry {retry + 1} of {REQUEST_RETRIES}: {url}",
                file=sys.stderr,
                flush=True,
            )
            time.sleep(retry_pause(error, retry))


def fetch_json(url):
    return json.loads(fetch_text(url))


def text_values(values):
    """The texts of a list that say something: a missing, empty or non-text value is left out, so the report holds
    lists of strings only."""
    return [value for value in values or [] if isinstance(value, str) and value.strip()]


def required_text(value, name):
    """A text a role cannot be shown without. A listing that lacks it is malformed, and rows_to_roles counts it so."""
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"the listing has no {name}")
    return value


def build_role(
    source, source_id, listing_id, title, company, work_mode, cities, seniorities, salary_from, salary_text, url, detail_ref, musts
):
    """A listing in the shared role shape, with the types the report of a run must have: a listing without an id, a
    title, a company or a link is malformed, and a list keeps only its texts."""
    if listing_id is None or not str(listing_id).strip():
        raise ValueError("the listing has no id")
    title, company, url = required_text(title, "title"), required_text(company, "company"), required_text(url, "link")
    return {
        "source": source,
        "id": f"{source_id}:{listing_id}",
        "role_key": f"{source_id}:{company}|{title}",
        "title": title,
        "company": company,
        "work_mode": work_mode,
        "cities": text_values(cities),
        "seniorities": text_values(seniorities),
        "levels": set(),
        "salary_from": salary_from,
        "contracts": text_values([salary_text]),
        "url": url,
        "detail_ref": detail_ref,
        "musts": text_values(musts),
        "matched": [],
        "missing": [],
        "is_polish": False,
        "notes": [],
        "closes_on": None,
        "identity": matching.role_identity(company, title),
    }


def rows_to_roles(rows, to_role):
    """Convert listings one by one, so one malformed listing is reported instead of failing the whole board."""
    roles, malformed = [], 0
    for row in rows:
        try:
            roles.append(to_role(row))
        except ROW_ERRORS:
            malformed += 1
    return roles, [f"{malformed} malformed listing(s) could not be read"] if malformed else []


def iso_date(value):
    """The date an ISO timestamp starts with, or None."""
    match = DATE_PREFIX.match(value or "")
    return datetime.date.fromisoformat(match.group()) if match else None


def epoch_date(milliseconds):
    """The UTC date of a timestamp in milliseconds, or None."""
    return datetime.datetime.fromtimestamp(milliseconds / 1000, datetime.timezone.utc).date() if isinstance(milliseconds, (int, float)) else None


def feed_date(value):
    """The date of an RSS publication date such as "Mon, 14 Dec 2026 09:00:00 +0000", or None."""
    try:
        return parsedate_to_datetime(value).date() if value else None
    except (TypeError, ValueError):
        return None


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
        url=board_settings(config, "nofluffjobs")["job_url_format"].format(slug=posting["url"]),
        detail_ref=posting["url"],
        musts=[],
    )
    role["levels"] = set().union(*(vocab.levels_of_tag(level) for level in seniorities)) if seniorities else set()
    role["posted_on"] = epoch_date(posting.get("posted"))
    return role


def nofluffjobs_listings(config, is_first_run):
    """Read the search page, whose embedded results already hold salary, location and level for each posting."""
    source_config = board_settings(config, "nofluffjobs")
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
    posting = nofluffjobs_posting(fetch_text(board_settings(config, "nofluffjobs")["job_page_url_format"].format(slug=role["detail_ref"])))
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


def justjoin_role(offer, config):
    salary_from, contracts = pay.justjoin_salary(offer.get("employmentTypes") or [])
    locations = offer.get("locations") or []
    closes_on = iso_date(offer.get("expiredAt"))
    office_days = (offer.get("hybridWorkSchedule") or {}).get("officeDays")
    listing_notes = []
    if closes_on:
        listing_notes.append(f"closes {closes_on.day} {closes_on:%b %Y}")
    if office_days is not None:
        listing_notes.append(f"{office_days} office day{'s' if office_days != 1 else ''} a week")
    seniorities = [offer.get("experienceLevel")]
    role = build_role(
        source="JustJoin.it",
        source_id="jj",
        listing_id=offer["guid"],
        title=offer["title"],
        company=offer["companyName"],
        work_mode=offer.get("workplaceType"),
        cities=sorted({location["city"] for location in locations if location.get("city")}),
        seniorities=seniorities,
        salary_from=salary_from,
        salary_text="; ".join(contracts),
        url=board_settings(config, "justjoin")["job_url_format"].format(slug=offer["slug"]),
        detail_ref=offer["slug"],
        musts=[skill["name"] for skill in offer.get("requiredSkills") or []],
    )
    role["levels"] = vocab.levels_of_tag(seniorities[0]) if seniorities[0] else set()
    role["languages"] = offer.get("languages") or []
    role["closes_on"] = closes_on
    role["posted_on"] = iso_date(offer.get("lastPublishedAt")) or iso_date(offer.get("publishedAt"))
    role["notes"] = listing_notes
    return role


def justjoin_listings(config, is_first_run):
    """Read the offers page by page, each page pointing to the next, up to max_pages. A page that points back to one
    already read ends the reading, so a board that repeats its pages cannot keep a run reading."""
    source_config = board_settings(config, "justjoin")
    params = {
        "categories": ",".join(config["justjoin"]["categories"]),
        "sortBy": "publishedAt",
        "orderBy": "descending",
        "itemsCount": source_config["page_size"],
    }
    if not is_first_run:
        lookback_start = datetime.date.today() - datetime.timedelta(days=source_config["lookback_days"])
        params["publishedAfter"] = lookback_start.isoformat()
    offers, notes, cursor, cursors_read = [], [], 0, set()
    for _ in range(source_config["max_pages"]):
        page = fetch_json(f"{source_config['api_url']}?{urllib.parse.urlencode(params)}&from={cursor}")
        offers.extend(page.get("data") or [])
        next_cursor = ((page.get("meta") or {}).get("next") or {}).get("cursor")
        if not page.get("data") or next_cursor is None:
            break
        cursors_read.add(cursor)
        if next_cursor in cursors_read:
            notes.append("the next page pointed back to one already read; the reading stopped there")
            break
        cursor = next_cursor
        time.sleep(REQUEST_PAUSE_SECONDS)
    else:
        notes.append(f"stopped at {source_config['max_pages']} pages; some offers were missed")
    roles, malformed = rows_to_roles(offers, lambda offer: justjoin_role(offer, config))
    return roles, notes + malformed


def justjoin_enrich(role, config):
    """Return a JustJoin.it job page's data: ad text, contract lines and required languages."""
    details = fetch_json(f"{board_settings(config, 'justjoin')['api_url']}/{role['detail_ref']}")
    ad_text = matching.plain_text(details.get("body"))
    return {
        "musts": role["musts"],
        "requirement_text": ad_text,
        "ad_text": ad_text,
        "contracts": pay.justjoin_salary(details.get("employmentTypes") or [])[1],
        "languages": details.get("languages") or [],
        "notes": [],
    }


def feed_work_mode(tag, location, config):
    """Remote counts only when the location says the role is open to an accepted region; other tags keep their name."""
    if tag != "remote":
        return tag
    accepted = set(vocab.region_words(config["location"]["remote_regions"]))
    if accepted.intersection(vocab.tokens(location)) or vocab.names_in(location, config["location"]["remote_words"]):
        return "remote"
    return "restricted"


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
    feed = ElementTree.fromstring(fetch_text(board_settings(config, "onlyfrontendjobs")["feed_url"]))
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


SOLIDJOBS_LANGUAGE_CODES = {
    "polski": "pl", "angielski": "en", "niemiecki": "de", "francuski": "fr", "hiszpanski": "es", "wloski": "it",
    "niderlandzki": "nl", "czeski": "cs", "slowacki": "sk", "wegierski": "hu", "rumunski": "ro", "turecki": "tr",
    "portugalski": "pt", "szwedzki": "sv", "norweski": "no", "dunski": "da", "finski": "fi", "chinski": "zh",
    "japonski": "ja", "arabski": "ar", "ukrainski": "ua", "rosyjski": "ru", "bialoruski": "be",
}
SOLIDJOBS_URL_CODE = re.compile(r"/o/([^/?#]+)")
NEXT_DATA_PATTERN = re.compile(r'<script[^>]+id="__NEXT_DATA__"[^>]*>(.*?)</script>', re.S)
BULLDOGJOB_TEXT_FIELDS = ("details", "requirements", "offer", "howWeCode", "howWeManage", "howWeTest", "recruitmentProcess")


def solidjobs_role(job, config):
    """A SolidJobs offer: the listing already carries the whole ad, the pay for each contract and the languages."""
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
    """Read the offers of every category the owner chose, one request for each; SolidJobs documents this API for
    public use. An offer that several categories list is read once."""
    source_config = board_settings(config, "solidjobs")
    offers = {}
    for category in config["solidjobs"]["categories"]:
        if offers:
            time.sleep(REQUEST_PAUSE_SECONDS)
        params = {
            "campaign": source_config["campaign"],
            "pageIndex": 0,
            "pageSize": source_config["page_size"],
            "sortActive": "validFrom",
            "sortDirection": "desc",
            "search.categories": category,
        }
        jobs = fetch_json(f"{source_config['api_url']}?{urllib.parse.urlencode(params)}").get("jobs")
        if not isinstance(jobs, list):
            raise ValueError("SolidJobs returned no offers list")
        for job in jobs:
            offers.setdefault(job.get("jobOfferKey") or len(offers), job)
    return rows_to_roles(list(offers.values()), lambda job: solidjobs_role(job, config))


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
        url=job.get("redirectTo") or board_settings(config, "bulldogjob")["job_url_format"].format(slug=urllib.parse.quote(slug)),
        detail_ref=slug,
        musts=[tag["name"] if isinstance(tag, dict) else tag for tag in job.get("technologyTags") or []],
    )
    role["levels"] = vocab.levels_of_tag(seniority) if seniority else set()
    return role


def bulldogjob_listings(config, is_first_run):
    """Read every listing page for the accepted levels; cards carry no date, so new offers are known by their id."""
    source_config = board_settings(config, "bulldogjob")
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
    html = fetch_text(board_settings(config, "bulldogjob")["job_url_format"].format(slug=urllib.parse.quote(role["detail_ref"])))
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


def next_page_props(html, source):
    """The JSON a page embeds for its own scripts: `__NEXT_DATA__` → `props.pageProps`."""
    match = NEXT_DATA_PATTERN.search(html)
    if not match:
        raise ValueError(f"{source} page has no embedded data")
    return json.loads(match.group(1)).get("props", {}).get("pageProps") or {}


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


def section_texts(sections):
    """The plain text of a job page's sections (title and items, comma-separated)."""
    return [section.get("plainText") or "" for section in sections or [] if isinstance(section, dict)]


def allowed_cities(names, config):
    """The hybrid cities the owner accepts among a list of city names, matched however they are spelled ("Krakow" names Kraków)."""
    wanted = {}
    for city in config["location"]["hybrid_cities"]:
        wanted.setdefault(vocab.spell_key(city), city)
    return sorted({wanted[vocab.spell_key(name)] for name in names if name and vocab.spell_key(name) in wanted})


def expected_technologies(data):
    """The technology names a job page lists as expected."""
    return [item["name"] for item in (data.get("technologies") or {}).get("expected") or [] if isinstance(item, dict) and item.get("name")]


# The contracts of Pracuj.pl by their folded name, as the reader looks them up.
PRACUJ_CONTRACTS = {"kontrakt b2b": "B2B", "umowa o prace": "UoP", "umowa zlecenie": "Zlecenie", "umowa o dzielo": "Dzieło"}
PRACUJ_WORK_MODES = {"praca zdalna": "remote", "praca hybrydowa": "hybrid", "praca stacjonarna": "onsite", "praca mobilna": "onsite"}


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
    source_config = board_settings(config, "pracuj")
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


PROTOCOL_WORK_MODES = (("zdaln", "remote"), ("remote", "remote"), ("hybri", "hybrid"), ("stacjon", "onsite"), ("office", "onsite"))


def protocol_role(offer, config):
    """One ad on theprotocol.it: the listing carries pay per contract, work mode, city, level, technologies and the ad's language."""
    folded_modes = [vocab.fold(mode) for mode in offer.get("workModes") or []]
    work_mode = next((mode for word, mode in PROTOCOL_WORK_MODES if any(word in folded for folded in folded_modes)), "onsite")
    cities = [city for city in dict.fromkeys(place.get("city") for place in offer.get("workplace") or []) if city]
    salary_from, lines = pay.protocol_salary(offer.get("typesOfContracts"))
    seniorities = [level for level in (str((item or {}).get("value") or "").title() for item in offer.get("positionLevels") or []) if level]
    role = build_role(
        source="theprotocol.it",
        source_id="tp",
        listing_id=offer["id"],
        title=offer["title"],
        company=offer.get("employer") or "theprotocol.it offer",
        work_mode=work_mode,
        cities=[] if work_mode == "remote" else cities,
        seniorities=seniorities,
        salary_from=salary_from,
        salary_text="; ".join(lines),
        url=board_settings(config, "theprotocol")["job_url_format"].format(slug=offer["offerUrlName"]),
        detail_ref=offer["offerUrlName"],
        musts=offer.get("technologies") or [],
    )
    role["levels"] = set().union(*(vocab.levels_of_tag(level) for level in seniorities)) if seniorities else set()
    role["posted_on"] = iso_date(offer.get("publicationDateUtc"))
    return role


def protocol_listings(config, is_first_run):
    """Search for each keyword and read its result pages. Only the keyword narrows the list; a page holds 50 ads."""
    source_config = board_settings(config, "theprotocol")
    offers, notes = {}, []
    for keyword in config["theprotocol"]["keywords"]:
        for page_number in range(1, source_config["max_pages"] + 1):
            params = {"kw": keyword, "pageNumber": page_number}
            props = next_page_props(fetch_text(f"{source_config['search_url']}?{urllib.parse.urlencode(params)}"), "theprotocol.it")
            response = props.get("offersResponse") or {}
            if not isinstance(response.get("offers"), list):
                raise ValueError("theprotocol.it search page has no offers list")
            for offer in response["offers"]:
                offers.setdefault(offer.get("id") or len(offers), offer)
            page = response.get("page") or {}
            if page.get("number") != page_number:
                if (page.get("count") or 1) > 1:
                    notes.append(f"“{keyword}” has {page['count']} pages and page {page_number} could not be read; some ads were missed")
                break
            if page_number >= int(page.get("count") or 1):
                break
            time.sleep(REQUEST_PAUSE_SECONDS)
        else:
            notes.append(f"“{keyword}” has more than {source_config['max_pages']} pages; some ads were missed")
    roles, malformed = rows_to_roles(list(offers.values()), lambda offer: protocol_role(offer, config))
    return roles, notes + malformed


def protocol_enrich(role, config):
    """Return a theprotocol.it job page's data: the whole ad, the expected technologies and the closing date."""
    offer = next_page_props(fetch_text(board_settings(config, "theprotocol")["job_url_format"].format(slug=role["detail_ref"])), "theprotocol.it job").get("offer")
    if not isinstance(offer, dict):
        raise ValueError("theprotocol.it job page has no ad")
    ad_text = matching.plain_text(*section_texts(offer.get("textSections")))
    publication = offer.get("publicationDetails") or {}
    return {
        "musts": expected_technologies(offer) or role["musts"],
        "requirement_text": ad_text,
        "ad_text": ad_text,
        "contracts": role["contracts"],
        "languages": [],
        "notes": [],
        "closes_on": iso_date(publication.get("archivizationDateUtc")),
        "posted_on": iso_date(publication.get("dateOfInitialPublicationUtc")),
        "ad_in_polish": offer.get("language") == "pl",
    }


LUXOFT_CARD_PATTERN = re.compile(r'<a\b[^>]*class="[^"]*jobs__list__job(?![\w-])[^"]*"[^>]*>.*?</a>', re.S)
LUXOFT_CARD_DATA = re.compile(r"\bdata-job='([^']*)'")
LUXOFT_POSTING_PATTERN = re.compile(r'<script[^>]+application/ld\+json[^>]*>(.*?)</script>', re.S)


def luxoft_cards(html):
    """The ads of one Luxoft listing page, from the JSON each card carries."""
    cards = []
    for card in LUXOFT_CARD_PATTERN.findall(html):
        match = LUXOFT_CARD_DATA.search(card)
        if match:
            cards.append(json.loads(unescape(match.group(1))))
    return cards


def luxoft_role(job, config):
    """A Luxoft ad card: title, subtitle (the stack), city. Cards carry no date and do not say hybrid or on-site."""
    source_config = board_settings(config, "luxoft")
    subtitle = (job.get("subtitle") or "").strip()
    title = f"{job['title']} ({subtitle})" if subtitle else job["title"]
    city = (job.get("city") or "").strip()
    location_text = f"{city} {job.get('location') or ''}"
    if re.search(r"remot", city, re.IGNORECASE):
        work_mode, cities = feed_work_mode("remote", location_text, config), []
    else:
        cities = [city] if city else []
        work_mode = "hybrid" if allowed_cities(cities, config) else "onsite"
    return build_role(
        source="Luxoft",
        source_id="lx",
        listing_id=job["url"],
        title=title,
        company=source_config["company"],
        work_mode=work_mode,
        cities=cities,
        seniorities=[],
        salary_from=None,
        salary_text="",
        url=source_config["job_url_format"].format(path=job["url"]),
        detail_ref=job["url"],
        musts=[],
    )


def luxoft_listings(config, is_first_run):
    """Search the list for each keyword. Cards carry no date, so a new ad is known by its address."""
    source_config = board_settings(config, "luxoft")
    jobs, notes = {}, []
    for keyword in config["luxoft"]["keywords"]:
        for page_number in range(1, source_config["max_pages"] + 1):
            params = {"perPage": source_config["page_size"], "page": page_number, "keyword": keyword}
            page = luxoft_cards(fetch_text(f"{source_config['listing_url']}?{urllib.parse.urlencode(params)}"))
            if not page:
                break
            for job in page:
                jobs.setdefault(job["url"], job)
            if len(page) < source_config["page_size"]:
                break
            time.sleep(REQUEST_PAUSE_SECONDS)
        else:
            notes.append(f"“{keyword}” has more than {source_config['max_pages']} pages; some ads were missed")
    roles, malformed = rows_to_roles(list(jobs.values()), lambda job: luxoft_role(job, config))
    return roles, notes + malformed


def luxoft_posting(html):
    """The JobPosting data a Luxoft job page carries for search engines."""
    for match in LUXOFT_POSTING_PATTERN.finditer(html):
        data = json.loads(match.group(1))
        for item in data if isinstance(data, list) else [data]:
            if isinstance(item, dict) and item.get("@type") == "JobPosting":
                return item
    raise ValueError("Luxoft job page has no posting data")


def luxoft_enrich(role, config):
    """Return a Luxoft job page's data: the ad text, the posting date and, for a remote ad, where it may be done from."""
    posting = luxoft_posting(fetch_text(board_settings(config, "luxoft")["job_url_format"].format(path=role["detail_ref"])))
    ad_text = matching.plain_text(
        *(posting.get(field) for field in ("description", "responsibilities", "skills", "experienceRequirements"))
    )
    posted = iso_date(posting.get("datePosted"))
    notes = [f"posted {posted.day} {posted:%b %Y}"] if posted else []
    details = {
        "musts": matching.ad_musts(ad_text, config["role"], config["cv"]["skills"]),
        "requirement_text": ad_text,
        "ad_text": ad_text,
        "contracts": [],
        "languages": [],
        "notes": notes,
        "posted_on": posted,
    }
    if posting.get("jobLocationType") == "TELECOMMUTE":
        allowed_from = (posting.get("applicantLocationRequirements") or {}).get("name") or ""
        details.update(work_mode=feed_work_mode("remote", allowed_from, config), cities=[])
    elif role["work_mode"] == "hybrid":
        notes.append(f"office in {role['cities'][0]}; Luxoft states neither hybrid nor on-site")
    return details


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
    return career_listings("greenhouse", "Greenhouse", greenhouse_role, config)


def greenhouse_enrich(role, config):
    """Read the job page: Greenhouse lists titles and places only, the ad text is on each job's own page."""
    token, job_id = role["detail_ref"]
    job = fetch_json(f"{board_settings(config, 'greenhouse')['api_url']}/{token}/jobs/{job_id}?content=true")
    ad_text = matching.plain_text(job.get("content"))
    return {
        "musts": matching.ad_musts(ad_text, config["role"], config["cv"]["skills"]),
        "requirement_text": ad_text,
        "ad_text": ad_text,
        "contracts": role["contracts"],
        "languages": [],
        "notes": [],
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
    return career_listings("lever", "Lever", lever_role, config)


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
    return career_listings("ashby", "Ashby", ashby_role, config)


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


def career_listings(kind, source, to_role, config):
    """Read every company's own job board. A company page that cannot be read is reported; the others still run."""
    source_config = board_settings(config, kind)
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


# What a run needs of the search rules. The settings of the owner are one row per board that has some, and one row
# per section of the general rules. A board's address and page limits are constants (BOARD_CONSTANTS) that such a
# row may override, and exchange_rates is added by the run from what the bank published.
SETTINGS_KEYS = (
    "nofluffjobs", "justjoin", "solidjobs", "pracuj", "theprotocol", "luxoft", "greenhouse", "lever", "ashby",
    "role", "location", "pay", "level", "languages", "cv", "freshness", "companies",
)

# "opens_job_page" is False for a board whose listing already holds the whole ad: the run then does not wait before
# the enrichment, since no page is asked for.
SOURCES = {
    "No Fluff Jobs": {"listings": nofluffjobs_listings, "enrich": nofluffjobs_enrich},
    "JustJoin.it": {"listings": justjoin_listings, "enrich": justjoin_enrich},
    "OnlyFrontendJobs": {"listings": onlyfrontendjobs_listings, "enrich": onlyfrontendjobs_enrich, "opens_job_page": False},
    "SolidJobs": {"listings": solidjobs_listings, "enrich": solidjobs_enrich, "opens_job_page": False},
    "Bulldogjob": {"listings": bulldogjob_listings, "enrich": bulldogjob_enrich},
    "Pracuj.pl": {"listings": pracuj_listings, "enrich": pracuj_enrich},
    "theprotocol.it": {"listings": protocol_listings, "enrich": protocol_enrich},
    "Luxoft": {"listings": luxoft_listings, "enrich": luxoft_enrich},
    "Greenhouse": {"listings": greenhouse_listings, "enrich": greenhouse_enrich},
    "Lever": {"listings": lever_listings, "enrich": lever_enrich, "opens_job_page": False},
    "Ashby": {"listings": ashby_listings, "enrich": ashby_enrich, "opens_job_page": False},
}
