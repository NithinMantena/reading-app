import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';

const id = '11111111-1111-4111-8111-111111111111';
let http, client, transport;
const requests = [];
// Scripted API state for the book flows.
const state = { bookStatus: 'reading', existing: false, sessions: [] };
const book = { id, title: 'Example Book', authors: ['A. Writer'], version: 3, topics: [], cover_url: null, isbn: null, description: null, why_read: null, recommended_by: null };
before(async () => {
  http = createServer(async (req, res) => {
    let raw = ''; for await (const chunk of req) raw += chunk;
    const data = raw ? JSON.parse(raw) : undefined;
    requests.push({ path: req.url, method: req.method, headers: req.headers, body: data });
    res.setHeader('Content-Type', 'application/json');
    if (req.url.startsWith('/v1/jobs/')) res.end(JSON.stringify({ id, status: 'succeeded', checkpoint: { huge: 'private candidate evidence' }, batch_id: id }));
    else if (req.url === '/v1/recommendation-jobs') res.end(JSON.stringify({ jobs: [{ id, kind: data.kind, checkpoint: {} }], warnings: [] }));
    else if (req.url === '/v1/me') res.end(JSON.stringify({ timeZone: 'America/Chicago' }));
    else if (req.url.startsWith('/v1/book-lookup')) res.end(JSON.stringify({ lookup: 'ok', candidates: [{ title: 'Example Book', authors: ['A. Writer'], isbn: '9780000000002', cover_url: 'https://covers.openlibrary.org/b/id/1-M.jpg' }], in_library: [], topics_in_use: [{ topic: 'History', books: 4 }] }));
    else if (req.method === 'POST' && req.url === '/v1/books') res.end(JSON.stringify({ ...book, ...data, library_status: 'want_to_read', ...(state.existing ? { existing: true } : {}) }));
    else if (req.method === 'GET' && req.url === `/v1/books/${id}`) res.end(JSON.stringify({ ...book, library_status: state.bookStatus, sessions: state.sessions }));
    else if (req.method === 'POST' && req.url === `/v1/books/${id}/sessions`) res.end(JSON.stringify({ session: { id, ...data }, book: { ...book, library_status: 'finished' } }));
    else if (req.method === 'PATCH' && data?.version === 1) { res.statusCode = 409; res.end(JSON.stringify({ error: { code: 'version_conflict', message: 'Reload the book' } })); }
    else res.end(JSON.stringify({ ok: true, id, echoed: data ?? null }));
  });
  await new Promise(resolve => http.listen(0, '127.0.0.1', resolve));
  transport = new StdioClientTransport({
    command: process.execPath, args: [fileURLToPath(new URL('../index.mjs', import.meta.url))], stderr: 'pipe',
    env: { READING_APP_URL: `http://127.0.0.1:${http.address().port}/v1`, READING_APP_TOKEN: 'rap_test-only' },
  });
  client = new Client({ name: 'reading-tests', version: '1.0.0' });
  await client.connect(transport);
});
after(async () => { await client?.close(); await new Promise(resolve => http?.close(resolve)); });
const call = (name, args = {}) => client.callTool({ name: `reading_${name}`, arguments: args });
const dataOf = result => result.structuredContent ?? JSON.parse(result.content[0].text);

