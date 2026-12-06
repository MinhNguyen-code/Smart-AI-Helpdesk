import {afterEach,beforeEach,expect,it,vi} from 'vitest';
let apiClient,retryAfterMs;
const response=(status,data={},retry)=>({status,ok:status<400,json:async()=>data,headers:new Headers(retry?{'Retry-After':retry}:{})});
beforeEach(async()=>{vi.resetModules();vi.stubGlobal('fetch',vi.fn());({apiClient,retryAfterMs}=await import('./client'));});
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();});

it('deduplicates in-flight reads, does not cache responses or mix request headers',async()=>{
 let resolve;fetch.mockReturnValueOnce(new Promise(done=>{resolve=done;}));
 const a=apiClient('/auth/me'),b=apiClient('/auth/me');expect(fetch).toHaveBeenCalledTimes(1);
 resolve(response(200,{user:{id:1}}));expect(await a).toEqual(await b);
 fetch.mockResolvedValue(response(200,{}));await apiClient('/auth/me');await apiClient('/auth/me',{headers:{Accept:'text/plain'}});expect(fetch).toHaveBeenCalledTimes(3);
});
it('one aborted subscriber does not cancel another subscriber',async()=>{
 let resolve;fetch.mockReturnValue(new Promise(done=>{resolve=done;}));const controller=new AbortController();
 const first=apiClient('/notifications',{signal:controller.signal}),second=apiClient('/notifications');
 const rejection=expect(first).rejects.toHaveProperty('name','AbortError');controller.abort();await rejection;resolve(response(200,{items:[]}));expect(await second).toEqual({items:[]});expect(fetch).toHaveBeenCalledTimes(1);
});
it('respects long Retry-After without retrying or fetching during cooldown',async()=>{
 fetch.mockResolvedValue(response(429,{error:{code:'RATE_LIMIT_EXCEEDED'}},'30'));
 await expect(apiClient('/tickets')).rejects.toMatchObject({status:429,retryAfterMs:30000});
 await expect(apiClient('/tickets?page=2')).rejects.toHaveProperty('status',429);expect(fetch).toHaveBeenCalledTimes(1);
});
it('backs off at most twice for read failures and never retries writes',async()=>{
 vi.useFakeTimers();fetch.mockResolvedValue(response(503));const read=apiClient('/categories');const rejection=expect(read).rejects.toHaveProperty('status',503);
 await vi.runAllTimersAsync();await rejection;expect(fetch).toHaveBeenCalledTimes(3);
 fetch.mockClear();fetch.mockResolvedValue(response(429,{},'1'));await expect(apiClient('/tickets',{method:'POST',body:'{}'})).rejects.toHaveProperty('status',429);expect(fetch).toHaveBeenCalledTimes(1);
});
it('parses Retry-After dates and rejects requests already aborted',async()=>{
 expect(retryAfterMs('Thu, 03 Dec 2026 00:00:05 GMT',Date.parse('2026-12-03T00:00:00Z'))).toBe(5000);
 expect(retryAfterMs('invalid')).toBe(0);const controller=new AbortController();controller.abort();await expect(apiClient('/auth/me',{signal:controller.signal})).rejects.toHaveProperty('name','AbortError');expect(fetch).not.toHaveBeenCalled();
});

it('read cooldown does not block a separately budgeted write to the same resource',async()=>{
 fetch.mockResolvedValueOnce(response(429,{},'30')).mockResolvedValueOnce(response(201,{id:12}));
 await expect(apiClient('/tickets')).rejects.toHaveProperty('status',429);
 expect(await apiClient('/tickets',{method:'POST',body:'{}'})).toEqual({id:12});expect(fetch).toHaveBeenCalledTimes(2);
});
