"""Moving the panels beside the clock: the layout stays whole whatever was kept and wherever a panel is dropped."""
from tests.test_scramblers import needs_node, node


@needs_node
def test_a_layout_always_has_every_panel_once():
    got = node("""await import(web + '/../tests/page_stub.mjs'); const { PANELS, USUAL, readLayout, moved, nudged, target } = await import(web + '/timer-panels.js');
      const whole = l => { const all = [...l.left, ...l.right, ...l.off]; return all.length === PANELS.length && new Set(all).size === PANELS.length; }, usual = readLayout('');
      let l = usual, ok = 0, seed = 7; const r = n => (seed = seed * 48271 % 2147483647) % n;
      for (let i = 0; i < 2000; i++) { const id = PANELS[r(5)][0]; l = r(2) ? moved(l, id, ['left', 'right', 'off'][r(3)], r(7) - 1) : l.off.includes(id) ? l : nudged(l, id, r(2) ? 1 : -1); ok += whole(l); }
      const cols = { left: { box: { left: 0, right: 200, top: 0, bottom: 500 }, mids: [100, 300] }, right: { box: { left: 800, right: 1100, top: 0, bottom: 300 }, mids: [] } };
      console.log(JSON.stringify([usual, whole(readLayout('nonsense')), whole(readLayout('{"left":["tools","tools","zzz"],"right":5}')), readLayout('{"left":["tools"],"right":["times"]}'), ok,
        moved(usual, 'times', 'left', 1).left, nudged(usual, 'times', -1) === usual, target(50, 90, cols), target(50, 200, cols), target(450, 400, cols), target(900, 40, cols), JSON.stringify(readLayout('')) === JSON.stringify(USUAL)])); process.exit(0);""")
    assert got[0] == {"left": ["times", "next", "list"], "right": ["tools"], "off": ["more"]} and got[1] and got[2]
    assert got[3] == {"left": ["tools", "next", "list"], "right": ["times"], "off": ["more"]} and got[4] == 2000
    assert got[5] == ["next", "times", "list"] and got[6]
    assert got[7:11] == [{"side": "left", "at": 0}, {"side": "left", "at": 1}, {"side": "left", "at": 2}, {"side": "right", "at": 0}] and got[11]
