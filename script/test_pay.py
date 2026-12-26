"""Tests of the pay rules of pay.py. The figures are those the boards give, in the shape each reader reads them.

Run with `python3 -m unittest discover -s script -p "test_*.py"`.
"""
import unittest

import pay

RATES = {"USD": 4.0, "EUR": 4.3, "PHP": 0.07}


class PayPeriod(unittest.TestCase):
    """The figures are those of the feed of OnlyFrontendJobs and of JustJoin.it, as a run read them."""

    def test_a_figure_without_a_period_is_hourly_when_it_is_too_small_to_be_else(self):
        self.assertEqual(pay.period_of(65, None, None, rate=4.15), "h")
        self.assertEqual(pay.period_of(22000, None, "mo"), "mo")
        self.assertEqual(pay.period_of(90, None, "mo"), "h")

    def test_a_foreign_figure_without_a_period_is_yearly_only_when_it_is_too_big_for_a_month(self):
        self.assertEqual(pay.period_of(143700, None, None, rate=4.15), "yr")
        self.assertEqual(pay.period_of(4500000, None, None, rate=0.0447), "yr")
        # 20 000 PLN could be a month or a year: the period is not guessed.
        self.assertIsNone(pay.period_of(5000, None, None, rate=4.0))

    def test_a_figure_labelled_hourly_that_is_too_big_for_an_hour_is_a_monthly_one(self):
        self.assertEqual(pay.period_of(25000, "h", "mo"), "mo")
        self.assertEqual(pay.period_of(110, "h", "mo"), "h")

    def test_a_period_stated_in_other_words_counts_as_stated(self):
        self.assertEqual(pay.period_of(700, "day", "mo"), "day")
        self.assertEqual(pay.period_of(5000, "yr", "mo"), "yr")
        self.assertEqual(pay.period_of(800, "mo", None), "mo")


class Contracts(unittest.TestCase):
    def test_a_contract_line_gives_the_monthly_value_of_another_period(self):
        self.assertEqual(pay.format_contract("B2B", 20000, 25000, "mo"), "B2B 20 000–25 000 PLN/mo")
        self.assertEqual(pay.format_contract("B2B", 120, 150, "h"), "B2B 120–150 PLN/h (≈20 160–25 200/mo)")
        self.assertEqual(pay.format_contract("B2B", 25200, 26880, "mo (as h)"), "B2B 25 200–26 880 PLN/mo (as h) (≈150–160 PLN/h)")
        self.assertEqual(pay.format_contract("UoP", 240000, 300000, "yr"), "UoP 240 000–300 000 PLN/yr (≈20 000–25 000/mo)")


