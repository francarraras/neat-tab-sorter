// Chrome has no opening date. Only record new tabs after local opt-in.
// Session storage outlives the worker, like tab IDs.
const keyFor = id => `opened:${id}`;

// A replacement reads the old time before writing the new one. Keep a subsequent
// close or sort from overtaking it, independently of the queue of tab moves.
let pending = Promise.resolve();
let batch;
function update(task) {
    batch = undefined;
    pending = pending.then(task).catch(error => console.error('Neat Tab Sorter:', error));
}

// While storage is busy, combine consecutive opens or closes into a single call.
// Seal the batch as soon as its write starts or a different operation intervenes.
function batchFor(operation) {
    if (batch?.operation !== operation) {
        const next = { operation, entries: operation === 'set' ? {} : [] };
        update(() => {
            if (batch === next) batch = undefined;
            return chrome.storage.session[operation](next.entries);
        });
        batch = next;
    }
    return batch.entries;
}

export function trackOpenTimes(ready) {
    // MV3 listeners must register synchronously. On a cold start, wait for the
    // saved choice before inspecting even the first event's tab or reading the clock.
    let access;
    ready.then(value => { access = value; });
    function observe(event, listener) {
        event.addListener((first, second) => {
            if (access?.rememberOpenTimes) listener(first, second);
            else if (!access) ready.then(initial => {
                if (initial.rememberOpenTimes) listener(first, second);
            });
        });
    }

    observe(chrome.tabs.onCreated, ({ id, url, openerTabId }) => {
        // Chrome also fires onCreated when restoring a window. A tab that already
        // has a committed page and no live opener has no reliable opening date.
        // A fresh navigation has only a pending URL; a duplicate has an opener.
        if (url && openerTabId === undefined) return;
        batchFor('set')[keyFor(id)] = Date.now();
    });
    observe(chrome.tabs.onRemoved, id => {
        batchFor('remove').push(keyFor(id));
    });
    observe(chrome.tabs.onReplaced, (addedId, removedId) => update(async () => {
        // Chrome can swap in a prerendered page without the user opening a new tab.
        const key = keyFor(removedId);
        const { [key]: openedAt } = await chrome.storage.session.get(key);
        if (openedAt === undefined) return;
        await chrome.storage.session.set({ [keyFor(addedId)]: openedAt });
        await chrome.storage.session.remove(key);
    }));
}

// Tracking is already off. Drain any in-flight opens and replacements before
// deleting their records, without touching the window's Undo or group history.
export async function forgetOpenTimes() {
    await pending;
    const keys = Object.keys(await chrome.storage.session.get(null)).filter(key => key.startsWith('opened:'));
    if (keys.length) await chrome.storage.session.remove(keys);
}

export async function loadOpenTimes(tabs) {
    await pending;
    const keys = tabs.map(tab => keyFor(tab.id));
    const times = await chrome.storage.session.get(keys);
    for (let i = 0; i < tabs.length; i++) tabs[i].openedAt = times[keys[i]];
}
