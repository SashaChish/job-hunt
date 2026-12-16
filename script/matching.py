"""Matching rules shared by every job board: title, work mode, salary, stack, years, language, role identity."""
import re
import unicodedata
from html import unescape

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
    r"doświadczen|experience|stanowisk|komercyj|commercial|professional|w branży|in the field|w obszarze|develop|tworzeni|budow",
    re.IGNORECASE,
)
CONTEXT_AFTER = 60
LANGUAGE_NAMES = {
    "pl": "Polish", "en": "English", "de": "German", "ua": "Ukrainian", "ru": "Russian", "fr": "French", "es": "Spanish",
    "it": "Italian", "nl": "Dutch", "cs": "Czech", "sk": "Slovak", "hu": "Hungarian", "ro": "Romanian", "tr": "Turkish",
    "pt": "Portuguese", "sv": "Swedish", "no": "Norwegian", "da": "Danish", "fi": "Finnish", "zh": "Chinese", "ja": "Japanese",
    "ar": "Arabic", "hi": "Hindi", "be": "Belarusian", "lt": "Lithuanian", "lv": "Latvian", "bg": "Bulgarian", "el": "Greek",
}
LANGUAGE_CODE_ALIASES = {"uk": "ua"}


def normalize_skill(value, aliases):
    lowered = value.lower().strip()
    return re.sub(r"[^a-z0-9+#/]", "", aliases.get(lowered, lowered))


def normalized_set(values, aliases):
    return {normalize_skill(value, aliases) for value in values}


def terms_mentioned(text, terms):
    """Return the terms that appear in the text as whole words, longest first."""
    mentioned = []
    for term in sorted(set(terms), key=len, reverse=True):
        if re.search(rf"(?<![\w+#.]){re.escape(term)}(?![\w+#.])", text, re.IGNORECASE):
            mentioned.append(term)
    return mentioned


def plain_text(*html_fragments):
    return unescape(" ".join(TAG_PATTERN.sub(" ", fragment) for fragment in html_fragments if fragment))


def format_amount(value):
    return f"{value:,.0f}".replace(",", " ")


def title_names_other_language(title, config):
    """The title names a language that is not accepted: "with German", or a Polish adjective such as "niemieckim"."""
    folded = fold_ascii(title).lower()
    if any(title_has(title, word) for word in config.get("other_language_names", [])):
        return True
    return any(stem in folded for stem in config.get("other_language_title_stems", []))


def title_has(title, word):
    """Whole-word match, so "react" does not match "Reactivations" and "intern" does not match "International"."""
    return re.search(rf"(?<![a-z]){re.escape(word)}(?![a-z])", title.lower()) is not None


def passes_title_rules(title, config):
    has_banned_word = any(title_has(title, word) for word in config["excluded_title_words"]) or title_names_other_language(title, config)
    has_required_word = any(title_has(title, word) for word in config["required_title_words_any"])
    return has_required_word and not has_banned_word


def passes_seniority(seniorities, config):
    wanted = {level.lower() for level in config["seniorities"]}
    return bool({level.lower() for level in seniorities} & wanted)


def passes_work_mode(work_mode, cities, config):
    """Remote from anywhere; hybrid only when at least one office is in an allowed city."""
    if work_mode == "remote":
        return True
    return work_mode == "hybrid" and bool(set(cities) & set(config["hybrid_cities"]))


def assess_stack(main_musts, title, config):
    """Return (matched, missing) CV skills, or None when the role is not a React-family frontend role."""
    if not main_musts:
        return [], []
    aliases = config["skill_aliases"]
    normalized_musts = normalized_set(main_musts, aliases)
    has_core_stack = bool(normalized_musts & normalized_set(config["core_stack"], aliases))
    title_has_core_stack = any(word in title.lower() for word in config["core_title_words"])
    uses_stack_not_on_cv = bool(normalized_musts & normalized_set(config["stacks_not_on_cv"], aliases))
    if not has_core_stack and (uses_stack_not_on_cv or not title_has_core_stack):
        return None
    ignored = normalized_set(config["ignored_musts"], aliases)
    cv_skills = normalized_set(config["cv_skills"], aliases)
    counted = [must for must in main_musts if normalize_skill(must, aliases) not in ignored]
    matched = [must for must in counted if normalize_skill(must, aliases) in cv_skills]
    return matched, [must for must in counted if must not in matched]


