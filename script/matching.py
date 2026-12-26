"""Matching rules shared by every job board: title, level, work mode, pay, stack, years, language, role identity.

Each rule reads what it needs of the search rules: config["role"] says what to look for, and the other sections say
what suits the owner. A rule that fails returns (stage, reason); the stage tells the dashboard which rule dropped a
role. The words of each level and language are in vocab.py.
"""
import re
from html import unescape

import pay
import vocab

MIN_WORDS_FOR_LANGUAGE = 20
POLISH_WORD_SHARE = 0.1
POLISH_WORD_PATTERN = re.compile(
    r"\b(?:i|w|z|na|do|oraz|jest|nie|się|dla|przy|od|po|za|ze|we|me|tu|ten|lub|ale|przez|pod|o|u)\b", re.IGNORECASE
)
TAG_PATTERN = re.compile(r"<[^>]+>")
YEARS_PATTERN = re.compile(r"\b(\d+)\s*\+?\s*(?:years?|yrs?|lat|lata|latach|лет)\b", re.IGNORECASE)
YEARS_RANGE_PATTERN = re.compile(r"\b(\d+)\s*(?:-|–|—|to|do)\s*(\d+)\s*\+?\s*(?:years?|yrs?|lat|lata|latach|лет)\b", re.IGNORECASE)
YEARS_FIRST_PATTERN = re.compile(r"\b(?:years?|lata?)\s+(?:are|is)\s*(\d+)\s*\+", re.IGNORECASE)
EXPERIENCE_CUE_PATTERN = re.compile(
    r"doświadczen|experience|stanowisk|komercyj|commercial|professional|w branży|in the field|w obszarze|tworzeni|budow",
    re.IGNORECASE,
)
# The work the years are spent on, named right after them: "5+ years developing", "3 years of frontend development".
# Further off it tells how old a company is, as in "for 15 years we develop software".
WORK_AFTER_YEARS = re.compile(r"\s*(?:(?:of|in)\s+(?:\S+\s+){0,2}?)?(?:develop\w*|build\w*|coding|programming)\b", re.IGNORECASE)
CONTEXT_AFTER = 60
LISTING_STAGES = ("closed", "age", "title", "language", "level", "company", "location", "pay")


def key_set(words):
    """The keys of a list of technologies, as vocab.key reads them."""
    return {vocab.key(word) for word in words}


def must_key(must):
    """The key of a must as a board writes it. What stands in brackets says the same name in other words, so
    "Amazon Web Services (AWS)" is AWS."""
    return vocab.key(vocab.BRACKETS.sub(" ", must or ""))


def must_keys(musts):
    return {must_key(must) for must in musts}


def is_on_cv(must, cv_keys, longest):
    """Whether the CV covers a must: every word of it belongs to a skill of the CV, so "CSS / HTML" is on a CV that
    holds CSS and HTML, and "React Native" is not on a CV that holds React alone. `longest` is the most words a skill
    of the CV has; a name of fewer words may be written with more, as "Amazon Web Services" is AWS."""
    words = vocab.tokens(vocab.BRACKETS.sub(" ", must or ""))
    join = max(vocab.JOINED_WORDS, longest)
    covered = [True] + [False] * len(words)
    for end in range(1, len(words) + 1):
        covered[end] = any(
            covered[start] and vocab.key("".join(words[start:end])) in cv_keys
            for start in range(max(0, end - join), end)
        )
    return len(words) > 0 and covered[-1]


def plain_text(*html_fragments):
    return unescape(" ".join(TAG_PATTERN.sub(" ", fragment) for fragment in html_fragments if fragment))


def title_failure(title, role):
    """Why a title names no looked-for role: (stage, reason), or None."""
    banned = vocab.first_word_in(title, role["titles_none"])
    if banned:
        return "title", f"title contains '{banned}'"
    if not vocab.title_has_any(title, role["titles_any"]):
        return "title", "no looked-for word in the title"
    return None


def role_levels(role):
    """The levels a role names: those its board gives it and those in its title."""
    return set(role.get("levels") or ()) | vocab.levels_of_title(role["title"])


def level_failure(role, accepted):
    """Why the level of a role is not accepted. A role that names no level passes."""
    stated = role_levels(role)
    if stated and not stated & set(accepted):
        return "level", "level is " + ", ".join(word for word in vocab.LEVELS if word in stated)
    return None


def folded_places(names):
    return {vocab.spell_key(name) for name in names if name}


def passes_work_mode(work_mode, cities, location):
    """Remote from an accepted region passes; hybrid and on-site pass with an office in a city accepted for that mode."""
    if work_mode == "remote":
        return True
    accepted = location["hybrid_cities"] if work_mode == "hybrid" else location["onsite_cities"]
    return bool(folded_places(cities) & folded_places(accepted))


