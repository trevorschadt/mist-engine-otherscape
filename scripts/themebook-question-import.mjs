const prefix = "OTHERSCAPE_MIST_SKIN.QuestionImport.";
const localize = key => game.i18n.localize(prefix + key);

/** Parse PDF-style lettered questions, preserving punctuation and word spacing. */
export function parseThemebookQuestions(text) {
    return String(text ?? "").split("?").map(entry => entry
        .trim()
        .replace(/^[A-Z](?:[.)]|\s*[-–—:])?\s+/, "")
        .replace(/\s+/g, " ")
        .trim())
        .filter(Boolean)
        .map(question => question + "?");
}

export async function importThemebookQuestions(item, type, text) {
    if (!["powertags", "weaknesstags"].includes(type)) throw new Error("Invalid question list");
    if (!item.isOwner) throw new Error("Themebook is not editable");
    const questions = parseThemebookQuestions(text);
    if (!questions.length) return 0;
    const existing = foundry.utils.deepClone(item.system[type] ?? []);
    const entries = questions.map(question => ({
        name: "", question, burned: false, toBurn: false, planned: false, selected: false,
    }));
    await item.update({["system." + type]: [...existing, ...entries]});
    return questions.length;
}

async function openImport(app, type) {
    const item = app.document;
    const section = localize(type === "powertags" ? "PowerTags" : "WeaknessTags");
    await foundry.applications.api.DialogV2.prompt({
        window: {title: localize("Title") + " — " + section},
        position: {width: 560},
        content: `<p>${localize("Instructions")}</p>
            <label>${localize("PasteLabel")}
                <textarea name="questions" rows="12" style="width:100%;resize:vertical"></textarea>
            </label>
            <p>${localize("AppendHint")}</p>`,
        rejectClose: false,
        ok: {
            label: localize("Import"),
            callback: async (event, button) => {
                try {
                    const count = await importThemebookQuestions(item, type, button.form.elements.questions.value);
                    if (!count) ui.notifications.warn(localize("Empty"));
                    return count;
                } catch (error) {
                    console.error("Otherscape question import failed", error);
                    ui.notifications.error(localize("Error"));
                    throw error;
                }
            },
        },
    });
}

Hooks.on("renderMistEngineThemebookItemSheet", (app, element) => {
    if (game.system.id !== "mist-engine-fvtt" || !app.isEditable || !app.document?.isOwner) return;
    for (const type of ["powertags", "weaknesstags"]) {
        const list = element.querySelector(`[data-array-list="system.${type}"]`);
        if (!list || list.previousElementSibling?.classList.contains("os-tag-import-row")) continue;
        const button = element.ownerDocument.createElement("button");
        button.type = "button";
        button.className = "os-question-import";
        button.classList.add("themebook-section-header");
        button.textContent = localize("Title");
        button.addEventListener("click", async event => {
            event.preventDefault();
            event.stopPropagation();
            button.disabled = true;
            try { await openImport(app, type); }
            catch (error) { console.error("Otherscape question import dialog failed", error); }
            finally { button.disabled = false; }
        });
        const header = list.previousElementSibling;
        const row = element.ownerDocument.createElement("div");
        row.className = "os-tag-import-row";
        list.before(row);
        if (header?.matches(".themebook-section-header[data-action]")) row.append(header);
        row.append(button);
    }
});
