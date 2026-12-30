// The page where people can leave a tip. Empty: nothing about it is shown anywhere. Only an https address counts.
export const SUPPORT = 'https://ko-fi.com/rainvv';

/** The one line about tips, at the end of Settings, About. */
export const supportHtml = (url = SUPPORT) => /^https:\/\/[\w.-]+\.[a-z]{2,}(\/[\w./-]*)?$/.test(url)
  ? `<div class="field"><span>Support the app<small>It is free and stays free. If it helps you, you can leave a tip. The page opens in your browser.</small></span><a class="btn" id="support" href="${url}" target="_blank" rel="noopener">Leave a tip</a></div>` : '';
