import { CATEGORIES } from './categories.js';
import { describeTerms, makeCategory } from './custom.js';

const CONFLICT = 'Another Settings tab changed or removed this category. Nothing was overwritten.';

async function readCategories() {
    const { customCategories } = await chrome.storage.local.get({ customCategories: [] });
    return customCategories;
}

function sameCategory(a, b) {
    return a.title === b.title && a.terms.length === b.terms.length && a.terms.every((term, i) => term === b.terms[i]);
}

function writeCategory(original, draft) {
    // Serialize read–modify–write across Settings tabs. Keep unrelated edits and check the exact row we saw.
    return navigator.locks.request('customCategories', async () => {
        const categories = await readCategories();
        const index = original ? categories.findIndex(item => sameCategory(item, original)) : categories.length;
        if (index === -1) throw new Error(CONFLICT);
        if (original) categories.splice(index, 1);
        if (draft) categories.splice(index, 0, makeCategory(draft.title, draft.terms, categories));
        if (categories.length) await chrome.storage.local.set({ customCategories: categories });
        else await chrome.storage.local.remove('customCategories');
    });
}

export async function setupCategoryEditor(setSaving) {
    const builtIns = document.getElementById('built-in-categories');
    const count = document.getElementById('category-count');
    const controls = document.getElementById('category-controls');
    const editor = document.getElementById('category-editor');
    const name = document.getElementById('category-name');
    const terms = document.getElementById('category-terms');
    const submit = document.getElementById('category-save');
    const cancel = document.getElementById('category-cancel');
    const result = document.getElementById('category-result');
    const error = document.getElementById('category-error');
    const list = document.getElementById('custom-categories');
    const rows = document.getElementById('category-rows');
    const template = document.getElementById('category-row');
    let editing;

    for (const title of CATEGORIES.map(category => category.title).sort()) {
        const item = document.createElement('li');
        item.textContent = title;
        builtIns.append(item);
    }

    function updateDraft() {
        error.textContent = result.textContent = '';
        cancel.hidden = !editing && !name.value && !terms.value;
        rows.disabled = !cancel.hidden;
    }

    function edit(category) {
        editing = category;
        name.value = category?.title ?? '';
        terms.value = category?.terms.join(', ') ?? '';
        submit.textContent = category ? 'Save changes' : 'Add category';
        updateDraft();
    }

    async function save(original, draft) {
        let focus = document.activeElement;
        setSaving(true);
        controls.disabled = true;
        error.textContent = '';
        result.textContent = draft ? 'Saving…' : 'Removing…';
        try {
            await writeCategory(original, draft);
            edit();
            result.textContent = draft ? 'Category saved.' : 'Category removed.';
            focus = name;
        } catch (reason) {
            result.textContent = '';
            error.textContent = reason.message;
        } finally {
            controls.disabled = false;
            setSaving(false);
            if (document.activeElement === document.body) (focus.isConnected ? focus : name).focus();
        }
    }

    function render(categories) {
        count.textContent = `${CATEGORIES.length} built-in` + (categories.length ? ` · ${categories.length} custom` : '');
        list.replaceChildren(...categories.map(category => {
            const row = template.content.firstElementChild.cloneNode(true);
            row.querySelector('strong').textContent = category.title;
            row.querySelector('.hint').textContent = describeTerms(category.terms);
            const change = row.querySelector('[data-edit]');
            const remove = row.querySelector('[data-remove]');
            change.setAttribute('aria-label', `Edit ${category.title}`);
            remove.setAttribute('aria-label', `Remove ${category.title}`);
            change.addEventListener('click', () => {
                edit(category);
                name.focus();
            });
            remove.addEventListener('click', () => save(category, null));
            return row;
        }));
        if (editing && !controls.disabled && !categories.some(item => sameCategory(item, editing))) {
            error.textContent = `${CONFLICT} Cancel this edit to use the latest list.`;
        }
    }

    editor.addEventListener('input', updateDraft);
    editor.addEventListener('submit', event => {
        event.preventDefault();
        save(editing, { title: name.value, terms: terms.value });
    });
    cancel.addEventListener('click', () => {
        edit();
        name.focus();
    });
    editor.addEventListener('keydown', event => {
        if (event.key === 'Escape' && !event.isComposing && !cancel.hidden) cancel.click();
    });
    chrome.storage.onChanged.addListener((changes, area) => {
        if (area === 'local' && changes.customCategories) render(changes.customCategories.newValue ?? []);
    });
    try {
        render(await readCategories());
        controls.disabled = false;
    } catch (reason) {
        error.textContent = `Couldn't load your categories: ${reason.message}`;
    }
}
