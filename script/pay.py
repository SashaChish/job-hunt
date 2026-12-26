"""Pay rules: how the pay a board gives becomes the monthly figure in PLN that the floor is checked against, and the
contract lines the report shows.

Each board writes pay its own way, and its reader here returns the monthly lower bound in PLN with the text of its
contracts. A figure whose period or currency cannot be told is shown and not counted: the run then judges the role as
one that states no pay, so no role is dropped on a guess. The words each board writes a period or a contract with are
in vocab.py. Standard library only, like the rest of the script.
"""
import re

import vocab

# What a pay figure is converted with: the hours and the working days of a month, the months of a year.
HOURS_PER_MONTH = 168
DAYS_PER_MONTH = 21
MONTHS_PER_YEAR = 12
# No role is paid this much an hour, and none is paid this little a month or a year.
HOURLY_BELOW_PLN = 1000
# No role is paid this much a month, so a figure from here on is a yearly one.
YEARLY_FROM_PLN = 150000
# A currency of a feed: its code in capitals, as a word of its own, or its sign.
FEED_CURRENCY = r"(?:(?<![A-Za-z])(?:{codes})(?![A-Za-z])|{signs})".format(
    codes="|".join(vocab.CURRENCY_CODES), signs="|".join(re.escape(sign) for sign in vocab.CURRENCY_SYMBOLS)
)
FEED_AMOUNT = r"\d+(?:[.,]\d+)*"
# The longest period first, so that "/month" is not read as "/mo".
FEED_PERIOD = "|".join(re.escape(period) for period in sorted(vocab.FEED_PERIODS, key=len, reverse=True))
FOREIGN_SALARY_PATTERN = re.compile(
    rf"(?P<currency>{FEED_CURRENCY})\s*(?P<lower>{FEED_AMOUNT})\s*(?P<lower_k>[kK])?\s*(?:–|-|to)\s*"
    rf"(?:{FEED_CURRENCY})?\s*(?P<upper>{FEED_AMOUNT})\s*(?P<upper_k>[kK])?\s*(?P<period>(?i:{FEED_PERIOD}))?"
)
PRACUJ_SALARY = re.compile(
    r"^(?P<lower>\d[\d\s]*(?:[.,]\d+)?)\s*(?:[–—-]\s*(?P<upper>\d[\d\s]*(?:[.,]\d+)?))?\s*"
    r"(?P<currency>zł|PLN|[A-Z]{3})\b.*?/\s*(?P<period>[a-z]+)",
    re.IGNORECASE,
)
# The pay fields of a Bulldogjob job page, each with the contract it is for.
BULLDOGJOB_SALARIES = (("b2bSalary", "B2B"), ("employmentSalary", "UoP"), ("otherSalary", "Zlecenie"))


def format_amount(value):
    return f"{value:,.0f}".replace(",", " ")


def hourly_rate(monthly):
    hourly = monthly / HOURS_PER_MONTH
    return f"{hourly:.2f}".rstrip("0").rstrip(".")


def to_monthly(amount, unit):
    """The monthly value of a pay figure. `unit` is "mo", "h", "day" or "yr"."""
    if unit == "yr":
        return amount / MONTHS_PER_YEAR
    factors = {"mo": 1, "h": HOURS_PER_MONTH, "day": DAYS_PER_MONTH}
    return amount * factors[unit]


def period_of(amount, stated, default, rate=1.0):
    """The period of a pay figure: "mo", "h", "day", "yr", or None when it cannot be told.

    A period a board states in other words than hourly counts as stated. A figure stated hourly is hourly under
    HOURLY_BELOW_PLN and monthly from there on, for JustJoin.it writes a monthly B2B pay as the hours of a month. A
    figure without a period is hourly under HOURLY_BELOW_PLN, and from there on it is `default`, monthly on a Polish
    board. Without a default, as for a figure in another currency, it is yearly from YEARLY_FROM_PLN on, and between
    the two it could be a month or a year, so its period is None and the figure does not count towards the floor."""
    if stated not in (None, "h"):
        return stated
    in_pln = amount * rate
    if in_pln < HOURLY_BELOW_PLN:
        return "h"
    if stated == "h":
        return "mo"
    if default:
        return default
    return "yr" if in_pln >= YEARLY_FROM_PLN else None


def pln_rate(currency, rates):
    """PLN for one unit of a currency: 1 for PLN, else the bank's rate, or None when the bank gives none."""
    return 1.0 if currency == "PLN" else rates.get(currency)


def format_contract(label, lower, upper, unit):
    """One contract's pay range. `unit` is "mo", "h", "day", "yr" or "mo (as h)" (a monthly figure the board labels hourly)."""
    text = f"{label} {format_amount(lower)}–{format_amount(upper)} PLN/{unit}"
    if unit == "mo":
        return text
    if unit == "mo (as h)":
        return text + f" (≈{hourly_rate(lower)}–{hourly_rate(upper)} PLN/h)"
    return text + f" (≈{format_amount(to_monthly(lower, unit))}–{format_amount(to_monthly(upper, unit))}/mo)"