def minimum_years_asked(text):
    """Lowest years-of-experience number the text states, or None when it states none.

    Only a number followed by an experience cue within a few words counts, so "20 lat na rynku"
    (years on the market) and "including 1 year of Next.js" are ignored.
    """
    asked = []
    for pattern in (YEARS_RANGE_PATTERN, YEARS_PATTERN, YEARS_FIRST_PATTERN):
        for match in pattern.finditer(text):
            if EXPERIENCE_CUE_PATTERN.search(text[match.start(): match.end() + CONTEXT_AFTER]):
                asked.append(int(match.group(1)))
    return min(asked) if asked else None


def passes_experience_requirement(requirement_text, config):
    """Accept roles that ask for 3-6 years, or that state no number at all."""
    years_asked = minimum_years_asked(requirement_text)
    if years_asked is None:
        return True
    return config["required_years_min"] <= years_asked <= config["required_years_max"]


def excluded_languages_listed(languages, config):
    """Names of the languages a role lists that are not among the accepted ones, for example ["German"]."""
    accepted = set(config["accepted_languages"])
    listed = {LANGUAGE_CODE_ALIASES.get((language.get("code") or "").lower(), (language.get("code") or "").lower()) for language in languages}
    return sorted(LANGUAGE_NAMES.get(code, code) for code in listed - accepted if code)


def requires_excluded_language(languages, config):
    """True when a role lists a language other than the accepted ones, even as optional (for example Polish or German)."""
    return bool(excluded_languages_listed(languages, config))


def is_polish_text(text):
    """True when enough of the words are Polish small words ("i", "w", "z", "na", "do"); city names alone do not trigger it."""
    words = re.findall(r"\w+", text)
    if len(words) < MIN_WORDS_FOR_LANGUAGE:
        return False
    return len(POLISH_WORD_PATTERN.findall(text)) / len(words) >= POLISH_WORD_SHARE


def stack_failure(main_musts, title, config):
    """Why a role is not a React-family frontend role, or None when it is one."""
    if assess_stack(main_musts, title, config) is not None:
        return None
    aliases = config["skill_aliases"]
    other_stacks = [
        must for must in main_musts if normalize_skill(must, aliases) in normalized_set(config["stacks_not_on_cv"], aliases)
    ]
    if other_stacks:
        return f"stack is {', '.join(dict.fromkeys(other_stacks))}, not React"
    return "no React, Next.js, TypeScript or JavaScript in the role"


def requirement_failure(title, main_musts, requirement_text, config):
    """Why a role's requirements cannot be met, or None when they can: the stack rule, then the years rule."""
    not_react_role = stack_failure(main_musts, title, config)
    if not_react_role:
        return not_react_role
    years_asked = minimum_years_asked(requirement_text)
    if years_asked is not None and not passes_experience_requirement(requirement_text, config):
        return f"asks for {years_asked}+ years of experience"
    return None


LISTING_STAGES = ("title", "seniority", "work mode", "salary", "age", "closed")


