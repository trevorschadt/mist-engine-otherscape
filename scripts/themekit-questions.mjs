import {findKitThemebook} from "./themekit-specials.mjs";

/** Pad the stored arrays so the system's Add Tag actions append after the standard slots. */
export function missingKitTagSlots(kit) {
    const update = {};
    for (const [type, minimum] of [["powertags", 10], ["weaknesstags", 4]]) {
        const tags = kit.system[type] ?? [];
        if (tags.length >= minimum) continue;
        update["system." + type] = [
            ...tags.map(tag => ({...tag})),
            ...Array.from({length: minimum - tags.length}, () => ({name: ""})),
        ];
    }
    return update;
}

/** Display the source question for each existing answer row without changing saved kit data. */
export function showKitQuestions(element, book) {
    for (const type of ["powertags", "weaknesstags"]) {
        const inputs = element.querySelectorAll(`input[name^="system.${type}."][name$=".name"]`);
        for (const input of inputs) {
            const index = Number(input.name.split(".")[2]);
            const question = book.system[type]?.[index]?.question?.trim();
            if (!question) continue;
            const row = input.closest(".item-storytag-line");
            if (!row || row.previousElementSibling?.classList.contains("os-kit-question")) continue;
            const label = element.ownerDocument.createElement("label");
            label.className = "os-kit-question";
            label.textContent = question;
            if (!input.id) input.id = `${element.id || "os-kit"}-${type}-${index}-answer`;
            label.htmlFor = input.id;
            row.before(label);
        }
    }
}

Hooks.on("renderMistEngineItemThemekitSheet", async (app, element) => {
    const kit = app.document;
    if (game.system.id !== "mist-engine-fvtt" || !kit?.system.themekit_type?.trim()) return;
    const selection = [kit.system.themebook_type, kit.system.themekit_type].join("|");
    try {
        const book = await findKitThemebook(kit);
        if (!book || !element.isConnected
            || selection !== [kit.system.themebook_type, kit.system.themekit_type].join("|")) return;
        const update = missingKitTagSlots(kit);
        if (kit.isOwner && app.isEditable && Object.keys(update).length) {
            // Updating rerenders the native sheet with correctly indexed answer rows.
            await kit.update(update);
            return;
        }
        showKitQuestions(element, book);
    } catch (error) {
        console.warn("Otherscape Theme Kit questions could not be loaded", error);
    }
});


/** The character's attached-kit browser is a separate application from the editor. */
export function restoreAttachedKitTags(app, element) {
    const kit = app.currentSelectedThemekit;
    if (!kit) return;
    const containers = element.querySelectorAll(".tag-container");
    for (const [index, type, action, tone] of [
        [0, "powertags", "addPowertag", "positive"],
        [1, "weaknesstags", "addWeaknessTag", "weakness"],
    ]) {
        const container = containers[index];
        if (!container) continue;
        container.classList.add("os-attached-kit-tags");
        const tags = [];
        for (const entry of kit.system[type] ?? []) {
            if (!entry.name?.trim()) continue;
            const tag = element.ownerDocument.createElement("mark");
            tag.className = `tag ${tone} clickable os-attached-kit-tag`;
            if (entry.used) tag.classList.add("used");
            tag.dataset.action = action;
            tag.dataset.tag = entry.name;
            tag.textContent = entry.name;
            tags.push(tag);
        }
        container.replaceChildren(...tags);
    }
}

Hooks.on("renderThemekitCharacterApp", (app, element) => {
    if (game.system.id !== "mist-engine-fvtt") return;
    restoreAttachedKitTags(app, element);
});


export function missingCharacterQuestions(themebook, source) {
    const update = {};
    for (const type of ["powertags", "weaknesstags"]) {
        let changed = false;
        const tags = (themebook.system[type] ?? []).map((tag, index) => {
            const question = source.system[type]?.[index]?.question?.trim();
            if (tag.question?.trim() || !question) return {...tag};
            changed = true;
            return {...tag, question};
        });
        if (changed) update["system." + type] = tags;
    }
    return update;
}

Hooks.on("renderMistEngineThemebookItemSheet", async (app, element) => {
    const themebook = app.document;
    if (game.system.id !== "mist-engine-fvtt" || !themebook?.parent
        || !themebook.isOwner || !app.isEditable) return;
    try {
        const kitUuid = themebook.system.themeKitUUID;
        const kit = kitUuid ? await fromUuid(kitUuid) : null;
        // Older imported themes may lack a kit link; their name is the themebook type.
        const lookup = kit ?? {system: {
            themekit_type: themebook.name, themebook_type: themebook.system.type,
        }};
        const source = await findKitThemebook(lookup);
        if (!source || !element.isConnected || kitUuid !== themebook.system.themeKitUUID) return;
        const update = missingCharacterQuestions(themebook, source);
        if (Object.keys(update).length) await themebook.update(update);
    } catch (error) {
        console.warn("Otherscape character Themebook questions could not be restored", error);
    }
});
