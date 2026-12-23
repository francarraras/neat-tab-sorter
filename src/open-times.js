// Chrome has no opening date. Record only the tabs we see being created, even before
// the user first picks Date opened. Session storage outlives the worker, like tab IDs.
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

export function trackOpenTimes() {
    chrome.tabs.onCreated.addListener(({ id, url, openerTabId }) => {
        // Chrome also fires onCreated when restoring a window. A tab that already
        // has a committed page and no live opener has no reliable opening date.
        // A fresh navigation has only a pending URL; a duplicate has an opener.
        if (url && openerTabId === undefined) return;
        batchFor('set')[keyFor(id)] = Date.now();
    });
    chrome.tabs.onRemoved.addListener(id => {
        batchFor('remove').push(keyFor(id));
    });
    chrome.tabs.onReplaced.addListener((addedId, removedId) => update(async () => {
        // Chrome can swap in a prerendered page without the user opening a new tab.
        const key = keyFor(removedId);
        const { [key]: openedAt } = await chrome.storage.session.get(key);
        if (openedAt === undefined) return;
        await chrome.storage.session.set({ [keyFor(addedId)]: openedAt });
        await chrome.storage.session.remove(key);
    }));
}

export async function loadOpenTimes(tabs) {
    await pending;
    const keys = tabs.map(tab => keyFor(tab.id));
    const times = await chrome.storage.session.get(keys);
    for (let i = 0; i < tabs.length; i++) tabs[i].openedAt = times[keys[i]];
}