test('real stdio handshake discovers all requested capabilities', async () => {
  const result = await client.listTools();
  const names = result.tools.map(t => t.name);
  for (const name of ['get_discovery', 'add_to_reading_queue', 'add_interest', 'add_book', 'edit_book', 'find_alternatives', 'give_feedback']) assert(names.includes(`reading_${name}`));
  assert.equal(result.tools.find(t => t.name === 'reading_get_discovery').annotations.readOnlyHint, true);
  assert.equal(result.tools.find(t => t.name === 'reading_find_alternatives').annotations.readOnlyHint, false);
  assert.equal(result.tools.some(t => /token|delete_book|import/.test(t.name)), false);
});
test('discovery and pagination reach the API over stdio', async () => {
  const result = await call('get_discovery', { horizon: 'weekly' }); assert.equal(result.isError, undefined);
  assert.equal(requests.at(-1).path, '/v1/recommendations?horizon=weekly');
  await call('list_books', { offset: 50, limit: 20, archived: false });
  assert(requests.at(-1).path.includes('offset=50')); assert(requests.at(-1).path.includes('archived=false'));
});
test('interest edits and recommendation saves preserve their narrow API contract', async () => {
  await call('add_interest', { topic: 'Physics', weight: 2, idempotency_key: 'interest-action' });
  assert.equal(requests.at(-1).headers['idempotency-key'], 'interest-action');
  assert.deepEqual(requests.at(-1).body, { topic: 'Physics', weight: 2 });
  await call('remove_interest', { topic: 'Art / science' });
  assert.equal(requests.at(-1).path, '/v1/preferences/interests/Art%20%2F%20science');
  await call('save_recommendation', { id });
  assert.deepEqual(requests.at(-1).body, { state: 'saved' });
});
test('book changes carry versions and preserve unknown dates and zero ratings', async () => {
  await call('edit_book', { id, version: 3, rating: 0, finished_on: null });
  assert.deepEqual(requests.at(-1).body, { version: 3, rating: 0, finished_on: null });
  const result = await call('edit_book', { id, version: 1, notes: 'New note' });
  assert.equal(result.isError, true); assert.equal(dataOf(result).error.code, 'version_conflict');
});
test('invalid arguments cannot send a write', async () => {
  const before = requests.length;
  try {
    const result = await call('edit_book', { id, title: 'Missing version' });
    assert.equal(result.isError, true);
  } catch (error) { assert.match(error.message, /version|invalid|validation/i); }
  assert.equal(requests.length, before);
  assert.equal((await call('add_to_reading_queue', {})).isError, true);
});
test('alternatives target the selected edition and jobs omit the checkpoint', async () => {
  const result = dataOf(await call('find_alternatives', { batch_id: id }));
  assert.deepEqual(requests.at(-1).body, { batch_id: id, kind: 'alternatives' });
  assert.equal('checkpoint' in result.jobs[0], false);
  const job = dataOf(await call('get_generation_job', { id }));
  assert.equal(job.status, 'succeeded'); assert.equal('checkpoint' in job, false);
});

const writes = () => requests.filter(r => r.method !== 'GET').length;
const errorOf = result => { assert.equal(result.isError, true); return JSON.parse(result.content[0].text).error; };

