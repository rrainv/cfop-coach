// Build a study plan from your own baseline: tick what you know, say how you like to turn, look, then use it.
import { $, api, post, S, head, toast, cancelTimers } from './core.js';
import { applyFocus } from './cases.js';
import { ask } from './dialog.js';
import { mountPicker, knownNow, handsHtml, prefsOf, planHtml } from './picker.js';

export async function renderBuilder(done) {
  cancelTimers(); const gen = S.gen;
  const { presets } = await api('/api/welcome'); if (gen !== S.gen) return;
  const known = knownNow();
  $('#view').innerHTML = `<div class="page">${head('Build your plan', '<button class="sm" id="bback">Back to the study plan</button>')}
    <p class="muted">Tick what you can already do without looking it up. Nothing changes until you choose to use the plan.</p>
    <div id="bknown"></div>
    <div class="group-head"><h2>How you like to turn</h2><span>Untick what you would rather avoid. An alg without it is chosen wherever one exists.</span></div>
    <div class="panel" id="bhands">${handsHtml}<label>Finish first <select id="bfirst"><option value="pll">PLL</option><option value="oll">OLL</option></select></label></div>
    <p><button class="primary" id="bshow">Show my plan</button></p><div id="bplan"></div></div>`;
  let shown = null;
  const changed = () => { shown = null; $('#bplan').innerHTML = ''; };        // the plan shown must match the answers
  mountPicker($('#bknown'), presets, known, changed);
  $('#bhands').onchange = changed;
  $('#bback').onclick = done;
  $('#bshow').onclick = async () => {
    const body = { known: [...known], prefs: { ...prefsOf($('#bhands')), first: $('#bfirst').value } }, program = await post('/api/program/preview', body);
    if (gen !== S.gen) return;
    shown = body;
    $('#bplan').innerHTML = planHtml(program) + '<p><button class="primary" id="buse">Use this plan</button></p>';
    applyFocus($('#bplan'));
    $('#buse').onclick = use;
    $('#bplan').scrollIntoView({ block: 'start' });
  };
  async function use() {
    const yes = await ask({ title: 'Use this plan?', body: '<p>Ticked cases become comfortable.</p><p>Known cases you unticked become unseen and lose their repeat dates.</p><p>Your current plan is kept, and you can switch back to it. A backup is made first.</p>', actions: [{ label: 'Use this plan', value: true, kind: 'primary' }, { label: 'Cancel', value: null }] });
    if (!yes || !shown) return;
    S.plan = await post('/api/program', shown); S.user = await api('/api/state'); toast('Your plan is ready'); done();
  }
}