def work_mode_failure(role, location):
    """Why the place of a role does not suit the owner, or None."""
    mode = role["work_mode"]
    if mode == "remote":
        return None
    if mode == "restricted":
        accepted = set(location["remote_regions"])
        open_for = [name for region, (name, _) in vocab.REGIONS.items() if region in accepted]
        open_for += list(location["remote_words"])
        return "location", "remote, but not open to " + (", ".join(open_for) or "any accepted region")
    cities = role["cities"]
    if passes_work_mode(mode, cities, location):
        return None
    if mode == "hybrid":
        if not cities:
            return "location", "hybrid, office city not stated"
        if not location["hybrid_cities"]:
            return "location", "hybrid, and no city is accepted for a hybrid role"
        return "location", f"hybrid in {', '.join(cities)} (no office in {', '.join(location['hybrid_cities'])})"
    place = f" in {', '.join(cities)}" if cities else ""
    return "location", f"{mode or 'on-site'}{place}"


def pay_failure(salary_from, rules):
    if salary_from is not None and salary_from < rules["min_monthly"]:
        return "pay", f"offers from {pay.format_amount(salary_from)} PLN/mo (floor {pay.format_amount(rules['min_monthly'])})"
    return None


def skipped_company(company, companies):
    return company_key(company) in {company_key(name) for name in companies["excluded"]}


def listing_failure(role, config, today=None):
    """Where a listing stops and why: (stage, reason), or None when the role is worth a job-page request.

    A listing with no stated salary passes; the job page may state one.
    """
    closes_on = role.get("closes_on")
    if closes_on and today and closes_on < today:
        return "closed", f"closed on {closes_on.day} {closes_on:%b %Y}"
    posted_on, max_age = role.get("posted_on"), config["freshness"]["max_days"]
    if posted_on and max_age and today and (today - posted_on).days > max_age:
        return "age", f"posted {posted_on.day} {posted_on:%b %Y} (more than {max_age} days ago)"
    failure = title_failure(role["title"], config["role"])
    if failure:
        return failure
    named = language_in_title(role["title"], config["languages"]["spoken"])
    if named:
        return "language", f"title names {named}"
    failure = level_failure(role, config["level"]["accepted"])
    if failure:
        return failure
    if skipped_company(role["company"], config["companies"]):
        return "company", f"{role['company']} is on the list of companies to skip"
    failure = work_mode_failure(role, config["location"])
    if failure:
        return failure
    return pay_failure(role["salary_from"], config["pay"])


def role_failure(copies, config, today=None):
    """Why a role cannot be listed: the reason from the listing that got furthest, or None when one listing passes."""
    failures = [failure for failure in (listing_failure(copy, config, today) for copy in copies) if failure]
    if len(failures) < len(copies):
        return None
    return max(failures, key=lambda failure: LISTING_STAGES.index(failure[0]))


def is_polish_text(text):
    """True when enough of the words are Polish small words ("i", "w", "z", "na", "do"); city names alone do not trigger it."""
    words = re.findall(r"\w+", text)
    if len(words) < MIN_WORDS_FOR_LANGUAGE:
        return False
    return len(POLISH_WORD_PATTERN.findall(text)) / len(words) >= POLISH_WORD_SHARE


def names_a_language(normalized):
    return any(
        stem in normalized or any(name in normalized for name in names)
        for names, stem in vocab.LANGUAGES.values()
    )


def is_soft_skill(must):
    """A must that says nothing about a stack: a way of working, or a language, which the language rule judges."""
    normalized = must_key(must)
    return normalized in vocab.SOFT_SKILLS or names_a_language(normalized)


def assess_stack(main_musts, title, role, cv_skills):
    """(matched, missing) CV skills among the musts of a role, or None when the role is not the kind looked for.

    A role with defining skills is of that kind when one of them is among its musts or in its title. A role with no
    defining skills is never dropped here: its title alone decides.
    """
    if not main_musts:
        return [], []
    core = key_set(role["skills_core"])
    if core and not must_keys(main_musts) & core:
        other = must_keys(main_musts) & key_set(role["skills_other"])
        if other or not vocab.title_has_any(title, role["skills_core"]):
            return None
    counted = [must for must in main_musts if not is_soft_skill(must)]
    cv_keys = key_set(cv_skills)
    longest = max([len(vocab.tokens(skill)) for skill in cv_skills] + [1])
    matched = [must for must in counted if is_on_cv(must, cv_keys, longest)]
    return matched, [must for must in counted if must not in matched]