class Feed(unittest.TestCase):
    """The summaries of the feed of OnlyFrontendJobs."""

    def test_a_range_in_a_currency_with_a_period_or_a_size_that_tells_it(self):
        self.assertEqual(pay.foreign_salary_monthly_pln("USD 110000 – 120000", RATES), (110000 / 12 * 4.0, "USD 110 000–120 000/yr (≈36 667 PLN/mo)"))
        self.assertEqual(pay.foreign_salary_monthly_pln("€60k – €80k", RATES)[0], 60000 / 12 * 4.3)
        self.assertEqual(pay.foreign_salary_monthly_pln("USD 65 – 120", RATES), (65 * 168 * 4.0, "USD 65–120/h (≈43 680 PLN/mo)"))
        self.assertEqual(pay.foreign_salary_monthly_pln("$100 - $120/Hour", RATES)[0], 100 * 168 * 4.0)
        self.assertEqual(pay.foreign_salary_monthly_pln("PLN 20000 - 25000", RATES), (20000, "PLN 20 000–25 000/mo (≈20 000 PLN/mo)"))

    def test_a_point_that_groups_three_digits_separates_thousands(self):
        self.assertEqual(pay.foreign_salary_monthly_pln("€60.000 – €80.000", RATES), (60000 / 12 * 4.3, "EUR 60 000–80 000/yr (≈21 500 PLN/mo)"))
        self.assertEqual(pay.feed_amount("120,000", None), 120000)
        self.assertEqual(pay.feed_amount("1.000.000", None), 1000000)
        self.assertEqual(pay.feed_amount("1.5", "k"), 1500)
        self.assertEqual(pay.feed_amount("65.50", None), 65.5)
        self.assertEqual(pay.feed_amount("1,234.56", None), 1234.56)

    def test_only_a_known_currency_in_capitals_or_a_sign_names_pay(self):
        self.assertEqual(pay.foreign_salary_monthly_pln("Remote · with 3-5 years · $120k", RATES), (None, None))
        self.assertEqual(pay.foreign_salary_monthly_pln("Laravel, PHP 7 - 8, MySQL", RATES), (None, None))
        self.assertEqual(pay.foreign_salary_monthly_pln("usd 100000 - 120000", RATES), (None, None))
        self.assertEqual(pay.foreign_salary_monthly_pln("USDT 100000 - 120000", RATES), (None, None))
        self.assertEqual(pay.foreign_salary_monthly_pln("CHF 100000 - 120000", RATES), (None, None))

    def test_a_foreign_figure_that_could_be_a_month_or_a_year_does_not_count(self):
        self.assertEqual(pay.foreign_salary_monthly_pln("USD 5000 – 7000", RATES), (None, "USD 5 000–7 000 (period not stated)"))


