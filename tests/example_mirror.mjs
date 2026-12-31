// The one-handed example solves as the right hand gets them. Run by tests/test_examples_oh.py.
await import(web.replace(/web$/, 'tests') + '/page_stub.mjs');
const { store } = await import(web + '/store.js'), { examplesOf } = await import(web + '/event-examples.js');
const left = await examplesOf('oh'); store.setItem('ohHand', 'right'); const right = await examplesOf('oh');
console.log(JSON.stringify({ left, right })); process.exit(0);