def listing_failure(role, config, today=None):
    """Where a listing stops and why: (stage, reason), or None when it is worth a job-page request.

    A listing with no stated salary passes; those go to their own section.
    """
    closes_on = role.get("closes_on")
    if closes_on and today and closes_on < today:
        return "closed", f"closed on {closes_on.day} {closes_on:%b %Y}"
    posted_on, max_age = role.get("posted_on"), config.get("max_posting_age_days")
    if posted_on and max_age and today and (today - posted_on).days > max_age:
        return "age", f"posted {posted_on.day} {posted_on:%b %Y} (more than {max_age} days ago)"
    banned = [word for word in config["excluded_title_words"] if title_has(role["title"], word)]
    if not banned and title_names_other_language(role["title"], config):
        return "title", "title names another language"
    if banned:
        return "title", f"title contains '{banned[0]}'"
    if not any(title_has(role["title"], word) for word in config["required_title_words_any"]):
        return "title", "no frontend or React word in the title"
    if not passes_seniority(role["seniorities"], config) and not mid_level_allowed(role, config):
        return "seniority", f"level is {', '.join(role['seniorities']) or 'none'}"
    if not passes_work_mode(role["work_mode"], role["cities"], config):
        mode = role["work_mode"] or "on-site"
        if mode == "restricted":
            return "work mode", "remote, but not open to Poland"
        if mode == "hybrid" and not role["cities"]:
            return "work mode", "hybrid, office city not stated"
        place = f" in {', '.join(role['cities'])}" if role["cities"] else ""
        detail = f" (no office in {config['hybrid_cities'][0]})" if mode == "hybrid" else ""
        return "work mode", f"{mode}{place}{detail}"
    salary = role["salary_from"]
    if salary is not None and salary < config["salary_min_monthly"]:
        return "salary", f"offers from {format_amount(salary)} PLN/mo (floor {format_amount(config['salary_min_monthly'])})"
    return None


MID_LEVELS = {"mid", "regular", "medium"}


def mid_level_allowed(role, config):
    """A role that does not state its pay is kept at mid level; the ad may say more than the board's level tag."""
    return (
        role["salary_from"] is None
        and config.get("mid_level_without_salary", False)
        and bool({level.lower() for level in role["seniorities"]} & MID_LEVELS)
    )


def role_failure(copies, config, today=None):
    """Why a role cannot be listed: the reason from the listing that got furthest, or None when one listing passes."""
    failures = [failure for failure in (listing_failure(copy, config, today) for copy in copies) if failure]
    if len(failures) < len(copies):
        return None
    return max(failures, key=lambda failure: LISTING_STAGES.index(failure[0]))


