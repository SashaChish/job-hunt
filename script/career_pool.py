import time
import urllib.error

import matching
import run_clock
import sources
from boards import career
from boards.common import CONNECTION_ERRORS, ROW_ERRORS, board_settings

CAREER_KINDS = ("greenhouse", "lever", "ashby")
POOL_PAUSE_SECONDS = 0.5
GONE_STATUSES = (404, 410)


def candidate_tokens(company):
    words = matching.company_key(company).split()
    tokens = []
    for token in ("".join(words), "-".join(words)):
        if token and token not in tokens:
            tokens.append(token)
    return tokens


def check_page(kind, token, config):
    page_config = board_settings(config, kind, sources.BOARD_CONSTANTS[kind])
    suffix = f"{page_config.get('path', '')}{page_config.get('query', '')}"
    for api_url in [page_config["api_url"]] + list(page_config.get("fallback_api_urls") or []):
        try:
            jobs = career.fetch_career_jobs(kind, f"{api_url}/{token}{suffix}")
        except urllib.error.HTTPError as error:
            if error.code in GONE_STATUSES:
                continue
            raise
        fitting = [job for job in jobs if matching.title_failure(career.career_title(kind, job), config["role"]) is None]
        return len(jobs), len(fitting)
    return None


def paused_check(kind, token, config):
    try:
        return check_page(kind, token, config)
    finally:
        time.sleep(POOL_PAUSE_SECONDS)


def probe_candidate(candidate, config, deadline, found):
    is_complete = True
    for kind in CAREER_KINDS:
        for token in candidate_tokens(candidate["company"]):
            if run_clock.out_of_time(deadline):
                return False
            try:
                counts = paused_check(kind, token, config)
            except CONNECTION_ERRORS + ROW_ERRORS:
                is_complete = False
                break
            if counts:
                open_roles, fitting_roles = counts
                found.append(
                    {
                        "board": kind,
                        "token": token,
                        "company": candidate["company"],
                        "seenOn": candidate.get("seenOn"),
                        "openRoles": open_roles,
                        "fittingRoles": fitting_roles,
                    }
                )
                break
    return is_complete


def recheck_page(item, config):
    try:
        counts = paused_check(item["board"], item["token"], config)
    except CONNECTION_ERRORS + ROW_ERRORS:
        return None
    open_roles, fitting_roles = counts or (0, 0)
    return {"board": item["board"], "token": item["token"], "openRoles": open_roles, "fittingRoles": fitting_roles, "isGone": counts is None}


def refresh_pool(pool, config, deadline):
    probed, found, checked = [], [], []
    for candidate in pool.get("candidates") or []:
        if run_clock.out_of_time(deadline):
            break
        if probe_candidate(candidate, config, deadline, found):
            probed.append(candidate["company"])
    for item in pool.get("recheck") or []:
        if run_clock.out_of_time(deadline):
            break
        if item["board"] not in CAREER_KINDS:
            continue
        page = recheck_page(item, config)
        if page:
            checked.append(page)
    return {"probed": probed, "found": found, "checked": checked}
