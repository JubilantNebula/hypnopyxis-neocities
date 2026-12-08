export function safeBase(value) {
  const url = new URL(value);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if ((url.protocol !== 'https:' && !(local && url.protocol === 'http:')) || url.username || url.password || url.search || url.hash || url.pathname !== '/') throw new Error('Invalid endpoint');
  return url.origin;
}

export function validatePayload(data) {
  if (data?.version !== 1 || !data.metrics || !Array.isArray(data.participants) || data.participants.length > 24) throw new Error('Invalid data');
  const status = data.metrics.status ?? {};
  if (typeof status !== 'object' || Array.isArray(status)) throw new Error('Invalid status');
  for (const value of [data.metrics.roleplays, data.metrics.people, ...Object.values(status)]) {
    if (!Number.isSafeInteger(value) || value < 0) throw new Error('Invalid metrics');
  }
  for (const person of data.participants) {
    if (typeof person.name !== 'string' || person.name.length > 80 || typeof person.message !== 'string' || person.message.length > 600 || typeof person.anonymous !== 'boolean') throw new Error('Invalid person');
    if (person.avatar_url !== null && typeof person.avatar_url !== 'string') throw new Error('Invalid avatar');
    const hasStats = ['completed_roles', 'completed_interactions', 'trusted'].some(key => Object.hasOwn(person, key));
    if (hasStats && (!Number.isSafeInteger(person.completed_roles) || person.completed_roles < 0 || !Number.isSafeInteger(person.completed_interactions) || person.completed_interactions < 0 || typeof person.trusted !== 'boolean')) throw new Error('Invalid relationship stats');
  }
  if (!Number.isSafeInteger(data.pagination?.page) || data.pagination.page < 1 || typeof data.pagination.has_next !== 'boolean') throw new Error('Invalid pagination');
  return data;
}

export function avatarUrl(value, base) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.origin === base && /^\/api\/v1\/avatars\/\d+\/[a-f0-9]{32}\/$/.test(url.pathname) && !url.search && !url.hash && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}

export function createPageLoader(base, request = fetch) {
  let firstPage;
  async function fetchPage(page) {
    const response = await request(`${base}/api/v1/public/?page=${page}`, {
      credentials:'omit', cache:'no-store', referrerPolicy:'no-referrer', signal:AbortSignal.timeout(8000)
    });
    if (!response.ok) throw new Error('Unavailable');
    const data = validatePayload(await response.json());
    if (data.pagination.page !== page) throw new Error('Unexpected page');
    return data;
  }
  return page => {
    if (page !== 1) return fetchPage(page);
    firstPage ??= fetchPage(page).catch(error => { firstPage = undefined; throw error; });
    return firstPage;
  };
}
