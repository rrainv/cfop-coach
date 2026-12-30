"""One alg, several cases: what web/alg-kin.js says about the mirror image and the way back is what the simulator does."""
from pipeline.algs import mirror_alg
from pipeline.cube import Cube
from pipeline.scrambles import dataset, inverse
from tests.test_player import node

ST = dataset()["stages"]
SAY = """const g = await import(web + '/alg-kin.js'); console.log(JSON.stringify(data.algs.map(a => g.kinOf(data.stage, data.cases, a).map(k => ({ ...k, mask: g.maskOf(k.view), before: g.before(k.alg) })))))"""


def ask(stage):
    cases = [{"id": c["id"], "fixed_setup": c["fixed_setup"]} for c in ST[stage]]
    algs = [(str(c["id"]), a["alg"]) for c in ST[stage] for a in c["algs"]]
    return algs, node(SAY, {"stage": stage, "cases": cases, "algs": [a for _, a in algs]})


def solves(stage, cid, alg):
    """Does it solve the case, whatever turn of the top is needed before and after?"""
    c = next(x for x in ST[stage] if str(x["id"]) == cid)
    for pre in ("", "U", "U2", "U'"):
        cube = Cube.solved().apply(f"{c['fixed_setup']} {pre} {alg}")
        if stage == "oll" and cube.u_layer_solved_below():
            return True
        if stage == "pll" and any(Cube.solved().apply(f"{c['fixed_setup']} {pre} {alg} {post}").is_solved() for post in TOPS):
            return True
    return False


# an alg may leave the whole cube turned, so the last turn of the top can be a turn of any side
TOPS = [""] + [f + e for f in "URFDLB" for e in ("", "2", "'")]


def test_every_kin_solves_the_case_it_is_given_for():
    for stage in ("oll", "pll"):
        algs, got = ask(stage)
        assert len(algs) == len(got)
        for (cid, alg), kin in zip(algs, got):
            assert kin or inverse(alg).split() == alg.split() == mirror_alg(alg).split(), (stage, cid, alg)
            for k in kin:
                assert solves(stage, k["id"], k["alg"]), (stage, cid, alg, k)
                start = Cube.solved().apply(k["before"])                   # the picture: held like this, the alg solves it
                assert start.normalised().stickers == start.stickers and done(stage, start.apply(k["alg"])), (stage, cid, alg, k)
                assert "".join(str(int(x)) for x in start.u_layer_mask()) == k["mask"], (stage, cid, alg, k)


def done(stage, cube):
    return cube.is_solved() if stage == "pll" else cube.u_layer_solved_below()


def tail(moves):
    """The moves without the turns of the whole cube at both ends."""
    m = moves.split()
    while m[0][0] in "xyz":
        m = m[1:]
    while m[-1][0] in "xyz":
        m = m[:-1]
    return m


def state(moves):
    return sorted(Cube.solved().apply(moves).stickers)


def test_the_moves_are_the_mirror_and_the_way_back():
    algs, got = ask("oll")
    for (_, alg), kin in zip(algs, got):
        by = {k["way"]: k["alg"] for k in kin}
        if "back" in by:
            assert tail(by["back"]) == tail(inverse(alg)), alg
        if "mirror" in by:
            assert state(by["mirror"]) == state(mirror_alg(alg)), alg


def test_known_pairs():
    sune = next(c for c in ST["oll"] if c["id"] == 27)["algs"][0]["alg"]
    algs, got = ask("oll")
    kin = {k["way"]: k["id"] for k in got[[a for _, a in algs].index(sune)]}
    assert kin == {"mirror": "26", "back": "26", "both": "27"}
    algs, got = ask("pll")
    ua = [{k["way"]: k["id"] for k in g} for (cid, _), g in zip(algs, got) if cid == "Ua"]
    assert all(k.get("mirror", "Ub") == "Ub" and k.get("back", "Ub") == "Ub" for k in ua)


def test_the_picture_is_the_case_before_the_alg():
    cases = [(c["fixed_setup"], c["algs"][0]) for c in ST["oll"]]
    got = node("const g = await import(web + '/alg-kin.js'); console.log(JSON.stringify(data.map(s => g.maskOf(g.look(s)))))", [s for s, _ in cases])
    assert got == ["".join(str(int(x)) for x in Cube.solved().apply(s).u_layer_mask()) for s, _ in cases]
    pll = ST["pll"]
    got = node("const g = await import(web + '/alg-kin.js'); console.log(JSON.stringify(data.map(s => g.pllOf(g.look(s)))))", [c["fixed_setup"] for c in pll])
    assert got == [[c["view"], c["bl"]] for c in pll]