def minimum_years_asked(text):
    """Lowest years-of-experience number the text states, or None when it states none.

    Only a number followed by an experience cue within a few words, or by the work the years are spent on, counts, so
    "20 lat na rynku" (years on the market), "for 15 years we develop software" and "including 1 year of Next.js" are
    ignored.
    """
    asked = []
    for pattern in (YEARS_RANGE_PATTERN, YEARS_PATTERN, YEARS_FIRST_PATTERN):
        for match in pattern.finditer(text):
            if EXPERIENCE_CUE_PATTERN.search(text[match.start(): match.end() + CONTEXT_AFTER]) or WORK_AFTER_YEARS.match(text, match.end()):
                asked.append(int(match.group(1)))
    return min(asked) if asked else None


def experience_failure(requirement_text, accepted):
    """Why the experience a role asks for is more than accepted, or None. Zero accepted years means no limit."""
    years_asked = minimum_years_asked(requirement_text)
    maximum = accepted["max_years_asked"]
    if years_asked is None or not maximum or years_asked <= maximum:
        return None
    return "experience", f"asks for {years_asked}+ years of experience"


def stack_failure(main_musts, title, role, cv_skills):
    """Why a role is not the kind looked for, or None when it is."""
    if assess_stack(main_musts, title, role, cv_skills) is not None:
        return None
    other = [must for must in main_musts if must_key(must) in key_set(role["skills_other"])]
    if other:
        return "skills", f"the role is about {', '.join(dict.fromkeys(other))}, not {', '.join(role['skills_core'])}"
    return "skills", f"none of {', '.join(role['skills_core'])} in the role"


def requirement_failure(title, main_musts, requirement_text, config):
    """Why a role's requirements cannot be met, or None when they can: the kind of role, then the years."""
    failure = stack_failure(main_musts, title, config["role"], config["cv"]["skills"])
    if failure:
        return failure
    return experience_failure(requirement_text, config["level"])


def ad_musts(ad_text, role, cv_skills):
    """The skills an ad names among those that can decide a role, for a board that lists no musts of its own. A skill
    is found however the ad spells it: "ReactJS" says React, "TailwindCSS" says Tailwind CSS."""
    return vocab.names_in(ad_text, list(cv_skills) + list(role["skills_other"]) + list(role["skills_core"]))


def languages_not_spoken(languages, spoken):
    """Names of the languages a role lists that are not among the ones spoken, for example ["German"]."""
    listed = {
        vocab.language_of_code((language.get("code") or "").lower()) for language in languages
    } - set(spoken)
    return sorted(vocab.language_name(code) for code in listed if code)


def listed_language_failure(languages, spoken):
    names = languages_not_spoken(languages, spoken)
    if names:
        return "language", ", ".join(names) + " listed as required"
    return None


def language_in_title(title, spoken):
    """A language the title names that is not spoken ("with German", "niemieckim"), or None.

    Polish is named by its English name only: "polski" in a title says more often what the project is than what the
    candidate must speak.
    """
    for code, (names, stem) in vocab.LANGUAGES.items():
        if code in spoken:
            continue
        if vocab.title_has_any(title, names):
            return vocab.language_name(code)
        if code != "pl" and re.search(vocab.polish_pattern(stem), vocab.fold(title)):
            return vocab.language_name(code)
    return None


