import { describe, it, expect } from './runner.js';
import { createStore } from '../src/core/store.js';

describe('core/store', () => {
  it('get/set меняют значение', () => {
    const store = createStore({ a: 1 });
    store.set('a', 2);
    expect(store.get('a')).toBe(2);
  });

  it('set с тем же значением (Object.is) не вызывает подписчиков', () => {
    const store = createStore({ a: 1 });
    let calls = 0;
    store.subscribe('a', () => { calls++; });
    store.set('a', 1);
    expect(calls).toBe(0);
    store.set('a', 2);
    expect(calls).toBe(1);
    store.set('a', 2);
    expect(calls).toBe(1);
  });

  it('subscribe вызывается только для своего ключа', () => {
    const store = createStore({ a: 1, b: 1 });
    let aCalls = 0;
    let bCalls = 0;
    store.subscribe('a', () => { aCalls++; });
    store.subscribe('b', () => { bCalls++; });
    store.set('a', 2);
    expect(aCalls).toBe(1);
    expect(bCalls).toBe(0);
  });

  it('subscribeAll вызывается при изменении любого ключа', () => {
    const store = createStore({ a: 1, b: 1 });
    let calls = 0;
    store.subscribeAll(() => { calls++; });
    store.set('a', 2);
    store.set('b', 2);
    expect(calls).toBe(2);
  });

  it('unsubscribe отписывает', () => {
    const store = createStore({ a: 1 });
    let calls = 0;
    const unsubscribe = store.subscribe('a', () => { calls++; });
    unsubscribe();
    store.set('a', 2);
    expect(calls).toBe(0);
  });

  it('patch применяет несколько ключей и уведомляет по каждому изменённому', () => {
    const store = createStore({ a: 1, b: 1, c: 1 });
    let calls = 0;
    store.subscribeAll(() => { calls++; });
    store.patch({ a: 2, b: 1, c: 3 }); // b не меняется
    expect(calls).toBe(2);
    expect(store.get('a')).toBe(2);
    expect(store.get('c')).toBe(3);
  });

  it('snapshot возвращает копию, не ссылку', () => {
    const store = createStore({ a: 1 });
    const snap = store.snapshot();
    snap.a = 999;
    expect(store.get('a')).toBe(1);
  });

  it('NaN считается равным NaN (Object.is), подписчик не вызывается', () => {
    const store = createStore({ a: NaN });
    let calls = 0;
    store.subscribe('a', () => { calls++; });
    store.set('a', NaN);
    expect(calls).toBe(0);
  });
});