def currency_pay_text(currency, lower, upper, unit, monthly):
    """A pay range in its own currency with its monthly value in PLN. A range without an upper bound shows the lower
    one, and one without a period says so."""
    amounts = format_amount(lower) if upper is None else f"{format_amount(lower)}–{format_amount(upper)}"
    if unit is None:
        return f"{currency} {amounts} (period not stated)"
    return f"{currency} {amounts}/{unit} (≈{format_amount(monthly)} PLN/mo)"


def nofluffjobs_pay(salary):
    """(monthly lower bound in PLN, contract line) of the salary of a No Fluff Jobs search result. Pay in another
    currency does not count towards the floor."""
    unit = vocab.NOFLUFFJOBS_PERIODS.get(salary.get("period"))
    lower, upper = salary.get("from"), salary.get("to")
    monthly = to_monthly(lower, unit) if lower is not None and unit and salary.get("currency") in (None, "PLN") else None
    line = ""
    if lower is not None and upper is not None and unit:
        line = format_contract(vocab.CONTRACT_LABELS.get(salary.get("type"), str(salary.get("type") or "salary").title()), lower, upper, unit)
    return monthly, line


def nofluffjobs_contracts(contract_types):
    """The contract lines of a No Fluff Jobs job page: one for each contract with a whole range in a known period."""
    lines = []
    for contract_type, terms in contract_types.items():
        salary_range = terms.get("range") or []
        unit = vocab.NOFLUFFJOBS_PERIODS.get(terms.get("period"))
        if len(salary_range) != 2 or None in salary_range or unit is None:
            continue
        lines.append(format_contract(vocab.CONTRACT_LABELS.get(contract_type, contract_type), salary_range[0], salary_range[1], unit))
    return lines


def justjoin_pay(entry):
    """(monthly lower bound in PLN, unit of its contract line) of one salary entry of JustJoin.it.

    JustJoin.it gives some monthly B2B pay (an hourly rate x 168) with the unit "Hour"; the size of the figure tells
    them apart (period_of), and the line then says that the figure is monthly. A day or a year is converted."""
    lower = entry["from"]
    stated = vocab.JUSTJOIN_PERIODS.get(str(entry.get("unit") or "").lower())
    period = period_of(lower, stated, "mo")
    if stated == "h" and period == "mo":
        return lower, "mo (as h)"
    return to_monthly(lower, period), period


def justjoin_salary(entries):
    """(monthly lower bound in PLN, contract lines) of the salary entries of a JustJoin.it offer: the highest lower bound
    among its PLN entries, and a line for each PLN entry with a whole range."""
    bounds, lines = [], []
    for entry in entries:
        if entry.get("currency") != "PLN" or entry.get("from") is None:
            continue
        monthly, unit = justjoin_pay(entry)
        bounds.append(monthly)
        if entry.get("to") is not None:
            label = vocab.CONTRACT_LABELS.get(entry.get("type"), str(entry.get("type")).replace("_", " ").title())
            lines.append(format_contract(label, entry["from"], entry["to"], unit))
    return (max(bounds) if bounds else None), lines


def feed_amount(digits, thousands_marker):
    """The value of a figure of a feed. A "." or "," followed by three digits separates thousands, so "60.000" and
    "120,000" are whole thousands; the last one followed by other than three digits is a decimal point, as in "1.5k"."""
    groups = re.split(r"[.,]", digits)
    if len(groups) > 1 and len(groups[-1]) != 3:
        value = float("".join(groups[:-1]) + "." + groups[-1])
    else:
        value = float("".join(groups))
    return value * (1000 if thousands_marker else 1)


def foreign_salary_monthly_pln(salary_text, rates):
    """(monthly lower bound in PLN, display text) for the first pay range of a feed's text, such as "USD 110000 – 120000",
    "€60k – €80k" or "USD 65 – 120", or (None, None) when it has none in a currency with a rate.

    A currency counts by its sign or by its code in capitals, so "with 3-5 years" and "PHP 7 - 8" name no pay. A figure
    without a period is read by its size (period_of): under HOURLY_BELOW_PLN an hourly rate of a contract, as the feed
    writes one, and from YEARLY_FROM_PLN on a yearly pay. Between the two the text is shown with "period not stated"
    and the figure does not count, so the role is judged as one that states no pay instead of being dropped on a
    guess. A figure in PLN without a period is monthly, as on the Polish boards."""
    match = FOREIGN_SALARY_PATTERN.search(salary_text)
    if not match:
        return None, None
    currency = vocab.CURRENCY_SYMBOLS.get(match["currency"], match["currency"])
    rate = pln_rate(currency, rates)
    if rate is None:
        return None, None
    lower = feed_amount(match["lower"], match["lower_k"])
    upper = feed_amount(match["upper"], match["upper_k"])
    unit = period_of(lower, vocab.FEED_PERIODS.get((match["period"] or "").lower()), "mo" if currency == "PLN" else None, rate)
    monthly = to_monthly(lower, unit) * rate if unit else None
    return monthly, currency_pay_text(currency, lower, upper, unit, monthly)


