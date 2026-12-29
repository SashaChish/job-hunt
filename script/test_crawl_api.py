import contextlib
import io
import json
import unittest
import urllib.error
from unittest import mock

import crawl_api


class Answer:
    def __init__(self, body):
        self.body = json.dumps(body).encode("utf-8")

    def read(self):
        return self.body

    def __enter__(self):
        return self

    def __exit__(self, *exception):
        return False


def refusal(status, text="refused"):
    return urllib.error.HTTPError("http://localhost:4321/api/crawl/result", status, text, {}, io.BytesIO(text.encode("utf-8")))


class Calls(unittest.TestCase):
    def setUp(self):
        crawl_api.configure("http://localhost:4321/", "token", 12, "lease-1")
        self.requests = []
        self.pauses = []
        sleep = mock.patch("time.sleep", self.pauses.append)
        sleep.start()
        self.addCleanup(sleep.stop)
        self.addCleanup(crawl_api.configure, None, None, None, None)

    def answer_with(self, *answers):
        remaining = list(answers)

        def urlopen(request, timeout):
            self.requests.append(request)
            answer = remaining.pop(0)
            if isinstance(answer, BaseException):
                raise answer
            return Answer(answer)

        patch = mock.patch("urllib.request.urlopen", urlopen)
        patch.start()
        self.addCleanup(patch.stop)

    def sent(self, index=0):
        return json.loads(self.requests[index].data.decode("utf-8"))

    def test_a_start_names_the_record_and_the_lease_it_was_started_with(self):
        self.answer_with({"runId": 12, "rules": {}})
        self.assertEqual(crawl_api.start(4242, "2026-12-19"), {"runId": 12, "rules": {}})
        request = self.requests[0]
        self.assertEqual(request.full_url, "http://localhost:4321/api/crawl/start")
        self.assertEqual(request.get_header("Authorization"), "Bearer token")
        self.assertEqual(self.sent(), {"runId": 12, "lease": "lease-1", "pid": 4242, "day": "2026-12-19"})

    def test_a_report_names_the_record_and_the_lease_too(self):
        self.answer_with({"stored": True})
        crawl_api.finish("ok", "1 new match", {"checked": 1}, {"USD": 4.02})
        self.assertEqual(
            self.sent(),
            {"runId": 12, "lease": "lease-1", "outcome": "ok", "detail": "1 new match", "report": {"checked": 1}, "exchangeRates": {"USD": 4.02}},
        )

    def test_the_end_of_a_run_cut_by_sleep_says_so(self):
        self.answer_with({"stored": True})
        crawl_api.finish("interrupted", "the Mac slept for 6 h 58 min during the run", slept=True)
        self.assertEqual(
            self.sent(),
            {"runId": 12, "lease": "lease-1", "outcome": "interrupted", "detail": "the Mac slept for 6 h 58 min during the run", "slept": True},
        )

    def test_a_report_is_sent_again_after_a_5xx_or_a_connection_error(self):
        self.answer_with(refusal(503), urllib.error.URLError(ConnectionRefusedError(61, "Connection refused")), {"stored": True})
        with contextlib.redirect_stderr(io.StringIO()):
            crawl_api.finish("ok", "1 new match", {"checked": 1})
        self.assertEqual(len(self.requests), 3)
        self.assertEqual(self.pauses, [5, 10])

    def test_a_report_that_cannot_be_delivered_is_given_up_after_the_last_retry(self):
        self.answer_with(*[refusal(500)] * 4)
        with contextlib.redirect_stderr(io.StringIO()), self.assertRaises(crawl_api.CrawlRejected) as raised:
            crawl_api.finish("failed", "every board is switched off")
        self.assertEqual((raised.exception.status, raised.exception.is_temporary), (500, True))
        self.assertEqual(self.pauses, list(crawl_api.RESULT_RETRY_PAUSES_SECONDS))

    def test_a_400_is_not_sent_again(self):
        self.answer_with(refusal(400, "report.matches.0.title: expected string"))
        with self.assertRaises(crawl_api.CrawlRejected) as raised:
            crawl_api.finish("ok", "1 new match", {"checked": 1})
        self.assertEqual((raised.exception.status, raised.exception.is_temporary), (400, False))
        self.assertIn("report.matches.0.title", str(raised.exception))
        self.assertEqual((len(self.requests), self.pauses), (1, []))

    def test_a_409_on_a_retry_means_the_earlier_attempt_was_stored(self):
        self.answer_with(refusal(502), refusal(409))
        log = io.StringIO()
        with contextlib.redirect_stderr(log):
            crawl_api.finish("ok", "1 new match", {"checked": 1})
        self.assertEqual(len(self.requests), 2)
        self.assertIn("it had stored the earlier attempt", log.getvalue())

    def test_a_409_on_the_first_attempt_is_a_refusal(self):
        self.answer_with(refusal(409))
        with self.assertRaises(crawl_api.CrawlRejected) as raised:
            crawl_api.finish("ok", "1 new match", {"checked": 1})
        self.assertEqual(raised.exception.status, 409)

    def test_an_answer_that_is_not_json_is_a_refusal(self):
        patch = mock.patch("urllib.request.urlopen", lambda request, timeout: mock.MagicMock(**{"__enter__.return_value.read.return_value": b"<html>"}))
        patch.start()
        self.addCleanup(patch.stop)
        with self.assertRaises(crawl_api.CrawlRejected) as raised:
            crawl_api.start(4242, "2026-12-19")
        self.assertIn("not JSON", str(raised.exception))


class Bodies(unittest.TestCase):
    def test_the_start_body(self):
        self.assertEqual(crawl_api.start_body(12, "lease-1", 4242, "2026-12-19"), {"runId": 12, "lease": "lease-1", "pid": 4242, "day": "2026-12-19"})

    def test_a_result_without_a_report_or_rates_sends_how_the_run_ended_alone(self):
        self.assertEqual(
            crawl_api.result_body(12, "lease-1", "failed", "every board is switched off"),
            {"runId": 12, "lease": "lease-1", "outcome": "failed", "detail": "every board is switched off"},
        )
        self.assertNotIn("exchangeRates", crawl_api.result_body(12, "lease-1", "ok", "No new matches.", {"checked": 0}, {}))
        self.assertNotIn("slept", crawl_api.result_body(12, "lease-1", "interrupted", "stopped by SIGTERM"))


if __name__ == "__main__":
    unittest.main()
