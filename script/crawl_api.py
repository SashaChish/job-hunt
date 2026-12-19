"""The two calls the shortlist makes to the dashboard: start a run, and report how it went.

The dashboard is the memory of the shortlist. A run takes its rules and the postings already judged from it at
the start, and gives it what it found at the end. Standard library only, like the rest of the script.
"""
import http.client
import json
import urllib.error
import urllib.request

START_PATH = "/api/crawl/start"
RESULT_PATH = "/api/crawl/result"
START_TIMEOUT_SECONDS = 30
# A first run reports every open match and thousands of judged postings.
RESULT_TIMEOUT_SECONDS = 120
_server = None
_token = None


class CrawlRejected(Exception):
    """The dashboard refused the run, or could not be reached. The message says which."""


def configure(server, token):
    """The dashboard to call, and the token it asks for. Both come from the environment the dashboard starts the script with."""
    global _server, _token
    _server, _token = server, token


def start(pid, day):
    """Asks the dashboard to open a run. The answer holds what the run needs: its run id, the rules, the postings judged
    before and the last exchange rates."""
    return _call(START_PATH, start_body(pid, day), START_TIMEOUT_SECONDS)


def finish(run_id, outcome, detail, report=None, exchange_rates=None):
    """Reports how a run ended. A run that found nothing sends only how it ended; the report and the rates come beside it."""
    _call(RESULT_PATH, result_body(run_id, outcome, detail, report, exchange_rates), RESULT_TIMEOUT_SECONDS)


def start_body(pid, day):
    """What a run sends when it starts: its pid, so the dashboard can tell its process, and the day of its run."""
    return {"pid": pid, "day": day}


def result_body(run_id, outcome, detail, report=None, exchange_rates=None):
    """What a run sends when it ends. The report is a part of its own: the dashboard reads it under that name."""
    body = {"runId": run_id, "outcome": outcome, "detail": detail}
    if report is not None:
        body["report"] = report
    if exchange_rates:
        body["exchangeRates"] = exchange_rates
    return body


def _call(path, body, timeout):
    if _server is None:
        raise CrawlRejected("the dashboard was not configured: call configure() first")
    request = urllib.request.Request(
        _server.rstrip("/") + path,
        data=json.dumps(body).encode("utf-8"),
        headers={"Authorization": "Bearer " + _token, "Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            return json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as error:
        answer = error.read().decode("utf-8", errors="replace")[:300]
        raise CrawlRejected(f"the dashboard answered {error.code} to {path}: {answer}") from None
    except (urllib.error.URLError, http.client.HTTPException, OSError, ValueError) as error:
        raise CrawlRejected(f"the dashboard at {_server} could not be reached for {path}: {type(error).__name__}: {error}") from None
