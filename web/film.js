// "Film my solves" on the timer: the camera in a panel whose size never changes, and the last clip to step through. Everything
// stays on this computer; the clip lives until the next solve, and no sound is recorded. The recorders are in film-record.js.
import { clockAt, createFilm, ending } from './film-record.js';
import { fmt } from './clock-text.js';

const HTML = `<section class="tpanel tfilm"><h2>Camera</h2><label class="filmswitch"><input type="checkbox" data-on> Film my solves</label>
  <div class="filmbody" hidden><div class="filmbox"><video playsinline muted aria-label="The camera"></video></div>
    <div class="filmtime"><span class="muted">Clock at this picture</span> <b data-clock>–</b></div>
    <input type="range" min="0" max="1000" value="0" data-seek aria-label="Place in the video" disabled>
    <div class="row center filmrow"><button class="sm" data-back disabled>Frame back</button><button class="sm filmplay" data-play disabled>Play</button><button class="sm" data-forward disabled>Frame on</button></div>
    <div class="seg filmspeed" role="group" aria-label="Speed">${[['1', '1×'], ['0.5', '½×'], ['0.25', '¼×']].map(([v, l]) => `<button data-speed="${v}" class="${v === '1' ? 'on' : ''}" aria-pressed="${v === '1'}" disabled>${l}</button>`).join('')}</div>
    <div class="row center filmrow"><button class="sm ghost" data-save disabled>Save the video</button><button class="sm ghost" data-live disabled>Show the camera</button></div></div>
  <p class="muted filmsay" role="status"></p></section>`;

/** Make one for each timer: `watch` goes to mountTimer, `attach(root, mounted)` puts the panel in and answers what destroys both. */
export function filmPanel() {
  let film = null;
  return {
    watch(what, info) { try { film?.[what](info); } catch { /* the camera must never stop the timer */ } },
    attach(root, mounted) {
      const timer = root.querySelector('.timer'); if (!timer) return mounted;
      root.querySelector(timer.classList.contains('no-right') ? '.tleft' : '.tright').insertAdjacentHTML('beforeend', HTML);
      const box = root.querySelector('.tfilm'), $ = s => box.querySelector(s), video = $('video');
      let clip = null, url = '', stream = null, showing = false, speed = 1, fps = 30, raf = 0, dead = false;
      const say = text => { $('.filmsay').textContent = text; };
      const controls = () => {
        const on = showing && !!clip;
        ['[data-back]', '[data-play]', '[data-forward]', '[data-seek]', '[data-save]'].forEach(s => { $(s).disabled = !on; });
        box.querySelectorAll('[data-speed]').forEach(b => { b.disabled = !on; });
        $('[data-live]').disabled = !clip; $('[data-live]').textContent = showing ? 'Show the camera' : 'Show the video';
        $('[data-play]').textContent = on && !video.paused ? 'Pause' : 'Play';
      };
      const length = () => Number.isFinite(video.duration) && video.duration > 0 ? video.duration : clip ? clip.offset + clip.total / 1000 + 1 : 0;
      const at = () => {
        if (!showing || !clip) { $('[data-clock]').textContent = '–'; return; }
        $('[data-clock]').textContent = fmt(clockAt(video.currentTime, clip.offset, clip.total));
        $('[data-seek]').value = String(Math.round(1000 * video.currentTime / length()) || 0);
      };
      const follow = () => { cancelAnimationFrame(raf); const tick = () => { at(); if (!dead && showing && !video.paused) raf = requestAnimationFrame(tick); }; tick(); };
      function live() {
        showing = false; video.pause(); video.removeAttribute('src'); video.srcObject = stream; if (stream) video.play()?.catch?.(() => {});
        at(); controls();
      }
      function show() {
        if (!clip) return;
        showing = true; video.pause(); video.srcObject = null; video.src = url; video.playbackRate = speed; video.defaultPlaybackRate = speed;
        at(); controls();
      }
      const forget = () => { if (url) URL.revokeObjectURL(url); url = ''; clip = null; };
      // a recording has no length written in it: going far past the end makes the window find it, and then it can be moved in
      video.onloadedmetadata = () => { if (showing && !Number.isFinite(video.duration)) { video.ondurationchange = () => { if (!Number.isFinite(video.duration)) return; video.ondurationchange = null; video.currentTime = 0; }; video.currentTime = 1e7; } };
      video.onseeked = video.ontimeupdate = at;
      video.onplay = video.onpause = video.onended = () => { controls(); follow(); };
      const shut = () => { film?.off(); film = null; stream = null; forget(); showing = false; video.pause(); video.removeAttribute('src'); video.srcObject = null; $('.filmbody').hidden = true; $('[data-on]').checked = false; };
      const tell = {
        say, off: shut,
        live(s) { stream = s; fps = s.getVideoTracks?.()[0]?.getSettings?.().frameRate || 30; live(); },
        none() { forget(); },
        clip(c) { forget(); clip = c; url = URL.createObjectURL(c.blob); show(); },
      };
      $('[data-on]').onchange = async e => {
        if (!e.target.checked) { shut(); say(''); return; }
        film = createFilm({ devices: globalThis.navigator?.mediaDevices, Recorder: globalThis.MediaRecorder, tell });
        const mine = film; $('.filmbody').hidden = false; say('Opening the camera.');
        if (!await mine.on() && mine === film && !dead) { const words = $('.filmsay').textContent; shut(); say(words); }
      };
      const move = by => { video.pause(); video.currentTime = Math.max(0, Math.min(length(), video.currentTime + by)); };
      $('[data-back]').onclick = () => move(-1 / fps);
      $('[data-forward]').onclick = () => move(1 / fps);
      $('[data-play]').onclick = () => { if (!video.paused) return video.pause(); if (video.ended) video.currentTime = 0; video.playbackRate = speed; video.play()?.catch?.(() => say('The video could not be played.')); };
      $('[data-seek]').oninput = e => { video.pause(); video.currentTime = e.target.value / 1000 * length(); };
      $('[data-seek]').onpointerup = e => e.target.blur();             // dragged with the mouse, it must not keep Space from the timer
      box.querySelectorAll('[data-speed]').forEach(b => { b.onclick = () => { speed = +b.dataset.speed; video.playbackRate = speed; box.querySelectorAll('[data-speed]').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); }); }; });
      $('[data-save]').onclick = () => { if (!clip) return; const a = document.createElement('a'); a.href = url; a.download = `solve-${new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')}.${ending(clip.type)}`; a.click(); };
      $('[data-live]').onclick = () => { if (showing) live(); else show(); };
      return { ...mounted, destroy() { dead = true; cancelAnimationFrame(raf); if (film || clip) shut(); mounted.destroy(); } };
    },
  };
}
