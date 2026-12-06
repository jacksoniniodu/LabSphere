"""Exercise the Spring API on a disposable local database, using only Python's standard library.

Start a fresh local test stack, export its three LAB_*_PASSWORD variables and run
python scripts/smoke.py --disposable http://127.0.0.1:8080
The test creates bookings and toggles maintenance on equipment 2.
"""
import argparse
import json
import os
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from http.cookiejar import CookieJar
from threading import Barrier
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import Request, HTTPCookieProcessor, ProxyHandler, build_opener


def session():
    return build_opener(ProxyHandler({}), HTTPCookieProcessor(CookieJar()))


def call(client, path, data=None, expected=200):
    body = json.dumps(data).encode() if data is not None else None
    req = Request(base + "/api" + path, data=body, headers={"Content-Type": "application/json"})
    try:
        response = client.open(req, timeout=10)
    except HTTPError as error:
        response = error
    with response:
        status = response.status
        raw = response.read()
    if expected is not None and status != expected:
        raise AssertionError(f"{path}: expected {expected}, received {status}: {raw[:300]!r}")
    return status, json.loads(raw) if raw else None


def run():
    users = {}
    for role in ("researcher", "manager", "technician"):
        client = session()
        call(client, "/login", {"role": role, "password": os.environ[f"LAB_{role.upper()}_PASSWORD"]})
        users[role] = client
    researcher, manager, tech = (users[r] for r in ("researcher", "manager", "technician"))
    instrument = 2
    guest = session()
    _, view = call(guest, "/desk")
    assert view["role"] == "guest" and view["bookings"] == [] and view["qualifications"] == []
    assert len(view["equipment"]) >= 2
    call(guest, "/bookings", {}, 401)
    call(researcher, "/training", {}, 403)
    call(manager, "/equipment/2/maintenance", {"active": True, "note": "test"}, 403)
    print("PASS guest visibility and role authorization")

    start = (datetime.now(timezone.utc) + timedelta(days=2)).replace(hour=9, minute=0, second=0, microsecond=0)
    end = start + timedelta(hours=1)
    batch = str(uuid.uuid4())
    def book(suffix, begin=start, finish=end, expected=200):
        purpose = f"Smoke test {batch} {suffix}"
        call(researcher, "/bookings", {"equipmentId": instrument, "purpose": purpose,
                                      "startsAt": begin.isoformat(), "endsAt": finish.isoformat()}, expected)
        if expected == 200:
            desk = call(manager, "/desk")[1]
            return next(b["id"] for b in desk["bookings"] if b["purpose"] == purpose)

    def decide(booking_id, expected):
        return call(manager, f"/bookings/{booking_id}/decision", {"decision": "approved"}, expected)[0]
    call(tech, "/equipment/2/maintenance", {"active": False, "note": ""})
    first, second = book("a"), book("b")
    call(manager, "/training", {"equipmentId": instrument, "validUntil": (start.date() - timedelta(days=1)).isoformat()})
    decide(first, 409)
    call(manager, "/training", {"equipmentId": instrument, "validUntil": end.date().isoformat()})
    print("PASS expired training blocks approval")

    barrier = Barrier(2)
    def compete(booking_id):
        barrier.wait(timeout=5)
        return decide(booking_id, None)
    with ThreadPoolExecutor(max_workers=2) as pool:
        outcomes = list(pool.map(compete, (first, second)))
    assert sorted(outcomes) == [200, 409], outcomes
    winner = (first, second)[outcomes.index(200)]
    decide(winner, 409)
    neighbor = book("adjacent", end, end + timedelta(hours=1))
    decide(neighbor, 200)
    print("PASS simultaneous conflicting approvals and adjacent slots")

    call(tech, "/equipment/2/maintenance", {"active": True, "note": "Scheduled smoke test"})
    desk = call(manager, "/desk")[1]
    statuses = {b["id"]: b["status"] for b in desk["bookings"]}
    assert all(statuses[i] == "cancelled" for i in (first, second, neighbor))
    assert not any(slot["equipmentId"] == instrument for slot in desk["occupancy"])
    book("blocked", expected=409)
    call(tech, "/equipment/2/maintenance", {"active": False, "note": ""})
    decide(winner, 409)
    print("PASS maintenance cancellation persists after the instrument returns to service")

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--disposable", required=True, metavar="LOCAL_URL")
    base = parser.parse_args().disposable.rstrip("/")
    if urlsplit(base).hostname not in {"127.0.0.1", "localhost", "::1"}:
        parser.error("Supply the loopback URL of a disposable test database.")
    run()
