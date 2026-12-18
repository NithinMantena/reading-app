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
const state = { bookStatus: 'reading', existing: false, sessions: [], todo: null };
const book = { id, title: 'Example Book', authors: ['A. Writer'], version: 3, topics: [], cover_url: null, isbn: null, description: null, why_read: null, recommended_by: null, app_link: `https://desk.example/reading-app/desk/library/${id}` };
const other = '22222222-2222-4222-8222-222222222222';
// The Desk's to-do list as GET /book-ranking/waiting returns it: this book waits, with one other.
const waitingTodo = () => ({ started: true, ranked: 65, finished: 67, waiting: [{ id, title: 'Example Book', finished_on: '2026-12-01', rank_link: `https://desk.example/reading-app/desk/rank?book=${id}` }, { id: other, title: 'Another Book', finished_on: '2026-11-30' }] });
// A wishlist longer than one API page (500), led by this book.
const wish = Array.from({ length: 650 }, (_, i) => ({ id: i === 0 ? id : `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`, title: `Wish ${i}`, authors: ['W'], topics: [], public_hidden: i === 1, version: 1, description: 'long text' }));
before(async () => {
  http = createServer(async (req, res) => {
    let raw = ''; for await (const chunk of req) raw += chunk;
    const data = raw ? JSON.parse(raw) : undefined;
    requests.push({ path: req.url, method: req.method, headers: req.headers, body: data });
    res.setHeader('Content-Type', 'application/json');
    if (req.url.startsWith('/v1/jobs/')) res.end(JSON.stringify({ id, status: 'succeeded', checkpoint: { huge: 'private candidate evidence' }, batch_id: id }));
    else if (req.url === '/v1/recommendation-jobs') res.end(JSON.stringify({ jobs: [{ id, kind: data.kind, checkpoint: {} }], warnings: [] }));
    else if (req.url === '/v1/me') res.end(JSON.stringify({ timeZone: 'America/Chicago' }));
    else if (req.url === '/v1/book-ranking/waiting') res.end(JSON.stringify(state.todo ?? waitingTodo()));
    else if (req.url === '/v1/book-ranking/scores') res.end(JSON.stringify({ ranking_version: 4, complete: true, proposal: { n: 65 } }));
    else if (req.method === 'GET' && req.url.startsWith('/v1/books?status=want_to_read')) {
      const q = new URL(req.url, 'http://x').searchParams;
      const offset = Number(q.get('offset') ?? 0), limit = Math.min(500, Number(q.get('limit') ?? 100));
      res.end(JSON.stringify({ items: wish.slice(offset, offset + limit), total: wish.length, limit, offset }));
    }
    else if (req.url.startsWith('/v1/book-lookup')) res.end(JSON.stringify({ lookup: 'ok', candidates: [{ title: 'Example Book', authors: ['A. Writer'], isbn: '9780000000002', cover_url: 'https://covers.openlibrary.org/b/id/1-M.jpg' }], in_library: [], topics_in_use: [{ topic: 'History', books: 4 }] }));
    else if (req.method === 'POST' && req.url === '/v1/books') res.end(JSON.stringify({ ...book, ...data, library_status: 'want_to_read', ...(state.existing ? { existing: true } : {}) }));
    else if (req.method === 'GET' && req.url === `/v1/books/${id}`) res.end(JSON.stringify({ ...book, library_status: state.bookStatus, sessions: state.sessions }));
    else if (req.method === 'POST' && req.url === `/v1/books/${id}/sessions`) res.end(JSON.stringify({ session: { id, ...data }, book: { ...book, library_status: 'finished' } }));
    else if (req.method === 'PATCH' && data?.version === 1) { res.statusCode = 409; res.end(JSON.stringify({ error: { code: 'version_conflict', message: 'Reload the book' } })); }
    else if (req.method === 'PATCH' && req.url === `/v1/books/${id}`) res.end(JSON.stringify({ ...book, library_status: data.library_status ?? state.bookStatus, echoed: data }));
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
/** The last request that changed something (tools may read after writing). */
const lastWrite = () => requests.filter(r => r.method !== 'GET').at(-1);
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
  for (const name of ['lookup_book', 'add_book', 'finish_book', 'get_book_ranking']) assert(names.includes(`reading_${name}`));
  // Ranking happens only in the Desk: there is no tool for it in chat.
  assert.equal(names.includes('reading_rank_book'), false);
  const instructions = client.getInstructions();
  assert.match(instructions, /reading_lookup_book/); assert.match(instructions, /reading_finish_book/); assert.match(instructions, /owner_skipped/);
  assert.match(instructions, /To-do list in the Desk/); assert.match(instructions, /never ask which of two books/i);
  assert.doesNotMatch(instructions, /reading_rank_book|rating out of 10/);
  const tools = (await client.listTools()).tools;
  assert.equal(tools.some(t => /reading_rank_book/.test(t.description)), false);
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
  const added = dataOf(await call('add_book', { title: 'Example Book', authors: ['A. Writer'], library_status: 'finished', why_read: 'Curiosity', recommended_by: 'A friend', finished_on: null, rating: 0, review: 'Dense but worth it.', owner_skipped: ['finished_on'] }));
  assert.deepEqual(lastWrite().body, { title: 'Example Book', authors: ['A. Writer'], library_status: 'finished', why_read: 'Curiosity', recommended_by: 'A friend', finished_on: null, rating: 0, session_notes: 'Dense but worth it.', enrich: true });
  // Added as already read: it waits in the Desk to be ranked; nothing is ranked in chat.
  assert.equal(added.rank_link, `https://desk.example/reading-app/desk/rank?book=${id}`);
  assert.match(added.next_step, /To-do list in their Desk/); assert.match(added.next_step, /Do not ask the owner to compare/);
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
  assert.deepEqual(lastWrite().body, { version: 3, finished_on: '2026-12-01', session_notes: 'Worth it.', library_status: 'finished' });
  assert.equal(done.rank_link, `https://desk.example/reading-app/desk/rank?book=${id}`);
  assert.match(done.next_step, /"Example Book" is waiting on the To-do list in their Desk to be ranked \(1 other book is waiting there too\)/);
  assert.match(done.next_step, /https:\/\/desk\.example\/reading-app\/desk\/rank\?book=/);
  assert.doesNotMatch(done.next_step, /reading_rank_book|out of 10\?/);
  const chicago = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const earliest = chicago();
  await call('finish_book', { id, version: 3, finished_on: 'today', rating: 8.5, review: 'Changed how I think about risk.' });
  const sent = lastWrite();
  assert.equal(sent.method, 'PATCH'); assert.equal(sent.path, `/v1/books/${id}`);
  assert([earliest, chicago()].includes(sent.body.finished_on));
  assert.deepEqual(sent.body, { version: 3, finished_on: sent.body.finished_on, rating: 8.5, session_notes: 'Changed how I think about risk.', library_status: 'finished' });
});
test('finishing a book whose last read was already finished records a new read instead of overwriting the old one', async () => {
  state.bookStatus = 'want_to_read'; state.sessions = [{ id, status: 'finished', finished_on: '2020-03-01', rating: 8, notes: 'First time through.' }];
  const result = dataOf(await call('finish_book', { id, version: 3, finished_on: '2026-12-01', rating: 9, review: 'Better the second time.' }));
  const sent = lastWrite();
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
  assert.deepEqual(lastWrite().body, { version: 3, finished_on: null, library_status: 'finished' });
  await call('finish_book', { id, version: 3, finished_on: '2026-12-01', rating: 7, review: '  ', owner_skipped: ['review'] });
  assert.deepEqual(lastWrite().body, { version: 3, finished_on: '2026-12-01', rating: 7, library_status: 'finished' });
});
test('ranking is not offered in chat: the tool is gone and finishing says the book waits in the Desk', async () => {
  const before = writes();
  const gone = await call('rank_book', { id }).catch(e => ({ isError: true, content: [{ text: e.message }] }));
  assert.equal(gone.isError, true);
  assert.equal(requests.some(r => r.path === '/v1/book-ranking/place'), false); assert.equal(writes(), before);
  // A book that kept its place from an earlier read has nothing to rank.
  state.todo = { started: true, ranked: 66, finished: 66, waiting: [] };
  const kept = dataOf(await call('finish_book', { id, version: 3, finished_on: '2026-12-01', review: 'Again.' }));
  assert.match(kept.next_step, /keeps its place/); assert.equal('rank_link' in kept, false);
  // Before the ranking is started, the To-do list asks to start it.
  state.todo = { started: false, ranked: 0, finished: 12, waiting: [] };
  const fresh = dataOf(await call('finish_book', { id, version: 3, finished_on: '2026-12-01', review: 'New.' }));
  assert.match(fresh.next_step, /Start ranking your 12 finished books/); assert.equal(fresh.rank_link, 'https://desk.example/reading-app/desk/rank');
  // An API without the to-do list still points at the Desk.
  state.todo = { error: 'old server' };
  const plain = dataOf(await call('finish_book', { id, version: 3, finished_on: '2026-12-01', review: 'Old API.' }));
  assert.match(plain.next_step, /waiting on the To-do list in their Desk to be ranked, and give this link/);
  state.todo = null;
});
test('get_book_ranking lists the books waiting to be ranked in the Desk', async () => {
  const ranking = dataOf(await call('get_book_ranking'));
  assert.equal(ranking.proposal.n, 65);
  assert.equal(ranking.waiting_to_rank.count, 2);
  assert.deepEqual(ranking.waiting_to_rank.books.map(b => b.rank_link), [`https://desk.example/reading-app/desk/rank?book=${id}`, `https://nithinmantena.github.io/reading-app/desk/rank?book=${other}`]);
  assert.match(ranking.waiting_to_rank.note, /never in chat/);
  const tool = (await client.listTools()).tools.find(t => t.name === 'reading_get_book_ranking');
  assert.equal(tool.annotations.readOnlyHint, true);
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
  // A finished read needs the date and review; never a score (the owner ranks books in the Desk).
  assert.deepEqual(errorOf(await call('start_reading_session', { book_id: id, finished_on: '2020-05-01' })).ask.map(q => q.field), ['review']);
  assert.deepEqual(errorOf(await call('start_reading_session', { book_id: id, session_status: 'finished', rating: 6, review: 'Fine.' })).ask.map(q => q.field), ['finished_on']);
  assert.deepEqual(errorOf(await call('edit_reading_session', { id, version: 3, status: 'finished', review: 'Good.' })).ask.map(q => q.field), ['finished_on']);
  assert.equal(writes(), before);
  await call('edit_book', { id, version: 3, review: 'Second thoughts.', library_status: 'stopped' });
  assert.deepEqual(lastWrite().body, { version: 3, library_status: 'stopped', session_notes: 'Second thoughts.' });
  const logged = dataOf(await call('start_reading_session', { book_id: id, finished_on: '2020-05-01', rating: 6, review: 'Fine.' }));
  assert.deepEqual(lastWrite().body, { finished_on: '2020-05-01', rating: 6, session_notes: 'Fine.' });
  assert.match(logged.book.next_step, /To-do list in their Desk/);
  await call('start_reading_session', { book_id: id, finished_on: '2020-05-01', review: 'No score given.' });
  assert.deepEqual(lastWrite().body, { finished_on: '2020-05-01', session_notes: 'No score given.' });
  await call('edit_reading_session', { id, version: 3, status: 'finished', finished_on: null, rating: 8, review: 'Better the second time.', owner_skipped: ['finished_on'] });
  assert.deepEqual(lastWrite().body, { version: 3, status: 'finished', finished_on: null, rating: 8, session_notes: 'Better the second time.' });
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
test('the wishlist tools read every page of a long wishlist', async () => {
  const start = requests.length;
  const list = dataOf(await call('list_wishlist'));
  const pages = requests.slice(start).map(r => new URL(r.path, 'http://x').searchParams.get('offset'));
  assert.deepEqual(pages, ['0', '500']);
  assert.equal(list.total, 650); assert.equal(list.items.length, 650);
  assert.deepEqual(list.items[649], { position: 650, id: wish[649].id, title: 'Wish 649', authors: ['W'], topics: [], why_read: null, recommended_by: null, public_hidden: false, next_ten: false, version: 1 });
  // The first ten not hidden are the public "next ten" (book 2 is hidden, so book 11 is in).
  assert.deepEqual(list.items.filter(b => b.next_ten).map(b => b.position), [1, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  // Reordering keeps every book past the first page after the named ones.
  await call('set_wishlist_order', { ids: [wish[600].id, id] });
  const put = lastWrite();
  assert.equal(put.method, 'PUT'); assert.equal(put.body.ids.length, 650);
  assert.deepEqual(put.body.ids.slice(0, 3), [wish[600].id, id, wish[1].id]); assert.equal(new Set(put.body.ids).size, 650);
  // A book that is not on the wishlist is refused before anything is written.
  const before = writes();
  assert.equal(errorOf(await call('set_wishlist_order', { ids: [other] })).code, 'not_on_wishlist');
  assert.equal(writes(), before);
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
