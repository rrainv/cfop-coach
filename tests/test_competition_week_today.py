"""Today in the week before a competition: no new cases, and a round or an attempt in the event you entered."""
import json

from tests.test_player import node, pytestmark  # noqa: F401  (needs node)

PAGE = """const { El, wait, log } = await import(web + '/../tests/page_stub.mjs');
  process.removeAllListeners('unhandledRejection'); process.on('unhandledRejection', () => {});
  globalThis.localStorage = { d: {}, getItem(k) { return this.d[k] ?? null; }, setItem(k, v) { this.d[k] = String(v); }, removeItem(k) { delete this.d[k]; } };
  document.documentElement.style.removeProperty = () => {}; globalThis.getComputedStyle = () => ({ getPropertyValue: () => '' });
  const menu = ['333', 'pyra', 'fmc', 'mbld'].map(id => Object.assign(new El(), { dataset: { event: id } })); menu.forEach(g => { g.querySelector('.evhead').textContent = g.dataset.event; }); document.querySelectorAll = s => s === '#tabs .event' ? menu : [];
  const asked = []; globalThis.fetch = async u => { asked.push(String(u)); const body = String(u).includes('/api/due') ? { events: [] } : String(u).includes('/api/today') ? { reviews_today: 0 }
    : /\\/api\\/(pyra|fmc)\\/(cases|library)/.test(u) ? data[u.split('/')[2]] : /\\/states/.test(u) ? {} : { stats: {}, sessions: [], solves: [] }; return { ok: true, status: 200, headers: { get: () => null }, json: async () => body }; };
  const { store } = await import(web + '/store.js'), home = await import(web + '/home.js');
  const day = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('en-CA'); }, enter = (n, ...events) => store.setItem('compWeek', JSON.stringify({ date: day(n), events }));
"""


def test_suggestions_hear_about_the_competition():
    got = node(PAGE + """const out = []; const ask = (...a) => { enter(...a); out.push(home.compQuery()); };
      out.push(home.compQuery()); ask(5, 'pyra', '3x3'); ask(5, 'pyra'); ask(0, 'fmc'); ask(3, '4bld', 'fmc'); ask(-1, '3x3'); ask(40, '3x3'); ask(5);
      ask(3, '3x3'); ask(2, '3x3'); store.setItem('compWeekDone', JSON.stringify({ date: day(5), ids: ['5.r.pyra'] })); ask(5, 'pyra');
      store.setItem('compWeek', 'broken'); out.push(home.compQuery()); console.log(JSON.stringify(out)); process.exit(0)""", None)
    assert got == ["", "?days=5&event=3x3", "?days=5&event=pyra", "?days=0&event=fmc", "?days=3&event=4bld", "", "", "", "?days=3&event=3x3", "?days=2&event=3x3&rounds=false", "?days=5&event=pyra&rounds=false", ""]


def test_today_without_the_3x3_offers_a_round_and_no_new_cases():
    from fastapi.testclient import TestClient
    from app.main import app
    with TestClient(app) as client:
        cases = {"pyra": client.get("/api/pyra/cases").json(), "fmc": client.get("/api/fmc/library").json()}
    got = node(PAGE + """const { renderEventToday, planFor } = await import(web + '/today-event.js'), view = document.querySelector('#view'), out = {};
      const plan = await planFor('pyra'), now = plan.now(); out.fresh = now.work.length > 0 && !now.due.length && !now.learning.length;
      const see = async (name, events) => { store.setItem('myEvents', events); document.querySelector('#view').innerHTML = ''; await renderEventToday([], () => {}); const h = view.innerHTML; (out.lesson ||= {})[name] = h.includes('data-lesson'); out[name] = [h.includes('data-cases'), h.match(/Do an? (round|attempt) by competition rules/)?.[1] || '', h.match(/is in (\\d+) days/)?.[1] || '']; };
      await see('before', 'pyra'); enter(5, 'pyra'); await see('week', 'pyra'); enter(1, 'pyra'); await see('eve', 'pyra'); enter(-1, 'pyra'); await see('after', 'pyra');
      enter(5, 'pyra'); store.setItem('start:pyra', 'new'); await see('beginner', 'pyra'); store.removeItem('start:pyra');
      enter(4, 'mbld'); await see('blind', 'mbld'); enter(4, 'fmc'); await see('moves', 'fmc');
      console.log(JSON.stringify(out)); process.exit(0)""", cases)
    assert got["fresh"] and got["before"] == [True, "", ""] and got["after"] == [True, "", ""]
    assert got["week"] == [False, "round", "5"] and got["eve"] == [False, "", ""]
    assert got["lesson"] == {"before": True, "week": False, "eve": False, "after": True, "beginner": True, "blind": False, "moves": False}
    assert got["blind"][1:] == ["attempt", "4"] and got["moves"] == [False, "attempt", "4"]
