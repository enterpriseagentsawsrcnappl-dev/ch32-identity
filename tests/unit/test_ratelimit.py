"""Rate limiting: fixed window per scope key, with an injected clock."""

from app.tools import MemoryCounter, RateLimiter


def test_scope_is_refused_after_the_limit_inside_one_window(clock):
    limiter = RateLimiter(MemoryCounter(), 60, clock=clock)
    results = [limiter.hit("login:user:alice", 3)[0] for _ in range(5)]
    assert results == [True, True, True, False, False]


def test_refused_hit_reports_seconds_until_the_window_resets(clock):
    limiter = RateLimiter(MemoryCounter(), 60, clock=clock)
    clock.now = 1_800_000_030.0  # 30 seconds into a window
    for _ in range(2):
        limiter.hit("login:user:bob", 1)
    allowed, retry_after = limiter.hit("login:user:bob", 1)
    assert allowed is False
    assert 1 <= retry_after <= 30


def test_limit_resets_in_the_next_window(clock):
    limiter = RateLimiter(MemoryCounter(), 60, clock=clock)
    assert [limiter.hit("login:user:carol", 1)[0] for _ in range(2)] == [True, False]
    clock.now += 61
    assert limiter.hit("login:user:carol", 1)[0] is True


def test_counters_are_separate_per_scope(clock):
    limiter = RateLimiter(MemoryCounter(), 60, clock=clock)
    assert limiter.hit("login:user:dave", 1)[0] is True
    assert limiter.hit("login:user:dave", 1)[0] is False
    assert limiter.hit("login:user:erin", 1)[0] is True
    assert limiter.hit("login:source:10.0.0.9", 1)[0] is True


def test_memory_counter_drops_windows_that_have_passed():
    counter = MemoryCounter()
    counter.incr("k", 1, 120)
    counter.incr("k", 2, 120)
    assert set(counter._counts) == {("k", 2)}
