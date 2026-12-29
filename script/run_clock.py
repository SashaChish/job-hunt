import time

SLEEP_TOLERANCE_SECONDS = 60
STARTED_ON = (time.monotonic(), time.time())


class WentToSleep(BaseException):
    def __init__(self, seconds):
        super().__init__(seconds)
        self.seconds = seconds


def slept_seconds():
    monotonic, wall = time.monotonic(), time.time()
    return (wall - STARTED_ON[1]) - (monotonic - STARTED_ON[0])


def end_if_slept():
    slept = slept_seconds()
    if slept > SLEEP_TOLERANCE_SECONDS:
        raise WentToSleep(slept)


def format_duration(seconds):
    hours, minutes = divmod(int(seconds) // 60, 60)
    if hours and minutes:
        return f"{hours} h {minutes} min"
    return f"{hours} h" if hours else f"{minutes} min"


def out_of_time(deadline):
    end_if_slept()
    return time.monotonic() >= deadline