test('the server tells the client how to add and finish a book', async () => {
  const names = (await client.listTools()).tools.map(t => t.name);
  for (const name of ['lookup_book', 'add_book', 'finish_book', 'rank_book', 'get_book_ranking']) assert(names.includes(`reading_${name}`));
  const instructions = client.getInstructions();
  assert.match(instructions, /reading_lookup_book/); assert.match(instructions, /reading_finish_book/); assert.match(instructions, /owner_skipped/); assert.match(instructions, /reading_rank_book/);
  assert.doesNotMatch(instructions, /rating out of 10/);
  const finish = (await client.listTools()).tools.find(t => t.name === 'reading_finish_book');
  assert.deepEqual([...finish.inputSchema.required].sort(), ['finished_on', 'id', 'review', 'version']);
});
test('lookup passes the search to the API and says what to do next', async () => {
  const found = dataOf(await call('lookup_book', { title: 'Example Book', author: 'A. Writer' }));
  assert.equal(requests.at(-1).path, '/v1/book-lookup?title=Example+Book&author=A.+Writer');
  assert.equal(found.candidates[0].isbn, '9780000000002'); assert.match(found.next_step, /ask why they want to read it/);
  assert.equal((await call('lookup_book', {})).isError, true);
});
test('a book is not added until the owner has said why and who recommended it', async () => {
  const before = writes();
  // Leaving the questions out altogether is refused before the tool runs, naming the missing fields.
  const omitted = await call('add_book', { title: 'Example Book', authors: ['A. Writer'] }).catch(e => ({ isError: true, content: [{ text: e.message }] }));
  assert.equal(omitted.isError, true); assert.match(omitted.content[0].text, /why_read/);
  const error = errorOf(await call('add_book', { title: 'Example Book', authors: ['A. Writer'], why_read: '  ', recommended_by: null }));
  assert.equal(error.code, 'ask_owner'); assert.deepEqual(error.ask.map(q => q.field), ['why_read', 'recommended_by']);
  assert.match(error.ask[0].question, /Why do you want to read/);
  assert.equal(writes(), before);
  const added = dataOf(await call('add_book', { title: 'Example Book', authors: ['A. Writer'], isbn: 9780000000002, why_read: 'To understand compounding', recommended_by: 'A friend' }));
  assert.deepEqual(requests.at(-1).body, { title: 'Example Book', authors: ['A. Writer'], isbn: '9780000000002', why_read: 'To understand compounding', recommended_by: 'A friend', enrich: true });
  assert.deepEqual(added.missing_details, ['cover_url', 'description', 'topics']);
});
test('an ISBN sent as a number keeps its leading zero', async () => {
  await call('add_book', { title: 'Example Book', authors: ['A. Writer'], isbn: 441172717, why_read: 'Curiosity', recommended_by: 'A friend' });
  assert.equal(requests.at(-1).body.isbn, '0441172717');
  await call('lookup_book', { isbn: 441172717 });
  assert.equal(requests.at(-1).path, '/v1/book-lookup?isbn=0441172717');
});
test('questions the owner skipped are left blank, not invented', async () => {
  await call('add_book', { title: 'Example Book', author_unknown: true, why_read: null, recommended_by: null, owner_skipped: ['why_read', 'recommended_by'] });
  assert.deepEqual(requests.at(-1).body, { title: 'Example Book', author_unknown: true, enrich: true });
});
test('a book added as already finished needs the date and review rather than the reasons for reading it', async () => {
  const before = writes();
  const error = errorOf(await call('add_book', { title: 'Example Book', authors: ['A. Writer'], library_status: 'finished', why_read: null, recommended_by: null }));
  assert.deepEqual(error.ask.map(q => q.field), ['finished_on', 'review']);
  assert.equal(writes(), before);
  await call('add_book', { title: 'Example Book', authors: ['A. Writer'], library_status: 'finished', why_read: 'Curiosity', recommended_by: 'A friend', finished_on: null, rating: 0, review: 'Dense but worth it.', owner_skipped: ['finished_on'] });
  assert.deepEqual(requests.at(-1).body, { title: 'Example Book', authors: ['A. Writer'], library_status: 'finished', why_read: 'Curiosity', recommended_by: 'A friend', finished_on: null, rating: 0, session_notes: 'Dense but worth it.', enrich: true });
});
test('an existing book is reported, not presented as newly added', async () => {
  state.existing = true;
  const result = dataOf(await call('add_book', { title: 'Example Book', authors: ['A. Writer'], why_read: 'Curiosity', recommended_by: 'A friend' }));
  state.existing = false;
  assert.equal(result.existing, true); assert.match(result.note, /Already in the library/);
});
test('finishing a book needs the owner\'s date and review (no score: the rank gives it), and resolves today in their time zone', async () => {
  const before = writes();
  const error = errorOf(await call('finish_book', { id, version: 3, finished_on: 'today', rating: null, review: null }));
  assert.equal(error.code, 'ask_owner'); assert.deepEqual(error.ask.map(q => q.field), ['review']);
  assert.equal(writes(), before);
  const done = dataOf(await call('finish_book', { id, version: 3, finished_on: '2026-12-01', review: 'Worth it.' }));
  assert.deepEqual(requests.at(-1).body, { version: 3, finished_on: '2026-12-01', session_notes: 'Worth it.', library_status: 'finished' });
  assert.match(done.next_step, /reading_rank_book/);
  const chicago = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const earliest = chicago();
  await call('finish_book', { id, version: 3, finished_on: 'today', rating: 8.5, review: 'Changed how I think about risk.' });
  const sent = requests.at(-1);
  assert.equal(sent.method, 'PATCH'); assert.equal(sent.path, `/v1/books/${id}`);
  assert([earliest, chicago()].includes(sent.body.finished_on));
  assert.deepEqual(sent.body, { version: 3, finished_on: sent.body.finished_on, rating: 8.5, session_notes: 'Changed how I think about risk.', library_status: 'finished' });
});
test('finishing a book whose last read was already finished records a new read instead of overwriting the old one', async () => {
  state.bookStatus = 'want_to_read'; state.sessions = [{ id, status: 'finished', finished_on: '2020-03-01', rating: 8, notes: 'First time through.' }];
  const result = dataOf(await call('finish_book', { id, version: 3, finished_on: '2026-12-01', rating: 9, review: 'Better the second time.' }));
  const sent = requests.at(-1);
  assert.equal(sent.method, 'POST'); assert.equal(sent.path, `/v1/books/${id}/sessions`);
  assert.deepEqual(sent.body, { finished_on: '2026-12-01', rating: 9, session_notes: 'Better the second time.', session_status: 'finished' });
  assert.equal(result.library_status, 'finished');
  const before = writes();
  assert.equal(errorOf(await call('finish_book', { id, version: 2, finished_on: '2026-12-01', rating: 9, review: 'Stale.' })).code, 'version_conflict');
  assert.equal(writes(), before);
  state.bookStatus = 'reading'; state.sessions = [];
});
test('a skipped rating or review is left as it was; an unknown finish date is saved as unknown', async () => {
  await call('finish_book', { id, version: 3, finished_on: null, rating: null, review: null, owner_skipped: ['finished_on', 'rating', 'review'] });
  assert.deepEqual(requests.at(-1).body, { version: 3, finished_on: null, library_status: 'finished' });
  await call('finish_book', { id, version: 3, finished_on: '2026-12-01', rating: 7, review: '  ', owner_skipped: ['review'] });
  assert.deepEqual(requests.at(-1).body, { version: 3, finished_on: '2026-12-01', rating: 7, library_status: 'finished' });
});
test('rank_book passes the owner\'s answers to the server, which asks the next question or places the book', async () => {
  const other = '22222222-2222-4222-8222-222222222222';
  await call('rank_book', { id });
  assert.equal(requests.at(-1).method, 'POST'); assert.equal(requests.at(-1).path, '/v1/book-ranking/place');
  assert.deepEqual(requests.at(-1).body, { book_id: id, answers: [] });
  await call('rank_book', { id, answers: [{ than: other, answer: 'better' }, { than: id, answer: 'too_close' }] });
  assert.deepEqual(requests.at(-1).body.answers, [{ than: other, answer: 'better' }, { than: id, answer: 'too_close' }]);
  assert.equal((await call('rank_book', { id, answers: [{ than: other, answer: 'yes' }] })).isError, true);
});
test('finish_book does not overwrite a book that is already finished', async () => {
  state.bookStatus = 'finished';
  const before = writes();
  const error = errorOf(await call('finish_book', { id, version: 3, finished_on: '2026-01-02', rating: 7, review: 'Good.' }));
  state.bookStatus = 'reading';
  assert.equal(error.code, 'already_finished'); assert.equal(writes(), before);
});
test('no other tool can mark a book finished without the review', async () => {
  const before = writes();
  assert.equal(errorOf(await call('edit_book', { id, version: 3, library_status: 'finished', rating: 9 })).code, 'use_finish_book');
  assert.deepEqual(errorOf(await call('start_reading_session', { book_id: id, finished_on: '2020-05-01' })).ask.map(q => q.field), ['rating', 'review']);
  assert.deepEqual(errorOf(await call('start_reading_session', { book_id: id, session_status: 'finished', rating: 6, review: 'Fine.' })).ask.map(q => q.field), ['finished_on']);
  assert.deepEqual(errorOf(await call('edit_reading_session', { id, version: 3, status: 'finished', review: 'Good.' })).ask.map(q => q.field), ['finished_on', 'rating']);
  assert.equal(writes(), before);
  await call('edit_book', { id, version: 3, review: 'Second thoughts.', library_status: 'stopped' });
  assert.deepEqual(requests.at(-1).body, { version: 3, library_status: 'stopped', session_notes: 'Second thoughts.' });
  await call('start_reading_session', { book_id: id, finished_on: '2020-05-01', rating: 6, review: 'Fine.' });
  assert.deepEqual(requests.at(-1).body, { finished_on: '2020-05-01', rating: 6, session_notes: 'Fine.' });
  await call('edit_reading_session', { id, version: 3, status: 'finished', finished_on: null, rating: 8, review: 'Better the second time.', owner_skipped: ['finished_on'] });
  assert.deepEqual(requests.at(-1).body, { version: 3, status: 'finished', finished_on: null, rating: 8, session_notes: 'Better the second time.' });
});

