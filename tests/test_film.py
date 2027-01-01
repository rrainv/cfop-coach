"""Filming a solve (web/film-record.js) with a camera and a recorder that are not there: nothing opens a real one."""
import json, shutil, subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).parent.parent

NODE = """
const web = process.argv[1], fake = process.argv[2];
const { createFilm, clockAt, why, typeFor, ending, TAIL, ROLL } = await import(web + 'film-record.js');
const { made, fakeCamera, FakeRecorder } = await import(fake);
let clock = 0, waits = [], beats = [], refused = '';
const told = [], clips = [], out = {};
const tell = { live() { told.push('live'); }, clip(c) { clips.push(c); told.push('clip'); }, none() { told.push('none'); }, say(t) { if (t) told.push(t); }, off() { told.push('off'); } };
const film = createFilm({ devices: fakeCamera(() => refused), Recorder: FakeRecorder, tell, now: () => clock,
  later: (f, ms) => waits.push({ f, ms }) && waits.length, never: id => { if (id) waits[id - 1].f = null; }, every: (f, ms) => beats.push({ f, ms }) && beats.length, stopEvery: id => { if (id) beats[id - 1].f = null; } });
const beat = () => beats.filter(b => b.f).forEach(b => b.f());
const pass = () => waits.splice(0).forEach(w => w.f?.());
const running = () => made.recorders.filter(r => r.state === 'recording').map(r => r.n);

out.beforeClick = [made.asked.length, film.open];
film.run(); film.stop({ t0: 0, total: 5 }); film.cancel();                          // off: the timer's calls do nothing
out.whileOff = made.recorders.length;
refused = 'NotAllowedError'; out.refused = [await film.on(), told.splice(0)];
refused = '';
await film.on(); out.asked = made.asked.at(-1);
clock = ROLL; beat(); clock = 2 * ROLL; beat(); out.waiting = running();               // two at most, the oldest given up
clock = 2 * ROLL + 500; film.run(); out.run = running();
const t0 = clock; clock += 7000; film.stop({ t0, total: 7000 });
out.tail = [running().length, waits.at(-1).ms];
pass(); out.clip = [clips.length, clips[0].offset, clips[0].total, clips[0].type, await clips[0].blob.text()];
// a run given up keeps nothing; a new solve during the moment after a stop takes the place of the clip
film.run(); film.cancel(); pass(); out.cancelled = clips.length;
film.run(); film.stop({ t0: clock, total: 1000 }); film.run(); pass(); out.overtaken = clips.length;
film.off(); out.off = [made.streams.at(-1).track.stopped, running(), beats.filter(b => b.f).length, film.open];
// switched off while the camera is still opening
const opening = film.on(); film.off(); out.late = [await opening, made.streams.at(-1).track.stopped];
told.length = 0; await film.on(); made.streams.at(-1).track.onended(); out.unplugged = [told.slice(), film.open];
out.none = createFilm({ devices: undefined, Recorder: FakeRecorder, tell }); told.length = 0; out.none = [await out.none.on(), told.splice(0)];
out.words = ['NotFoundError', 'NotReadableError', 'Odd'].map(name => why({ name }));
out.clock = [clockAt(1, 2.5, 7000), clockAt(2.5, 2.5, 7000), clockAt(3.75, 2.5, 7000), clockAt(60, 2.5, 7000)];
out.types = [typeFor(FakeRecorder.isTypeSupported), typeFor(() => false), ending('video/mp4'), ending('video/webm;codecs=vp9'), TAIL];
console.log(JSON.stringify(out)); process.exit(0);
"""


@pytest.fixture(scope="module")
def out():
    if not shutil.which("node"):
        pytest.skip("needs Node")
    run = subprocess.run(["node", "--input-type=module", "-e", NODE, (ROOT / "web").as_uri() + "/", (ROOT / "tests" / "film_fake.mjs").as_uri()],
                         capture_output=True, text=True, encoding="utf-8", timeout=60)
    assert run.returncode == 0, run.stderr
    return json.loads(run.stdout)


def test_the_camera_is_opened_only_when_asked_and_without_sound(out):
    assert out["beforeClick"] == [0, False] and out["whileOff"] == 0
    assert out["asked"]["audio"] is False and out["asked"]["video"]


def test_a_refused_or_missing_camera_says_so(out):
    assert out["refused"] == [False, ["The app may not use the camera. Allow it when Windows or the browser asks."]]
    assert out["none"] == [False, ["This computer cannot record the camera."]]
    assert out["words"] == ["There is no camera on this computer.", "Another program is using the camera.", "The camera could not be opened."]


def test_the_clip_begins_before_the_clock_and_ends_a_moment_after(out):
    assert out["waiting"] == [1, 2] and out["run"] == [1]              # the older of the two goes on
    assert out["tail"] == [2, 1000]                                    # it still records, and the next one has begun
    count, offset, total, kind, text = out["clip"]
    assert (count, total, kind, text) == (1, 7000, "video/webm", "clip 1") and offset == 2.5


def test_a_run_given_up_or_overtaken_leaves_no_clip(out):
    assert out["cancelled"] == 1 and out["overtaken"] == 1


def test_the_camera_is_closed_when_switched_off_or_gone(out):
    assert out["off"] == [True, [], 0, False]
    assert out["late"] == [False, True]
    assert out["unplugged"] == [["live", "The camera stopped.", "off"], False]


def test_the_time_beside_the_picture_is_the_clock(out):
    assert out["clock"] == [0, 0, 1250, 7000]
    assert out["types"] == ["video/webm", "", "mp4", "webm", 1000]


def test_the_page_may_play_its_own_recording():
    from app.front import POLICY
    assert "media-src 'self' blob:;" in POLICY
