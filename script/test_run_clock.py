import unittest
from unittest import mock

import run_clock

STARTED_ON = (1000.0, 1_700_000_000.0)


def with_clocks(test_case, awake, slept=0):
    for patch in (
        mock.patch.object(run_clock, "STARTED_ON", STARTED_ON),
        mock.patch("time.monotonic", return_value=STARTED_ON[0] + awake),
        mock.patch("time.time", return_value=STARTED_ON[1] + awake + slept),
    ):
        test_case.addCleanup(patch.stop)
        patch.start()


class Sleep(unittest.TestCase):
    def test_while_the_mac_is_awake_the_clock_of_the_wall_gains_nothing_over_the_other(self):
        with_clocks(self, awake=1800)
        self.assertAlmostEqual(run_clock.slept_seconds(), 0)

    def test_what_the_mac_slept_is_what_the_clock_of_the_wall_gained_over_the_other(self):
        with_clocks(self, awake=180, slept=6 * 3600 + 58 * 60)
        self.assertAlmostEqual(run_clock.slept_seconds(), 6 * 3600 + 58 * 60)

    def test_a_clock_that_falls_behind_is_no_sleep(self):
        with_clocks(self, awake=180, slept=-600)
        run_clock.end_if_slept()

    def test_a_nap_of_a_minute_is_not_noticed(self):
        with_clocks(self, awake=180, slept=run_clock.SLEEP_TOLERANCE_SECONDS)
        self.assertFalse(run_clock.out_of_time(STARTED_ON[0] + 3600))

    def test_the_run_ends_once_the_mac_slept_over_a_minute(self):
        with_clocks(self, awake=180, slept=run_clock.SLEEP_TOLERANCE_SECONDS + 1)
        with self.assertRaises(run_clock.WentToSleep) as raised:
            run_clock.out_of_time(STARTED_ON[0] + 3600)
        self.assertEqual(raised.exception.seconds, run_clock.SLEEP_TOLERANCE_SECONDS + 1)

    def test_without_a_sleep_the_deadline_decides(self):
        with_clocks(self, awake=50 * 60 + 1)
        self.assertTrue(run_clock.out_of_time(STARTED_ON[0] + 50 * 60))
        self.assertFalse(run_clock.out_of_time(STARTED_ON[0] + 50 * 60 + 2))


class Duration(unittest.TestCase):
    def test_hours_and_minutes_are_named_only_when_they_are_not_zero(self):
        self.assertEqual(run_clock.format_duration(6 * 3600 + 58 * 60), "6 h 58 min")
        self.assertEqual(run_clock.format_duration(25 * 3600 + 3 * 60), "25 h 3 min")
        self.assertEqual(run_clock.format_duration(7 * 3600), "7 h")
        self.assertEqual(run_clock.format_duration(90 * 60), "1 h 30 min")
        self.assertEqual(run_clock.format_duration(61), "1 min")


if __name__ == "__main__":
    unittest.main()
