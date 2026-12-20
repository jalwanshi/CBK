// Encrypted, owner-scoped records. Keys never leave IndexedDB. Same-origin code is trusted.
let scope = '';
let opening: Promise<IDBDatabase> | undefined;
export function setVaultOwner(userId: string | null) {
  scope = userId ?? '';
}
export function vaultOwner() {
  return scope;
}
function database() {
  if (!opening)
    opening = new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('safarbook-private-v4', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('records');
      req.onerror = () => reject(req.error);
      req.onsuccess = () => resolve(req.result);
    });
  return opening;
}
async function entry(key: string, mode: 'get' | 'add' | 'put' | 'delete' = 'get', data?: unknown) {
  const db = await database();
  return new Promise<any>((resolve, reject) => {
    const tx = db.transaction('records', mode === 'get' ? 'readonly' : 'readwrite');
    const s = tx.objectStore('records');
    const req =
      mode === 'get'
        ? s.get(key)
        : mode === 'delete'
          ? s.delete(key)
          : mode === 'put'
            ? s.put(data, key)
            : s.add(data, key);
    tx.oncomplete = () => resolve(req.result);
    tx.onabort = () => reject(tx.error ?? new Error('Local storage unavailable'));
  });
}
const encoder = new TextEncoder();
async function ownerKey(owner: string): Promise<CryptoKey> {
  const id = 'key/' + owner;
  const existing = await entry(id);
  if (existing) return existing;
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, [
    'encrypt',
    'decrypt',
  ]);
  try {
    await entry(id, 'add', key);
    return key;
  } catch (e) {
    const other = await entry(id);
    if (other) return other;
    throw e;
  }
}
export async function storeLocal(key: string, value: unknown, owner = scope) {
  if (typeof window === 'undefined') return;
  if (!owner || scope !== owner) throw new Error('Owner changed. Please sign in again.');
  const id = owner + '/' + key;
  if (value === null) return void (await entry(id, 'delete'));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: encoder.encode(id) },
    await ownerKey(owner),
    encoder.encode(JSON.stringify(value)),
  );
  await entry(id, 'put', { iv, cipher });
}
export async function readLocal<T>(key: string, owner = scope): Promise<T | null> {
  if (!owner || typeof window === 'undefined') return null;
  const id = owner + '/' + key;
  const record = await entry(id);
  if (!record) return null;
  const bytes = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: record.iv, additionalData: encoder.encode(id) },
    await ownerKey(owner),
    record.cipher,
  );
  if (scope !== owner) throw new Error('Account changed');
  return JSON.parse(new TextDecoder().decode(bytes)) as T;
}
let last: Promise<unknown> = Promise.resolve();
export async function locked<T>(name: string, job: () => Promise<T>): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.locks)
    return navigator.locks.request('safarbook/' + name, job);
  const next = last.then(job, job);
  last = next.catch(() => {});
  return next;
}

// Invalidate financial reads only. Preserve unsynced work, profile, snapshots and keys.
export async function invalidateTripReads(owner=scope) {
 if (!owner || scope!==owner) return;
 const db=await database();
 const prefix=owner+'/read//rest/v1/';
 await new Promise<void>((resolve,reject)=>{
  const tx=db.transaction('records','readwrite');
  const cursor=tx.objectStore('records').openCursor(IDBKeyRange.bound(prefix,prefix+'\uffff'));
  cursor.onsuccess=()=>{
   const c=cursor.result;
   if(!c)return;
   if(/^(bookings|payments|expenses|booking_vehicles|bills|audit_logs|invoice_adjustments)(\?|$)/.test(String(c.key).slice(prefix.length))) c.delete();
   c.continue();
  };
  tx.oncomplete=()=>resolve();
  tx.onabort=()=>reject(tx.error);
 });
}

// Scope eviction to this account. Never clear another owner's offline queue.
export async function clearOwnerVault(owner:string,epoch:string){
 if(!owner||owner!==scope||!epoch)throw Error('Account changed')
 const db=await database()
 await new Promise<void>((resolve,reject)=>{
  const tx=db.transaction('records','readwrite')
  const table=tx.objectStore('records')
  const prefix=owner+'/'
  table.delete(IDBKeyRange.bound(prefix,prefix+'\uffff'))
  table.delete('key/'+owner)
  table.put(epoch,'reset/'+owner)
  tx.oncomplete=()=>resolve()
  tx.onabort=()=>reject(tx.error)
 })
 for(const prefix of ['sb.setup.v1.','sb.push.opt.v1.'])localStorage.removeItem(prefix+owner)
 localStorage.removeItem('sb.setup.v1.'+owner+'.browser')
}

export async function checkReset(owner:string,epoch:unknown){
 if(typeof epoch!=='string'||!epoch||scope!==owner)return false
 if(await entry('reset/'+owner)===epoch)return false
 await clearOwnerVault(owner,epoch)
 return true
}
