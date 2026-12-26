"""The job boards a run can read, and what a run needs of the search rules.

Each board is a module of boards/: its name, its reader and the constants the reader is built around. SOURCES lists
them in the order of BOARD_NAMES in src/core/constants/boards.ts.
"""
from boards import ashby, bulldogjob, greenhouse, justjoin, lever, luxoft, nofluffjobs, onlyfrontendjobs, pracuj, solidjobs, theprotocol
# What find_jobs.py uses of the readers, so that it reads the boards through this module alone.
from boards.common import CONNECTION_ERRORS, REQUEST_PAUSE_SECONDS, ROW_ERRORS, fetch_json, text_values

EXCHANGE_RATES_URL = "https://api.nbp.pl/api/exchangerates/tables/a/?format=json"
BOARDS = (nofluffjobs, justjoin, onlyfrontendjobs, solidjobs, bulldogjob, pracuj, theprotocol, luxoft, greenhouse, lever, ashby)

# What each reader is built around. What the owner sets is the board's row of the search rules; these are constants,
# and a row with the key of the board may override one, as a check does that points a board at a listener.
BOARD_CONSTANTS = {board.KEY: board.CONSTANTS for board in BOARDS}

# What a run needs of the search rules. The settings of the owner are one row per board that has some, and one row
# per section of the general rules. A board's address and page limits are constants (BOARD_CONSTANTS) that such a
# row may override, and exchange_rates is added by the run from what the bank published.
SETTINGS_KEYS = (
    "nofluffjobs", "justjoin", "solidjobs", "pracuj", "theprotocol", "luxoft", "greenhouse", "lever", "ashby",
    "role", "location", "pay", "level", "languages", "cv", "freshness", "companies",
)

# "opens_job_page" is False for a board whose listing already holds the whole ad: the run then does not wait before
# the enrichment, since no page is asked for.
SOURCES = {board.NAME: board.SOURCE for board in BOARDS}