POLISH_IN_ENGLISH = re.compile(r"\bpolish\b", re.IGNORECASE)
LANGUAGE_CUE = re.compile(
    r"\b(?:language|languages|speak\w*|spoken|fluen\w*|communicat\w*|proficien\w*|command|knowledge|native|bilingual|"
    r"written|writing|literacy|talk\w*|conversation\w*|level|plus|bonus|advantage|nice to have|preferred|desirable)\b"
    r"|\b[abc][12]\+?\b",
    re.IGNORECASE,
)
NOT_A_LANGUAGE_NOUN = re.compile(
    r"\s+(?:market\w*|client\w*|customer\w*|compan\w*|office\w*|entit\w*|law\w*|legal|regulation\w*|tax\w*|accounting|"
    r"bank\w*|branch\w*|subsidiar\w*|team\w*|colleague\w*|nationalit\w*|citizen\w*|resident\w*|candidate\w*|applicant\w*|"
    r"version\w*|authorit\w*|govern\w*|state|jurisdiction\w*|operation\w*|business|unit|division|hub|location\w*|site\w*|"
    r"payroll|headquarter\w*|product\w*|project\w*|engineering|r&d|centre|center|the|your|our|its|up)\b",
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
POLISH_CUE_WINDOW = 70


OTHER_LANGUAGES_IN_POLISH = re.compile(
    r"\bj[eę]zyk(?:a|u|i|iem)?\s+(?:niemieck\w*|francusk\w*|hiszpa[sń]sk\w*|w[lł]osk\w*|niderlandzk\w*|czesk\w*|"
    r"s[lł]owack\w*|w[eę]giersk\w*|rumu[nń]sk\w*|tureck\w*|portugalsk\w*|szwedzk\w*|norwesk\w*|du[nń]sk\w*|finsk\w*)",
    re.IGNORECASE,
)


def language_required_in_text(text, config):
    """A short quote of the place a job page asks for a language that is not accepted, or None when it does not.

    In English only the language's name next to language words counts, so "Polish clients" or "the German market"
    do not trigger it. In Polish only explicit wording counts, because "polski" there also means any Polish thing.
    """
    if not text:
        return None
    for pattern in (OTHER_LANGUAGES_IN_POLISH, *POLISH_IN_POLISH):
        match = pattern.search(text)
        if match:
            return quote_around(text, match.start(), match.end())
    if POLISH_NOT_REQUIRED.search(text):
        return None
    for name in config.get("other_language_names", []):
        for match in re.finditer(rf"\b{name}\b", text, re.IGNORECASE):
            if NOT_A_LANGUAGE_NOUN.match(text, match.end()):
                continue
            start, end = max(0, match.start() - POLISH_CUE_WINDOW), match.end() + POLISH_CUE_WINDOW
            if LANGUAGE_CUE.search(text[start:end]):
                return quote_around(text, match.start(), match.end())
    return None


def quote_around(text, start, end):
    window = text[max(0, start - 45): end + 45].strip()
    return ("…" if start > 45 else "") + re.sub(r"\s+", " ", window) + ("…" if end + 45 < len(text) else "")


def fold_ascii(text):
    return "".join(character for character in unicodedata.normalize("NFKD", text) if character.isascii())


COMPANY_SUFFIX = re.compile(
    r"(?:^|\s)(?:sp\.?\s*z\s*o\.?\s*o\.?|sp\.?\s*z\s*o\.?\s*o\.?\s*k\.?|sp\.?\s*k\.?|spolka\s+akcyjna|s\.?a\.?|ltd\.?|llc|inc\.?|"
    r"limited|gmbh|co\.?)\s*$"
)
LEVEL_WORDS = ("junior", "mid", "middle", "regular", "senior", "lead", "staff", "principal", "expert")
TITLE_ALIASES = {"react.js": "react", "reactjs": "react", "next.js": "nextjs", "nextjs": "nextjs"}
TITLE_SYNONYMS = {"developer": "engineer", "programmer": "engineer", "programista": "engineer", "inzynier": "engineer"}
PLACE_TOKENS = {"remote", "poland", "polska", "krakow", "warsaw", "warszawa", "wroclaw", "hybrid", "onsite", "office"}


IGNORED_TITLE_TOKENS = {"with", "and", "for", "the", "of", "in"} | PLACE_TOKENS


def company_key(company):
    """A company name without case, accents, punctuation and legal endings, so "Sii Polska Sp. z o.o." is "sii polska"."""
    key = " ".join(re.findall(r"[a-z0-9]+", fold_ascii(company or "").lower()))
    while True:
        shorter = COMPANY_SUFFIX.sub("", key).strip()
        if not shorter or shorter == key:
            return key
        key = shorter


def role_identity(company, title):
    """What makes a role the same role on two boards: the company, the words of the title and the level it names.

    Title words ignore gender endings ("Developer/ka", "Developerka"), location tags, "developer" versus
    "engineer" and punctuation, so "Senior Front-end Developer (React)" equals "Senior Frontend Engineer (React)".
    """
    folded = fold_ascii(title or "").lower()
    for spelling in ("front-end", "front end", "front_end"):
        folded = folded.replace(spelling, "frontend")
    tokens, levels = set(), set()
    for word in re.findall(r"[a-z0-9+#.]+", folded):
        token = normalize_skill(word, TITLE_ALIASES)
        if len(token) < 3 or token in IGNORED_TITLE_TOKENS:
            continue
        if token.endswith("ka") and len(token) > 6:
            token = token[:-2]
        token = TITLE_SYNONYMS.get(token, token)
        (levels if token in LEVEL_WORDS else tokens).add(token)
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