# A word that asks for a language. "native" counts as "native speaker" or "native level" only, so that the name of a
# technology with it is no cue.
LANGUAGE_CUE = re.compile(
    r"\b(?:language|languages|speak\w*|spoken|fluen\w*|communicat\w*|proficien\w*|command|knowledge|bilingual|"
    r"native[- ](?:speak\w*|level|fluency|proficiency)|mother tongue|"
    r"written|writing|literacy|talk\w*|conversation\w*|level|plus|bonus|advantage|nice to have|preferred|desirable)\b"
    r"|\b[abc][12]\+?\b",
    re.IGNORECASE,
)
# How many words may stand between the name of a language and a word that asks for it.
CUE_WORDS = 4
NOT_A_LANGUAGE_NOUN = re.compile(
    r"\s+(?:market\w*|client\w*|customer\w*|compan\w*|office\w*|entit\w*|law\w*|legal|regulation\w*|tax\w*|accounting|"
    r"bank\w*|branch\w*|subsidiar\w*|team\w*|colleague\w*|nationalit\w*|citizen\w*|resident\w*|candidate\w*|applicant\w*|"
    r"version\w*|authorit\w*|govern\w*|state|jurisdiction\w*|operation\w*|business|unit|division|hub|location\w*|site\w*|"
    r"payroll|headquarter\w*|product\w*|project\w*|engineering|r&d|centre|center|republic|the|your|our|its|up)\b",
    re.IGNORECASE,
)
POLISH_IN_POLISH = [
    re.compile(r"\bznajomo[sś][cć]\s+(?:\w+\s+){0,2}j[eę]zyka\s+polskieg\w*\b", re.IGNORECASE),
    re.compile(r"\bj[eę]zyk(?:a|u)?\s+polski\b", re.IGNORECASE),
    re.compile(r"\bkomunikatywn\w+\s+(?:\w+\s+){0,2}polsk\w*", re.IGNORECASE),
    re.compile(r"\b(?:bieg[lł]\w*|swobodn\w*|dobra|bardzo dobra)\s+(?:\w+\s+){0,2}polsk\w*", re.IGNORECASE),
    re.compile(r"\bpolski\s*(?:[-–]|\(\s*)?[abc][12]\+?\s*\)?(?=\W|$)", re.IGNORECASE),
    re.compile(r"\bpolski\s+(?:w\s+mowie\s+i\s+pismie|na\s+poziomie|mile\s+widzian\w*)\b", re.IGNORECASE),
    re.compile(r"\bpolskieg\w*\s+(?:b[eę]dzie|jest)\s+(?:\w+\s+){0,2}(?:atutem|plusem)\b", re.IGNORECASE),
    re.compile(r"\b(?:polski\s+(?:i|oraz)\s+angielski|angielski\s+(?:i|oraz)\s+polski)\b", re.IGNORECASE),
    re.compile(r"\bw\s+j[eę]zyku\s+polskim\b", re.IGNORECASE),
    re.compile(r"\bwymagan\w*\b[^.\n]{0,40}\bpolsk\w*\b(?!\s*(?:rynk|firm|oddzia|klient|biur|spó|spol|praw|przepis|podatk|urz|pa))", re.IGNORECASE),
]
POLISH_NOT_REQUIRED = re.compile(
    r"\b(?:no|without)\s+polish\s+(?:language\s+)?(?:is\s+)?(?:required|needed|necessary)\b"
    r"|\bpolish\s+(?:language\s+)?(?:is\s+)?not\s+(?:required|needed|necessary)\b"
    r"|\bpolski\s+nie\s+jest\s+wymaga\w*|\bnie\s+wymaga\w*\s+(?:\w+\s+){0,3}polsk\w*",
    re.IGNORECASE,
)
# How each language is named where a page asks for it: in a Polish ad, and by its English name. An English name is
# written with a capital, so the verb in "UI polish" is not the language.
POLISH_LANGUAGE_PATTERNS = {
    code: re.compile(rf"\bj[eę]zyk(?:a|u|i|iem)?\s+{vocab.polish_pattern(stem)}\w*", re.IGNORECASE)
    for code, (_, stem) in vocab.LANGUAGES.items()
}
ENGLISH_NAME_PATTERNS = {
    code: re.compile(r"\b(?:" + "|".join(re.escape(spelling) for name in names for spelling in (name.capitalize(), name.upper())) + r")\b")
    for code, (names, _) in vocab.LANGUAGES.items()
}


def polish_required_in_text(text):
    """A quote of where a job page asks for Polish, or None when it does not or says it is not needed."""
    if POLISH_NOT_REQUIRED.search(text):
        return None
    for pattern in POLISH_IN_POLISH:
        match = pattern.search(text)
        if match:
            return quote_around(text, match.start(), match.end())
    return english_name_required_in_text(text, ENGLISH_NAME_PATTERNS["pl"])


def english_name_required_in_text(text, pattern):
    """A quote of where an English ad asks for a language: its name with a word that asks for it at most CUE_WORDS
    words away, as in "fluent German" or "Polish (C1)", and not "the German market"."""
    for match in pattern.finditer(text):
        if NOT_A_LANGUAGE_NOUN.match(text, match.end()):
            continue
        around = text[: match.start()].split()[-CUE_WORDS:] + [match.group()] + text[match.end():].split()[:CUE_WORDS]
        if LANGUAGE_CUE.search(" ".join(around)):
            return quote_around(text, match.start(), match.end())
    return None


def language_required_in_text(text, spoken):
    """A short quote of the place a job page asks for a language that is not spoken, or None when it does not.

    In English the language's name next to language words counts, so "Polish clients" or "the German market"
    do not trigger it. In Polish only explicit wording counts, because "polski" there also means any Polish thing.
    """
    if not text:
        return None
    for code in vocab.LANGUAGES:
        if code in spoken or code in ("pl", "en"):
            continue
        match = POLISH_LANGUAGE_PATTERNS[code].search(text)
        if match:
            return quote_around(text, match.start(), match.end())
        found = english_name_required_in_text(text, ENGLISH_NAME_PATTERNS[code])
        if found:
            return found
    return polish_required_in_text(text) if "pl" not in spoken else None