class Boards(unittest.TestCase):
    def test_no_fluff_jobs(self):
        salary = {"from": 20000, "to": 25000, "currency": "PLN", "period": "Month", "type": "b2b"}
        self.assertEqual(pay.nofluffjobs_pay(salary), (20000, "B2B 20 000–25 000 PLN/mo"))
        self.assertIsNone(pay.nofluffjobs_pay(dict(salary, currency="EUR"))[0])
        self.assertEqual(pay.nofluffjobs_pay(dict(salary, period="Week")), (None, ""))
        types = {"b2b": {"range": [150, 180], "period": "Hour"}, "permanent": {"range": [None, 20000], "period": "Month"}}
        self.assertEqual(pay.nofluffjobs_contracts(types), ["B2B 150–180 PLN/h (≈25 200–30 240/mo)"])

    def test_justjoin_converts_a_day_and_a_year_and_reads_a_mislabelled_hour_as_a_month(self):
        self.assertEqual(pay.justjoin_pay({"from": 800, "unit": "Day"}), (800 * 21, "day"))
        self.assertEqual(pay.justjoin_pay({"from": 240000, "unit": "Year"}), (20000, "yr"))
        self.assertEqual(pay.justjoin_pay({"from": 150, "unit": "Hour"}), (150 * 168, "h"))
        self.assertEqual(pay.justjoin_pay({"from": 25200, "unit": "Hour"}), (25200, "mo (as h)"))
        self.assertEqual(pay.justjoin_pay({"from": 20000, "unit": "Month"}), (20000, "mo"))
        entries = [
            {"from": 18000, "to": 22000, "unit": "Month", "currency": "PLN", "type": "permanent"},
            {"from": 120, "to": 140, "unit": "Hour", "currency": "PLN", "type": "b2b"},
            {"from": 9000, "to": 10000, "unit": "Month", "currency": "EUR", "type": "b2b"},
        ]
        self.assertEqual(
            pay.justjoin_salary(entries),
            (120 * 168, ["UoP 18 000–22 000 PLN/mo", "B2B 120–140 PLN/h (≈20 160–23 520/mo)"]),
        )
        self.assertEqual(pay.justjoin_salary([]), (None, []))

    def test_solidjobs(self):
        job = {
            "salary": {"period": "Month", "currency": "PLN", "from": 18000, "to": 22000, "employmentType": "B2B"},
            "secondarySalary": {"period": "Month", "currency": "PLN", "from": 15000, "to": 18000, "employmentType": "UoP"},
        }
        self.assertEqual(pay.solidjobs_pay(job), (18000, ["B2B 18 000–22 000 PLN/mo", "UoP 15 000–18 000 PLN/mo"]))
        self.assertEqual(pay.solidjobs_pay({"salary": {"period": "Month", "currency": "EUR", "from": 5000, "to": 6000}}), (None, []))

    def test_bulldogjob_reads_an_amount_grouped_by_any_space(self):
        self.assertEqual(pay.bulldogjob_bounds("20 000 - 24 000"), (20000, 24000))
        self.assertEqual(pay.bulldogjob_bounds("20 000 - 24 000"), (20000, 24000))
        self.assertEqual(pay.bulldogjob_bounds("20 000–24 000"), (20000, 24000))
        self.assertIsNone(pay.bulldogjob_bounds(None))
        job = {
            "b2bSalary": {"money": "150 - 180", "currency": "PLN", "timeframe": "hour"},
            "employmentSalary": {"money": "20 000 - 24 000", "currency": "PLN", "timeframe": "Month"},
            "otherSalary": {"money": "1 - 2", "currency": "PLN", "timeframe": "month", "hidden": True},
        }
        self.assertEqual(pay.bulldogjob_pay(job), (150 * 168, ["B2B 150–180 PLN/h (≈25 200–30 240/mo)", "UoP 20 000–24 000 PLN/mo"]))

    def test_pracuj(self):
        self.assertEqual(pay.pracuj_salary("22 600–28 800 zł brutto / mies."), (22600, "Salary 22 600–28 800 PLN/mo"))
        self.assertEqual(pay.pracuj_salary("110–130 zł netto (+ VAT) / godz.")[0], 110 * 168)
        self.assertEqual(pay.pracuj_salary("5 000–6 000 EUR / mies."), (None, "5 000–6 000 EUR / mies."))
        self.assertEqual(pay.pracuj_salary(None), (None, ""))

    def test_theprotocol(self):
        entries = [
            {"id": 3, "salary": {"from": 20000, "to": 25000, "timeUnit": {"longForm": "miesięcznie"}, "currencySymbol": "zł"}},
            {"id": 0, "salary": {"from": 120, "to": 150, "timeUnit": {"longForm": "godzinowo"}, "currencySymbol": "zł"}},
            {"id": 1, "salary": {"from": 5000, "to": 6000, "timeUnit": {"longForm": "monthly"}, "currency": "EUR"}},
        ]
        self.assertEqual(pay.protocol_salary(entries), (20160, ["B2B 20 000–25 000 PLN/mo", "UoP 120–150 PLN/h (≈20 160–25 200/mo)"]))
        self.assertEqual(pay.protocol_salary(None), (None, []))

    def test_a_career_page_interval_is_read_by_a_word_it_holds(self):
        for interval, unit in (("per-year-salary", "yr"), ("1 YEAR", "yr"), ("annual", "yr"), ("per-month-salary", "mo"),
                               ("per-hour-wage", "h"), ("daily", "day"), ("one-time", None), (None, None)):
            self.assertEqual(pay.career_unit(interval), unit, interval)

    def test_a_career_page_range_in_pln_or_another_currency(self):
        self.assertEqual(pay.career_salary("PLN", 20000, 25000, "per-month-salary", {}), (20000, "PLN 20 000–25 000/mo (≈20 000 PLN/mo)"))
        self.assertEqual(pay.career_salary("usd", 120000, None, "per-year-salary", RATES), (40000, "USD 120 000/yr (≈40 000 PLN/mo)"))
        self.assertEqual(pay.career_salary("XYZ", 120000, 150000, "1 YEAR", RATES), (None, None))
        self.assertEqual(pay.career_salary("USD", None, 150000, "1 YEAR", RATES), (None, None))


if __name__ == "__main__":
    unittest.main()