def solidjobs_pay(job):
    """(monthly lower bound in PLN, contract lines) of a SolidJobs offer: its pay and its second pay, each when it is
    in PLN and in a period that is read."""
    salary = job.get("salary") or {}
    lines = []
    for entry in (salary, job.get("secondarySalary") or {}):
        unit = vocab.SOLIDJOBS_PERIODS.get(entry.get("period"))
        if unit and entry.get("currency") == "PLN" and entry.get("from") is not None and entry.get("to") is not None:
            lines.append(format_contract(entry.get("employmentType") or "Salary", entry["from"], entry["to"], unit))
    unit = vocab.SOLIDJOBS_PERIODS.get(salary.get("period"))
    counted = unit and salary.get("currency") == "PLN" and salary.get("from") is not None
    return (to_monthly(salary["from"], unit) if counted else None), lines


def bulldogjob_bounds(money):
    """(lower, upper) of a Bulldogjob salary text such as "20 000 - 24 000", whatever space groups its digits, or None."""
    bounds = [int(re.sub(r"\s", "", digits)) for digits in re.findall(r"\d[\d\s]*", money or "")]
    return (bounds[0], bounds[-1]) if bounds else None


def bulldogjob_pay(job):
    """(monthly lower bound in PLN, contract lines) of a Bulldogjob job page: a line for each contract it states in PLN."""
    bounds, lines = [], []
    for field, label in BULLDOGJOB_SALARIES:
        salary = job.get(field) or {}
        unit = vocab.BULLDOGJOB_PERIODS.get(str(salary.get("timeframe") or "").lower())
        salary_range = bulldogjob_bounds(salary.get("money"))
        if salary.get("currency") == "PLN" and not salary.get("hidden") and salary_range and unit:
            lines.append(format_contract(label, salary_range[0], salary_range[1], unit))
            bounds.append(to_monthly(salary_range[0], unit))
    return (max(bounds) if bounds else None), lines


def pracuj_salary(text):
    """(monthly lower bound in PLN, contract line) for "110–130 zł netto (+ VAT) / godz." or "22 600–28 800 zł brutto / mies."
    A salary in another currency or period is shown as the board wrote it and does not count towards the floor."""
    match = PRACUJ_SALARY.match(text or "")
    unit = vocab.PRACUJ_PERIODS.get(match["period"].lower(), vocab.PRACUJ_PERIODS.get(match["period"].lower()[:3])) if match else None
    if not match or unit is None:
        return None, text or ""
    if match["currency"].upper() not in ("ZŁ", "PLN"):
        return None, text

    def amount(digits):
        return float(re.sub(r"\s", "", digits).replace(",", "."))

    lower, upper = amount(match["lower"]), amount(match["upper"]) if match["upper"] else amount(match["lower"])
    line = format_contract("Salary", lower, upper, unit)
    return to_monthly(lower, unit), line


def protocol_unit(time_unit):
    """"mo", "h", "day" or "yr" for a theprotocol.it time unit such as {"longForm": "miesięcznie"}, or None."""
    long_form = vocab.fold((time_unit or {}).get("longForm"))
    return next((unit for start, unit in vocab.PROTOCOL_PERIODS.items() if long_form.startswith(start)), None)


def protocol_salary(entries):
    """(monthly lower bound in PLN, contract lines) of the contract entries of a theprotocol.it ad."""
    lines, bounds = [], []
    for entry in entries or []:
        salary = entry.get("salary") or {}
        unit = protocol_unit(salary.get("timeUnit"))
        if salary.get("from") is None or salary.get("to") is None or unit is None:
            continue
        if str(salary.get("currencySymbol") or salary.get("currency") or "").upper() not in ("ZŁ", "PLN"):
            continue
        label = vocab.PROTOCOL_CONTRACTS.get(entry.get("id"), f"Contract {entry.get('id')}")
        lines.append(format_contract(label, salary["from"], salary["to"], unit))
        bounds.append(to_monthly(salary["from"], unit))
    return (max(bounds) if bounds else None), lines


def career_unit(interval):
    """The period of the pay interval of a career page, by a word it holds: "per-year-salary" and "1 YEAR" are yearly."""
    folded = vocab.fold(str(interval or ""))
    return next((unit for word, unit in vocab.CAREER_PERIODS if word in folded), None)


def career_salary(currency, lower, upper, interval, rates):
    """(monthly lower bound in PLN, display text) for one pay range of a career page, or (None, None) when its lower
    bound, its period or the rate of its currency is unknown."""
    unit = career_unit(interval)
    code = str(currency or "").upper()
    rate = pln_rate(code, rates)
    if lower is None or unit is None or rate is None:
        return None, None
    monthly = to_monthly(lower, unit) * rate
    return monthly, currency_pay_text(code, lower, upper, unit, monthly)
