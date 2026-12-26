import http.client
import json
import sys
import time
import urllib.error
import urllib.request

START_PATH = "/api/crawl/start"
RESULT_PATH = "/api/crawl/result"
START_TIMEOUT_SECONDS = 30
# A first run reports every open match and thousands of judged postings.
RESULT_TIMEOUT_SECONDS = 120
RESULT_RETRY_PAUSES_SECONDS = (5, 10, 20)
CONFLICT_STATUS = 409
_server = None
_token = None
_run_id = None
_lease = None


class CrawlRejected(Exception):
    """`status` is the HTTP status it answered with, None when it did not answer; `is_temporary`
    says that asking again may help."""

    def __init__(self, message, status=None, is_temporary=False):
        super().__init__(message)
        self.status = status
        self.is_temporary = is_temporary


def configure(server, token, run_id, lease):
    global _server, _token, _run_id, _lease
    _server, _token, _run_id, _lease = server, token, run_id, lease


def start(pid, day):
    return _call(START_PATH, start_body(_run_id, _lease, pid, day), START_TIMEOUT_SECONDS)


def finish(outcome, detail, report=None, exchange_rates=None):
    """A 409 on a retry means the dashboard closed the run with the earlier attempt, so the report
    is stored."""
    body = result_body(_run_id, _lease, outcome, detail, report, exchange_rates)
    for retry in range(len(RESULT_RETRY_PAUSES_SECONDS) + 1):
        try:
            _call(RESULT_PATH, body, RESULT_TIMEOUT_SECONDS)
            return
        except CrawlRejected as error:
            if retry and error.status == CONFLICT_STATUS:
                print("The dashboard answered 409 to the retry: it had stored the earlier attempt.", file=sys.stderr, flush=True)
                return
            if not error.is_temporary or retry == len(RESULT_RETRY_PAUSES_SECONDS):
                raise
            pause = RESULT_RETRY_PAUSES_SECONDS[retry]
            print(f"The dashboard did not take the report, retry {retry + 1} of {len(RESULT_RETRY_PAUSES_SECONDS)} in {pause} s: {error}", file=sys.stderr, flush=True)
            time.sleep(pause)


def start_body(run_id, lease, pid, day):
    return {"runId": run_id, "lease": lease, "pid": pid, "day": day}


def result_body(run_id, lease, outcome, detail, report=None, exchange_rates=None):
    """The report is a part of its own: the dashboard reads it under that name."""
    body = {"runId": run_id, "lease": lease, "outcome": outcome, "detail": detail}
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
        raise CrawlRejected(f"the dashboard answered {error.code} to {path}: {answer}", error.code, error.code >= 500) from None
    except (urllib.error.URLError, http.client.HTTPException, OSError) as error:
        raise CrawlRejected(f"the dashboard at {_server} could not be reached for {path}: {type(error).__name__}: {error}", is_temporary=True) from None
    except ValueError as error:
        raise CrawlRejected(f"the dashboard answered {path} with something that is not JSON: {error}") from None
