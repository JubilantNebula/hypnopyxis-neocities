import test from 'node:test';
import assert from 'node:assert/strict';
import { safeBase, validatePayload, avatarUrl } from '../src/assets/js/community.js';
import { loadConfig } from '../scripts/config.mjs';
import { createPageLoader } from '../src/assets/js/community-api.js';
import { completedSummary } from '../src/assets/js/community-card.js';
import { visibleSections } from '../src/assets/js/community-sections.js';

test('community accepts only HTTPS or local HTTP and safe same-origin avatars', () => {
  assert.equal(safeBase('http://localhost:8000'), 'http://localhost:8000');
  for (const url of ['http://example.com', 'javascript:alert(1)', 'https://user:pass@example.com', 'https://example.com/api', 'https://example.com/#x']) assert.throws(() => safeBase(url));
  const base = 'https://example.com';
  const path = '/api/v1/avatars/1/' + 'a'.repeat(32) + '/';
  assert.equal(avatarUrl(base + path, base), base + path);
  for (const url of ['https://other.example' + path, 'data:image/svg+xml,x', base + '/media/private.webp', base + path + '?secret=x']) assert.equal(avatarUrl(url, base), null);
});

test('community rejects malformed data without trusting names as HTML', () => {
  const data = { version:1, metrics:{ roleplays:1, people:1, status:{ completed:1 } }, participants:[{ name:'<img src=x>', anonymous:false, message:'<script>', avatar_url:null }], pagination:{ page:1, has_next:false } };
  assert.equal(validatePayload(data), data);
  for (const metrics of [{ roleplays:-1, people:1 }, { roleplays:'1', people:1 }]) assert.throws(() => validatePayload({ ...data, metrics }));
  assert.throws(() => validatePayload({ ...data, participants:[{ ...data.participants[0], message:'a'.repeat(601) }] }));
});

test('community config supports existing local overrides and public examples', async () => {
  const config = await loadConfig(process.cwd(), true);
  assert.equal(config.site.community.enabled, true);
  assert.equal(config.site.community.baseUrl, 'https://hypnopyxis.pythonanywhere.com');
  for (const key of ['completedRoleLabel', 'completedRolesLabel', 'completedInteractionLabel', 'completedInteractionsLabel', 'trustedLabel', 'trustedDescription', 'activityNote', 'metricsTitle', 'metricsKicker', 'metricsIdleText', 'staticText', 'emptyPageText', 'anonymousLabel']) assert.ok(config.site.community[key]);
});

test('metrics and comments reuse one first-page request and keep later pagination separate', async () => {
  const calls = [];
  const loader = createPageLoader('https://example.com', async (url, options) => {
    calls.push({url, options});
    return {ok:true, json:async () => ({version:1, metrics:{roleplays:0, people:0, status:{}}, participants:[], pagination:{page:Number(new URL(url).searchParams.get('page')), has_next:false}})};
  });
  const metrics = loader(1), comments = loader(1);
  assert.equal(metrics, comments);
  await Promise.all([metrics, comments]);
  await loader(1);
  assert.equal(calls.length, 1);
  await loader(2);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].options.credentials, 'omit');
  assert.equal(calls[1].url, 'https://example.com/api/v1/public/?page=2');
});

test('an unavailable or invalid first page is retried instead of cached forever', async () => {
  for (const failure of ['unavailable', 'invalid', 'network']) {
    let calls = 0;
    const loader = createPageLoader('https://example.com', async () => {
      calls++;
      if (calls === 1 && failure === 'network') throw new Error('Offline');
      const data = {version:1, metrics:{roleplays:0, people:0, status:{}}, participants:[], pagination:{page:calls === 1 && failure === 'invalid' ? 2 : 1, has_next:false}};
      return {ok:!(calls === 1 && failure === 'unavailable'), json:async () => data};
    });
    await assert.rejects(loader(1));
    assert.equal((await loader(1)).pagination.page, 1);
    assert.equal(calls, 2);
  }
});

test('comment counters use localized singular and plural labels', async () => {
  const config = (await loadConfig(process.cwd(), true)).site.community;
  assert.equal(completedSummary({completed_roles:1, completed_interactions:0}, config, 'es'), '1 rol terminado · 0 interacciones terminadas');
  assert.equal(completedSummary({completed_roles:2, completed_interactions:1}, config, 'es'), '2 roles terminados · 1 interacción terminada');
});

test('community validates additive completed counts and trust without breaking older payloads', () => {
  const data = { version:1, metrics:{roleplays:0, people:0, status:{}}, participants:[], pagination:{page:1, has_next:false} };
  const person = {name:'Example', anonymous:false, avatar_url:null, message:'', completed_roles:2, completed_interactions:3, trusted:true};
  assert.equal(validatePayload({...data, participants:[person]}).participants[0], person);
  for (const changes of [
    {completed_roles:-1}, {completed_roles:1.5}, {completed_roles:'2'},
    {completed_interactions:Number.MAX_SAFE_INTEGER + 1}, {completed_interactions:-1},
    {trusted:'true'}, {trusted:1}, {completed_roles:undefined},
  ]) assert.throws(() => validatePayload({...data, participants:[{...person, ...changes}]}));
  const legacy = {name:person.name, anonymous:person.anonymous, avatar_url:person.avatar_url, message:person.message};
  assert.equal(validatePayload({...data, participants:[legacy]}).participants[0], legacy);
});

test('archive categories share navigation order without changing saved section overrides', async () => {
  const site = (await loadConfig(process.cwd(), true)).site;
  const original = structuredClone(site);
  const sections = visibleSections(site);
  const ids = sections.map(section => section.id);
  assert.equal(ids.indexOf('community-metrics'), ids.indexOf('about') + 1);
  assert.equal(ids.indexOf('community'), ids.indexOf('credits') - 1);
  assert.equal(sections.find(section => section.id === 'community-metrics').label, site.community.metricsTitle);
  assert.equal(sections.find(section => section.id === 'community').label, site.community.title);
  assert.deepEqual(site, original);
  const custom = {...site, sections:site.sections.filter(section => !['about','credits'].includes(section.id))};
  assert.equal(visibleSections(custom)[0].id, 'community-metrics');
  assert.equal(visibleSections(custom).at(-1).id, 'community');
  const disabled = {...site, community:{...site.community, enabled:false}};
  assert.deepEqual(visibleSections(disabled), site.sections.filter(section => section.visible));
});