test('public review tools save only what the owner gave and publish only on request', async () => {
  state.bookStatus = 'finished';
  const before = writes();
  const empty = errorOf(await call('set_public_review', { id, version: 3 }));
  assert.equal(empty.code, 'validation_failed'); assert.equal(writes(), before);
  await call('set_public_review', { id, version: 3, public_review: 'Changed how I think about decisions.', key_ideas: ['Two systems'] });
  assert.deepEqual(requests.at(-1).body, { version: 3, key_ideas: ['Two systems'], review: 'Changed how I think about decisions.' });
  await call('set_public_review', { id, version: 4, publish: true });
  assert.deepEqual(requests.at(-1).body, { version: 4, review_published: true });
  state.bookStatus = 'want_to_read';
  const notFinished = errorOf(await call('set_public_review', { id, version: 4, public_review: 'x' }));
  assert.equal(notFinished.code, 'not_finished');
  await call('set_public_visibility', { id, version: 4, hidden: true });
  assert.deepEqual(requests.at(-1).body, { version: 4, public_hidden: true });
});
test('wishlist order puts the named books first and journal entries stay drafts unless asked', async () => {
  await call('set_wishlist_order', { ids: [id] });
  assert.equal(requests.at(-2).path.startsWith('/v1/books?status=want_to_read&sort=queue'), true);
  assert.equal(requests.at(-1).method, 'PUT'); assert.deepEqual(requests.at(-1).body.ids.slice(0, 1), [id]);
  await call('add_journal_entry', { title: 'December', body: 'Notes in my words.' });
  assert.deepEqual(requests.at(-1).body, { title: 'December', body: 'Notes in my words.' });
  await call('edit_journal_entry', { id, version: 2, publish: true });
  assert.deepEqual(requests.at(-1).body, { version: 2, published: true });
});
