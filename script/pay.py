"""A figure whose period or currency cannot be told is shown and not counted: the run then judges
the role as one that states no pay, so no role is dropped on a guess."""
import re

import vocab

HOURS_PER_MONTH = 168
DAYS_PER_MONTH = 21
MONTHS_PER_YEAR = 12
# No role is paid this much an hour, and none is paid this little a month or a year.
HOURLY_BELOW_PLN = 1000
# No role is paid this much a month, so a figure from here on is a yearly one.
YEARLY_FROM_PLN = 150000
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
BULLDOGJOB_SALARIES = (("b2bSalary", "B2B"), ("employmentSalary", "UoP"), ("otherSalary", "Zlecenie"))


def format_amount(value):
    return f"{value:,.0f}".replace(",", " ")


def hourly_rate(monthly):
    hourly = monthly / HOURS_PER_MONTH
    return f"{hourly:.2f}".rstrip("0").rstrip(".")


def to_monthly(amount, unit):
    if unit == "yr":
        return amount / MONTHS_PER_YEAR
    factors = {"mo": 1, "h": HOURS_PER_MONTH, "day": DAYS_PER_MONTH}
    return amount * factors[unit]


def period_of(amount, stated, default, rate=1.0):
    """A figure stated hourly is hourly under HOURLY_BELOW_PLN and monthly from there on, for
    JustJoin.it writes a monthly B2B pay as the hours of a month."""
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
    return 1.0 if currency == "PLN" else rates.get(currency)


def format_contract(label, lower, upper, unit):
    """The unit "mo (as h)" is a monthly figure the board labels hourly."""
    text = f"{label} {format_amount(lower)}–{format_amount(upper)} PLN/{unit}"
    if unit == "mo":
        return text
    if unit == "mo (as h)":
        return text + f" (≈{hourly_rate(lower)}–{hourly_rate(upper)} PLN/h)"
    return text + f" (≈{format_amount(to_monthly(lower, unit))}–{format_amount(to_monthly(upper, unit))}/mo)"


def currency_pay_text(currency, lower, upper, unit, monthly):
    amounts = format_amount(lower) if upper is None else f"{format_amount(lower)}–{format_amount(upper)}"
    if unit is None:
        return f"{currency} {amounts} (period not stated)"
    return f"{currency} {amounts}/{unit} (≈{format_amount(monthly)} PLN/mo)"


def nofluffjobs_pay(salary):
    unit = vocab.NOFLUFFJOBS_PERIODS.get(salary.get("period"))
    lower, upper = salary.get("from"), salary.get("to")
    monthly = to_monthly(lower, unit) if lower is not None and unit and salary.get("currency") in (None, "PLN") else None
    line = ""
    if lower is not None and upper is not None and unit:
        line = format_contract(vocab.CONTRACT_LABELS.get(salary.get("type"), str(salary.get("type") or "salary").title()), lower, upper, unit)
    return monthly, line


def nofluffjobs_contracts(contract_types):
    lines = []
    for contract_type, terms in contract_types.items():
        salary_range = terms.get("range") or []
        unit = vocab.NOFLUFFJOBS_PERIODS.get(terms.get("period"))
        if len(salary_range) != 2 or None in salary_range or unit is None:
            continue
        lines.append(format_contract(vocab.CONTRACT_LABELS.get(contract_type, contract_type), salary_range[0], salary_range[1], unit))
    return lines


def justjoin_pay(entry):
    lower = entry["from"]
    stated = vocab.JUSTJOIN_PERIODS.get(str(entry.get("unit") or "").lower())
    period = period_of(lower, stated, "mo")
    if stated == "h" and period == "mo":
        return lower, "mo (as h)"
    return to_monthly(lower, period), period


def justjoin_salary(entries):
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
    """A "." or "," followed by three digits separates thousands; the last one followed by other
    than three digits is a decimal point, as in "1.5k"."""
    groups = re.split(r"[.,]", digits)
    if len(groups) > 1 and len(groups[-1]) != 3:
        value = float("".join(groups[:-1]) + "." + groups[-1])
    else:
        value = float("".join(groups))
    return value * (1000 if thousands_marker else 1)


def foreign_salary_monthly_pln(salary_text, rates):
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
    bounds = [int(re.sub(r"\s", "", digits)) for digits in re.findall(r"\d[\d\s]*", money or "")]
    return (bounds[0], bounds[-1]) if bounds else None


def bulldogjob_pay(job):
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
    long_form = vocab.fold((time_unit or {}).get("longForm"))
    return next((unit for start, unit in vocab.PROTOCOL_PERIODS.items() if long_form.startswith(start)), None)


def protocol_salary(entries):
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
    unit = career_unit(interval)
    code = str(currency or "").upper()
    rate = pln_rate(code, rates)
    if lower is None or unit is None or rate is None:
        return None, None
    monthly = to_monthly(lower, unit) * rate
    return monthly, currency_pay_text(code, lower, upper, unit, monthly)