def quote_around(text, start, end):
    window = text[max(0, start - 45): end + 45].strip()
    return ("…" if start > 45 else "") + re.sub(r"\s+", " ", window) + ("…" if end + 45 < len(text) else "")


IGNORED_TITLE_TOKENS = {"with", "and", "for", "the", "of", "in"} | vocab.PLACE_WORDS
# A word of a title as the identity of a role keeps it: its punctuation out, and reactjs is react. A word under three
# letters is left out, unless it is one of SHORT_TITLE_WORDS of vocab.py. The identity does not follow the rules of
# matching: it names the statuses stored in the dashboard, so it changes only with them.
TITLE_ALIASES = {"reactjs": "react"}

# A legal ending of a company name, in the words company_key keeps: without punctuation, so "S.A." is "s a".
COMPANY_SUFFIX = re.compile(
    r"(?:^|\s)(?:sp\s*z\s*o\s*o\s*k?|sp\s*k|s\s*a|spolka\s+akcyjna|spolka\s+z\s+ograniczona\s+odpowiedzialnoscia|"
    r"ltd|llc|inc|limited|gmbh|co)$"
)


def company_key(company):
    """A company name without case, accents, punctuation and legal endings, so "Sii Polska Sp. z o.o." is "sii polska"
    and "Comarch S.A." is "comarch"."""
    key = " ".join(re.findall(r"[a-z0-9]+", vocab.fold(company)))
    while True:
        shorter = COMPANY_SUFFIX.sub("", key).strip()
        if not shorter or shorter == key:
            return key
        key = shorter


def role_identity(company, title):
    """What makes a role the same role on two boards: the company, the words of the title and the level it names.

    Title words ignore gender endings ("Developer/ka"), location tags, "developer" versus
    "engineer" and punctuation, so "Senior Front-end Developer (React)" equals "Senior Frontend Engineer (React)".
    A word under three letters counts only when it says what the role is (SHORT_TITLE_WORDS: JS, QA, C, C#), so
    "Senior JS Developer" and "Senior QA Engineer" are two roles, and "CSharp" is "C#". The level is the ladder word of
    vocab.py, whatever language the title is in.
    """
    folded = vocab.fold(title)
    for spelling in ("front-end", "front end", "front_end"):
        folded = folded.replace(spelling, "frontend")
    tokens, levels = set(), set()
    for word in re.findall(r"[a-z0-9+#.]+", folded):
        token = re.sub(r"[^a-z0-9+#/]", "", word)
        token = TITLE_ALIASES.get(token, token)
        if (len(token) < 3 and token not in vocab.SHORT_TITLE_WORDS) or token in IGNORED_TITLE_TOKENS:
            continue
        if token.endswith("ka") and len(token) > 6:
            token = token[:-2]
        token = vocab.TITLE_SYNONYMS.get(token, token)
        level = vocab.LEVEL_WORDS_IN_TITLE.get(token)
        (levels if level else tokens).add(level or token)
    return {"company": company_key(company), "tokens": tokens, "levels": frozenset(levels)}


def same_role(first, second):
    """True when two listings are the same role: same company and level, and one title's words contain the other's."""
    if first["company"] != second["company"] or not first["tokens"] or not second["tokens"]:
        return False
    if first["levels"] and second["levels"] and first["levels"] != second["levels"]:
        return False
    return first["tokens"] <= second["tokens"] or second["tokens"] <= first["tokens"]


def identity_to_json(identity):
    return {"company": identity["company"], "tokens": sorted(identity["tokens"]), "levels": sorted(identity["levels"])}


def identity_from_json(stored):
    return {"company": stored["company"], "tokens": set(stored["tokens"]), "levels": frozenset(stored.get("levels") or [])}


def reported_before(identity, identities):
    """The date an equivalent role was already reported, or None."""
    for stored in identities:
        if same_role(identity, identity_from_json(stored)):
            return stored["date"]
    return None


def is_listed_drop(stage, dropped_before, is_first_run):
    """Whether a role that a listing drops goes into the list of the filtered-out roles of the day.

    A first run judges the whole window of every board: it counts the roles dropped by the title rule and lists them from the next run on.
    A role dropped before the search rules last changed and dropped again from its listing is not news either. The run lists it when it
    opens its job page, because the role then passed every rule of the listing.
    """
    return not dropped_before and not (is_first_run and stage == "title")
