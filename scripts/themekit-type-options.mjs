const systemId = "mist-engine-fvtt";
const categoryAliases = new Map([
    ["os-noise", "noise"], ["litm-origin", "noise"],
    ["os-mythos", "mythos"], ["litm-adventure", "mythos"],
    ["os-self", "self"], ["litm-greatness", "self"],
]);
const normalizeCategory = value => categoryAliases.get(value) ?? value ?? "";

export function availableThemebooks(records, category, savedValue = "") {
    const selected = normalizeCategory(category);
    const names = new Map();
    for (const record of records) {
        if (record.visible === false) continue;
        let name;
        let type;
        if (record.type === "themebook" && !record.system?.options?.isStoryTheme) {
            name = record.name?.trim();
            type = record.system?.type;
        } else if (record.type === "themekit") {
            // Existing source kits can also declare themebook names (e.g.
            // Affiliation). Keep these definitions compatible with the system.
            name = record.system?.themekit_type?.trim();
            type = record.system?.themebook_type;
        } else continue;
        if (name && selected && normalizeCategory(type) === selected) {
            const key = name.toLocaleLowerCase();
            if (!names.has(key)) names.set(key, name);
        }
    }
    // Preserve an existing saved value without adding unrelated source options.
    if (savedValue?.trim()) names.set(savedValue.trim().toLocaleLowerCase(), savedValue.trim());
    return [...names.values()].sort((a, b) => a.localeCompare(b));
}

export async function loadThemebookSources(settings, worldItems, packs) {
    const records = [];
    if (settings.get(systemId, "themekitIncludeWorldItems") !== false) {
        records.push(...worldItems.filter(item => item.visible !== false));
    }
    const allowed = settings.get(systemId, "themekitSourcePacks");
    // Match the system: an empty allowlist means all visible Item packs.
    const sources = packs.filter(pack => pack.documentName === "Item" && pack.visible &&
        (!Array.isArray(allowed) || !allowed.length || allowed.includes(pack.collection)));
    const results = await Promise.allSettled(sources.map(pack => pack.getIndex({fields: [
        "name", "type", "system.type", "system.options.isStoryTheme",
        "system.themebook_type", "system.themekit_type",
    ]})));
    for (const result of results) {
        if (result.status === "fulfilled") records.push(...result.value);
        else console.warn("Otherscape themebook choices: unable to read a selected source.", result.reason);
    }
    return records;
}

Hooks.on("renderMistEngineItemThemekitSheet", async (app, element) => {
    if (game.system.id !== systemId) return;
    for (const control of element.querySelectorAll('button[data-action="addPowertag"], button[data-action="addWeaknesstag"], button[data-action="importCSV"], button[data-action="addSpecialImprovement"]')) {
        control.classList.add("themebook-section-header", "os-kit-tag-control");
    }
    const input = element.querySelector('input[name="system.themekit_type"]');
    const category = element.querySelector('select[name="system.themebook_type"]');
    if (!input || !category) return;

    const select = element.ownerDocument.createElement("select");
    select.name = input.name;
    select.disabled = input.disabled || input.readOnly || !app.document.isOwner;
    select.setAttribute("aria-label", game.i18n.localize("OTHERSCAPE_MIST_SKIN.ThemebookChoice"));
    const initialCategory = normalizeCategory(app.document.system.themebook_type);
    let current = input.value || "";
    let records = [];
    const refresh = () => {
        const sameCategory = normalizeCategory(category.value) === initialCategory;
        const names = availableThemebooks(records, category.value, sameCategory ? current : "");
        select.replaceChildren();
        for (const name of ["", ...names]) {
            const option = element.ownerDocument.createElement("option");
            option.value = name;
            option.textContent = name || "—";
            select.add(option);
        }
        select.value = names.includes(current) ? current : "";
    };
    refresh();
    input.replaceWith(select);
    const categoryGroup = category.parentElement;
    const typeRow = select.parentElement;
    typeRow.prepend(categoryGroup);
    typeRow.classList.add("os-themekit-type-row");
    element.querySelector(".item-header")?.classList.add("os-themekit-header");
    category.addEventListener("change", refresh);
    select.addEventListener("change", () => { current = select.value; });
    records = await loadThemebookSources(game.settings, game.items, game.packs);
    if (element.querySelector('select[name="system.themekit_type"]') === select) refresh();
});
