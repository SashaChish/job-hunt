"""SOURCES lists them in the order of BOARD_NAMES in src/core/constants/boards.ts."""
from boards import ashby, bulldogjob, greenhouse, justjoin, lever, luxoft, nofluffjobs, onlyfrontendjobs, pracuj, solidjobs, theprotocol
# What find_jobs.py uses of the readers, so that it reads the boards through this module alone.
from boards.common import CONNECTION_ERRORS, REQUEST_PAUSE_SECONDS, ROW_ERRORS, fetch_json, text_values

EXCHANGE_RATES_URL = "https://api.nbp.pl/api/exchangerates/tables/a/?format=json"
BOARDS = (nofluffjobs, justjoin, onlyfrontendjobs, solidjobs, bulldogjob, pracuj, theprotocol, luxoft, greenhouse, lever, ashby)

# These are constants, and a row with the key of the board may override one, as a check does that
# points a board at a listener.
BOARD_CONSTANTS = {board.KEY: board.CONSTANTS for board in BOARDS}

# Every board is asked for the words of the role; the career pages are the boards that need a row of their own.
SETTINGS_KEYS = (
    "greenhouse", "lever", "ashby",
    "role", "location", "pay", "level", "languages", "cv", "freshness", "companies",
)

# "opens_job_page" is False for a board whose listing already holds the whole ad: the run then does not wait before
# the enrichment, since no page is asked for.
SOURCES = {board.NAME: board.SOURCE for board in BOARDS}
