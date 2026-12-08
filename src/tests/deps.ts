import * as assert from "assert";
import { wrap, dep } from "../index";

describe("OptimisticDependencyFunction<TKey>", () => {
  it("can dirty OptimisticWrapperFunctions", () => {
    const numberDep = dep<number>();
    const stringDep = dep<string>();
    let callCount = 0;

    const fn = wrap((n: number, s: string) => {
      numberDep(n);
      stringDep(s);
      ++callCount;
      return s.repeat(n);
    });

    assert.strictEqual(fn(0, "oyez"), "");
    assert.strictEqual(callCount, 1);
    assert.strictEqual(fn(1, "oyez"), "oyez");
    assert.strictEqual(callCount, 2);
    assert.strictEqual(fn(2, "oyez"), "oyezoyez");
    assert.strictEqual(callCount, 3);

    assert.strictEqual(fn(0, "oyez"), "");
    assert.strictEqual(fn(1, "oyez"), "oyez");
    assert.strictEqual(fn(2, "oyez"), "oyezoyez");
    assert.strictEqual(callCount, 3);

    numberDep.dirty(0);
    assert.strictEqual(fn(0, "oyez"), "");
    assert.strictEqual(callCount, 4);
    assert.strictEqual(fn(1, "oyez"), "oyez");
    assert.strictEqual(callCount, 4);
    assert.strictEqual(fn(2, "oyez"), "oyezoyez");
    assert.strictEqual(callCount, 4);

    stringDep.dirty("mlem");
    assert.strictEqual(fn(0, "oyez"), "");
    assert.strictEqual(callCount, 4);

    stringDep.dirty("oyez");
    assert.strictEqual(fn(2, "oyez"), "oyezoyez");
    assert.strictEqual(callCount, 5);
    assert.strictEqual(fn(1, "oyez"), "oyez");
    assert.strictEqual(callCount, 6);
    assert.strictEqual(fn(0, "oyez"), "");
    assert.strictEqual(callCount, 7);

    assert.strictEqual(fn(0, "oyez"), "");
    assert.strictEqual(fn(1, "oyez"), "oyez");
    assert.strictEqual(fn(2, "oyez"), "oyezoyez");
    assert.strictEqual(callCount, 7);
  });

  it("should be forgotten when parent is recomputed", () => {
    const d = dep<string>();
    let callCount = 0;
    let shouldDepend = true;

    const parent = wrap((id: string) => {
      if (shouldDepend) d(id);
      return ++callCount;
    });

    assert.strictEqual(parent("oyez"), 1);
    assert.strictEqual(parent("oyez"), 1);
    assert.strictEqual(parent("mlem"), 2);
    assert.strictEqual(parent("mlem"), 2);

    d.dirty("mlem");
    assert.strictEqual(parent("oyez"), 1);
    assert.strictEqual(parent("mlem"), 3);

    d.dirty("oyez");
    assert.strictEqual(parent("oyez"), 4);
    assert.strictEqual(parent("mlem"), 3);

    parent.dirty("oyez");
    shouldDepend = false;
    assert.strictEqual(parent("oyez"), 5);
    assert.strictEqual(parent("mlem"), 3);
    d.dirty("oyez");
    shouldDepend = true;
    assert.strictEqual(parent("oyez"), 5);
    assert.strictEqual(parent("mlem"), 3);
    // This still has no effect because the previous call to parent("oyez")
    // was cached.
    d.dirty("oyez");
    assert.strictEqual(parent("oyez"), 5);
    assert.strictEqual(parent("mlem"), 3);
    parent.dirty("oyez");
    assert.strictEqual(parent("oyez"), 6);
    assert.strictEqual(parent("mlem"), 3);
    d.dirty("oyez");
    assert.strictEqual(parent("oyez"), 7);
    assert.strictEqual(parent("mlem"), 3);

    parent.dirty("mlem");
    shouldDepend = false;
    assert.strictEqual(parent("oyez"), 7);
    assert.strictEqual(parent("mlem"), 8);
    d.dirty("oyez");
    d.dirty("mlem");
    assert.strictEqual(parent("oyez"), 9);
    assert.strictEqual(parent("mlem"), 8);
    d.dirty("oyez");
    d.dirty("mlem");
    assert.strictEqual(parent("oyez"), 9);
    assert.strictEqual(parent("mlem"), 8);
    shouldDepend = true;
    parent.dirty("mlem");
    assert.strictEqual(parent("oyez"), 9);
    assert.strictEqual(parent("mlem"), 10);
    d.dirty("oyez");
    d.dirty("mlem");
    assert.strictEqual(parent("oyez"), 9);
    assert.strictEqual(parent("mlem"), 11);
  });

  it("supports subscribing and unsubscribing", function () {
    let subscribeCallCount = 0;
    let unsubscribeCallCount = 0;
    let parentCallCount = 0;

    function check(counts: {
      subscribe: number;
      unsubscribe: number;
      parent: number;
    }) {
      assert.strictEqual(counts.subscribe, subscribeCallCount);
      assert.strictEqual(counts.unsubscribe, unsubscribeCallCount);
      assert.strictEqual(counts.parent, parentCallCount);
    }

    const d = dep({
      subscribe(key: string) {
        ++subscribeCallCount;
        return () => {
          ++unsubscribeCallCount;
        };
      },
    });

    assert.strictEqual(subscribeCallCount, 0);
    assert.strictEqual(unsubscribeCallCount, 0);

    const parent = wrap((key: string) => {
      d(key);
      return ++parentCallCount;
    });

    assert.strictEqual(parent("rawr"), 1);
    check({ subscribe: 1, unsubscribe: 0, parent: 1 });
    assert.strictEqual(parent("rawr"), 1);
    check({ subscribe: 1, unsubscribe: 0, parent: 1 });
    assert.strictEqual(parent("blep"), 2);
    check({ subscribe: 2, unsubscribe: 0, parent: 2 });
    assert.strictEqual(parent("rawr"), 1);
    check({ subscribe: 2, unsubscribe: 0, parent: 2 });
    assert.strictEqual(parent("blep"), 2);
    check({ subscribe: 2, unsubscribe: 0, parent: 2 });

    d.dirty("blep");
    check({ subscribe: 2, unsubscribe: 1, parent: 2 });
    assert.strictEqual(parent("rawr"), 1);
    check({ subscribe: 2, unsubscribe: 1, parent: 2 });
    d.dirty("blep"); // intentionally redundant
    check({ subscribe: 2, unsubscribe: 1, parent: 2 });
    assert.strictEqual(parent("blep"), 3);
    check({ subscribe: 3, unsubscribe: 1, parent: 3 });
    assert.strictEqual(parent("blep"), 3);
    check({ subscribe: 3, unsubscribe: 1, parent: 3 });

    d.dirty("rawr");
    check({ subscribe: 3, unsubscribe: 2, parent: 3 });
    assert.strictEqual(parent("blep"), 3);
    check({ subscribe: 3, unsubscribe: 2, parent: 3 });
    assert.strictEqual(parent("rawr"), 4);
    check({ subscribe: 4, unsubscribe: 2, parent: 4 });
    assert.strictEqual(parent("blep"), 3);
    check({ subscribe: 4, unsubscribe: 2, parent: 4 });
  });

  describe("cleanup of keys with no entries", () => {
    // A key that dep() holds has one open subscription
    function countingDep() {
      const calls = { subscribe: 0, unsubscribe: 0 };
      const open = new Map<string, number>();
      const d = dep<string>({
        subscribe(key) {
          calls.subscribe += 1;
          open.set(key, (open.get(key) || 0) + 1);
          return () => {
            calls.unsubscribe += 1;
            const count = open.get(key)! - 1;
            if (count > 0) {
              open.set(key, count);
            } else {
              open.delete(key);
            }
          };
        },
      });
      return { d, calls, openKeys: () => open.size };
    }

    type EntryMethod = "dispose" | "forget";

    describe("keys with no entries are deleted", () => {
      it("deletes a key when the LRU cache evicts its last entry", () => {
        const { d, calls, openKeys } = countingDep();
        const parent = wrap((key: string) => {
          d(key);
          return key;
        }, { max: 1 });

        parent("foo"); // subscribe "foo"
        assert.strictEqual(openKeys(), 1);

        parent("bar"); // subscribe "bar", evicts parent("foo"): unsubscribe "foo"
        assert.strictEqual(openKeys(), 1);
        assert.deepStrictEqual(calls, { subscribe: 2, unsubscribe: 1 });

        for (let i = 0; i < 100; i += 1) {
          parent("key" + i);
        }
        assert.strictEqual(parent.size, 1);
        assert.strictEqual(openKeys(), 1);
      });

      it("deletes a key when its last entry is forgotten", () => {
        const { d, calls, openKeys } = countingDep();
        const parent = wrap((key: string) => {
          d(key);
          return key;
        });

        parent("foo"); // subscribe "foo"
        parent("bar"); // subscribe "bar"
        assert.strictEqual(openKeys(), 2);

        assert.strictEqual(parent.forget("foo"), true); // unsubscribe "foo"
        assert.strictEqual(openKeys(), 1);
        assert.deepStrictEqual(calls, { subscribe: 2, unsubscribe: 1 });
      });

      it("deletes a key that a recomputed entry no longer depends on", () => {
        const { d, calls, openKeys } = countingDep();
        let dependOnFirst = true;
        const parent = wrap((key: string) => {
          if (dependOnFirst) d("first");
          d(key);
          return key;
        });

        parent("foo"); // subscribe "first", subscribe "foo"
        assert.strictEqual(openKeys(), 2);

        dependOnFirst = false;
        parent.dirty("foo");
        parent("foo"); // unsubscribe "foo", subscribe "foo", cleanup: unsubscribe "first"
        assert.strictEqual(openKeys(), 1);
        assert.deepStrictEqual(calls, { subscribe: 3, unsubscribe: 2 });

        d.dirty("foo"); // unsubscribe "foo"
        assert.strictEqual(openKeys(), 0);
        assert.deepStrictEqual(calls, { subscribe: 3, unsubscribe: 3 });
      });

      it("deletes each key when its entries are dirtied", () => {
        const { d, calls, openKeys } = countingDep();
        const parent1 = wrap((key: string) => {
          d(key);
          return key;
        });
        const parent2 = wrap((key: string) => {
          d(key);
          return key;
        });

        parent1("foo"); // subscribe "foo"
        parent2("foo"); // unsubscribe "foo", subscribe "foo"
        assert.strictEqual(openKeys(), 1);

        d.dirty("foo"); // unsubscribe "foo"
        assert.strictEqual(openKeys(), 0);

        parent1("foo"); // subscribe "foo"
        parent2("foo"); // unsubscribe "foo", subscribe "foo"
        assert.strictEqual(openKeys(), 1);

        d.dirty("foo"); // unsubscribe "foo"
        assert.strictEqual(openKeys(), 0);
        assert.deepStrictEqual(calls, { subscribe: 4, unsubscribe: 4 });
      });

      const testOtherKeysDeleted = (method: EntryMethod) => () => {
        const { d, calls, openKeys } = countingDep();
        const parent = wrap((key: string) => {
          d(key);
          d("shared");
          return key;
        });

        parent("foo"); // subscribe "foo", subscribe "shared"
        assert.strictEqual(openKeys(), 2);

        d.dirty("foo", method); // unsubscribe "foo", cleanup: unsubscribe "shared"
        assert.strictEqual(openKeys(), 0);
        assert.deepStrictEqual(calls, { subscribe: 2, unsubscribe: 2 });
      };

      it('deletes the other keys of an entry after dirty(key, "dispose")', testOtherKeysDeleted("dispose"));
      it('deletes the other keys of an entry after dirty(key, "forget")', testOtherKeysDeleted("forget"));

      it("deletes the key of an evicted child entry", () => {
        const { d, openKeys } = countingDep();
        let value = 1;
        const child = wrap((key: string) => {
          d(key);
          return value;
        }, { max: 1 });
        const parent = wrap((key: string) => child(key));

        parent("foo");
        parent("bar"); // evicts child("foo")
        assert.strictEqual(openKeys(), 1);

        value = 2;
        assert.strictEqual(parent("foo"), 2);
        assert.strictEqual(openKeys(), 1);
      });
    });

    describe("keys with entries are kept", () => {
      it("keeps a key while another entry depends on it", () => {
        const { d, calls, openKeys } = countingDep();
        let value = 1;
        const evicted = wrap((key: string) => {
          d(key);
          return value;
        }, { max: 1 });
        const kept = wrap((key: string) => {
          d(key);
          return value;
        });

        evicted("foo"); // subscribe "foo"
        kept("foo"); // unsubscribe "foo", subscribe "foo"
        evicted("bar"); // subscribe "bar", evicts evicted("foo"): no unsubscribe
        assert.strictEqual(openKeys(), 2);
        assert.strictEqual(calls.unsubscribe, 1);

        value = 2;
        d.dirty("foo");
        assert.strictEqual(kept("foo"), 2);
      });

      // The cleanup of optimism 0.17.0 failed in the next 2 tests (#498, reverted in #518)
      it("keeps the new Set of a key when an entry with the old Set is evicted", () => {
        const { d, calls, openKeys } = countingDep();
        let value = 1;
        const evicted = wrap((key: string) => {
          d(key);
          return value;
        }, { max: 1 });
        const kept = wrap((key: string) => {
          d(key);
          return value;
        });

        evicted("foo"); // subscribe "foo"
        d.dirty("foo"); // unsubscribe "foo"
        kept("foo"); // subscribe "foo"
        assert.deepStrictEqual(calls, { subscribe: 2, unsubscribe: 1 });

        evicted("bar"); // subscribe "bar", evicts evicted("foo"): no unsubscribe
        assert.strictEqual(openKeys(), 2);
        assert.deepStrictEqual(calls, { subscribe: 3, unsubscribe: 1 });

        value = 2;
        d.dirty("foo");
        assert.strictEqual(kept("foo"), 2);
      });

      it("keeps the new Set of a key when an entry with the old Set recomputes", () => {
        const d = dep<string>();
        let value = 1;
        const first = wrap((key: string) => {
          d(key);
          return value;
        });
        const second = wrap((key: string) => {
          d(key);
          return value;
        });

        first("foo");
        second("foo");
        d.dirty("foo");
        first("foo");
        second("foo");

        value = 2;
        d.dirty("foo");
        assert.strictEqual(first("foo"), 2);
        assert.strictEqual(second("foo"), 2);
      });
    });

    describe("unsubscribe callbacks that call a wrapped function", () => {
      it("a function called from the unsubscribe of an evicted key still updates on the next dirty of that key", () => {
        let value = 1;
        let readInUnsubscribe = false;
        const d = dep<string>({
          subscribe() {
            return () => {
              if (readInUnsubscribe) {
                readInUnsubscribe = false;
                kept("foo");
              }
            };
          },
        });
        const evicted = wrap((key: string) => {
          d(key);
          return value;
        }, { max: 1 });
        const kept = wrap((key: string) => {
          d(key);
          return value;
        });

        evicted("foo");
        readInUnsubscribe = true;
        evicted("bar"); // evicts evicted("foo")
        assert.strictEqual(readInUnsubscribe, false);

        value = 2;
        d.dirty("foo");
        assert.strictEqual(kept("foo"), 2);
      });

      it("a function called from an unsubscribe right after its own recompute does not run again", () => {
        let runs = 0;
        let dependOnFirst = true;
        const d = dep<string>({
          subscribe(key) {
            return () => {
              if (key === "first") parent("foo");
            };
          },
        });
        const parent = wrap((key: string) => {
          runs += 1;
          if (dependOnFirst) d("first");
          d(key);
          return key;
        });

        parent("foo");
        dependOnFirst = false;
        parent.dirty("foo");
        parent("foo");
        assert.strictEqual(runs, 2);
      });
    });

    describe('unsubscribe callbacks during dirty(key, "dispose" | "forget")', () => {
      const testStillUpdatesAfterReadInUnsubscribe = (method: EntryMethod, keyThatReads: string) => () => {
        let value = 1;
        let readInUnsubscribe = false;
        const d = dep<string>({
          subscribe(key) {
            return () => {
              if (key === keyThatReads && readInUnsubscribe) {
                readInUnsubscribe = false;
                kept("foo");
              }
            };
          },
        });
        const gone = wrap((key: string) => {
          d(key);
          d("other");
          return value;
        });
        const kept = wrap((key: string) => {
          d(key);
          return value;
        });

        gone("foo");
        readInUnsubscribe = true;
        d.dirty("foo", method);
        assert.strictEqual(readInUnsubscribe, false);

        value = 2;
        d.dirty("foo");
        assert.strictEqual(kept("foo"), 2);
      };

      it('a function called from the unsubscribe of "foo" during dirty("foo", "dispose") still updates on the next dirty("foo")', testStillUpdatesAfterReadInUnsubscribe("dispose", "foo"));
      it('a function called from the unsubscribe of "other" during dirty("foo", "dispose") still updates on the next dirty("foo")', testStillUpdatesAfterReadInUnsubscribe("dispose", "other"));
      it('a function called from the unsubscribe of "foo" during dirty("foo", "forget") still updates on the next dirty("foo")', testStillUpdatesAfterReadInUnsubscribe("forget", "foo"));
      it('a function called from the unsubscribe of "other" during dirty("foo", "forget") still updates on the next dirty("foo")', testStillUpdatesAfterReadInUnsubscribe("forget", "other"));

      const testUnsubscribeReadsNewValue = (method: EntryMethod) => () => {
        let value = 1;
        let valueReadInUnsubscribe = 0;
        const d = dep<string>({
          subscribe(key) {
            return () => {
              if (key === "other") valueReadInUnsubscribe = second("foo");
            };
          },
        });
        const first = wrap((key: string) => {
          d(key);
          d("other");
          return value;
        });
        const second = wrap((key: string) => {
          d(key);
          return value;
        });

        first("foo");
        second("foo");
        value = 2;
        d.dirty("foo", method);
        assert.strictEqual(valueReadInUnsubscribe, 2);
      };

      it('a function called from an unsubscribe during dirty("foo", "dispose") returns the new value, not the cached one', testUnsubscribeReadsNewValue("dispose"));
      it('a function called from an unsubscribe during dirty("foo", "forget") returns the new value, not the cached one', testUnsubscribeReadsNewValue("forget"));

      const testSubscriptionClosedFirst = (method: EntryMethod) => () => {
        const subscribed = new Set<string>();
        let readInUnsubscribe = false;
        const d = dep<string>({
          subscribe(key) {
            subscribed.add(key);
            return () => {
              subscribed.delete(key);
              if (key === "other" && readInUnsubscribe) {
                readInUnsubscribe = false;
                kept("foo");
              }
            };
          },
        });
        const gone = wrap((key: string) => {
          d(key);
          d("other");
          return key;
        });
        const kept = wrap((key: string) => {
          d(key);
          return key;
        });

        gone("foo");
        readInUnsubscribe = true;
        d.dirty("foo", method);
        assert.strictEqual(readInUnsubscribe, false);
        assert.strictEqual(subscribed.has("foo"), true);
      };

      it('dirty("foo", "dispose") closes the subscription of "foo" before the unsubscribe of another key can open a new one', testSubscriptionClosedFirst("dispose"));
      it('dirty("foo", "forget") closes the subscription of "foo" before the unsubscribe of another key can open a new one', testSubscriptionClosedFirst("forget"));
    });
  });
});
