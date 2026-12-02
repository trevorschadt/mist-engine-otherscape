const prefix = "OTHERSCAPE_MIST_SKIN.SpecialImport.";
const localize = key => game.i18n.localize(prefix + key);
const escapeHTML = text => String(text).replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[char]);

/** Each title starts a line and ends at its first colon; other lines continue its description. */
export function parseThemeSpecials(text) {
    const entries = [];
    let current;
    for (const raw of String(text ?? "").split(/\r?\n/)) {
        const line = raw.replace(/\s+/g, " ").trim();
        if (!line) continue;
        const heading = /^([^:]{1,120}):\s*(.*)$/.exec(line);
        if (heading) {
            current = {name: heading[1].trim(), description: heading[2].trim(), active: false};
            entries.push(current);
        } else if (current) {
            current.description = [current.description, line].filter(Boolean).join(" ");
        } else {
            throw new Error("Text before the first title");
        }
    }
    if (entries.some(entry => !entry.name || !entry.description)) throw new Error("Missing title or description");
    return entries;
}

export async function importThemeSpecials(item, entries) {
    if (!item.isOwner) throw new Error("Themebook is not editable");
    if (!entries.length) return 0;
    // Themebooks start with empty placeholder rows; omit only genuinely unused rows.
    const existing = foundry.utils.deepClone(item.system.specialImprovements ?? [])
        .filter(entry => entry.name?.trim() || entry.description?.trim() || entry.active);
    await item.update({"system.specialImprovements": [...existing, ...entries]});
    return entries.length;
}

async function openImport(app) {
    const pasted = await foundry.applications.api.DialogV2.prompt({
        window: {title: localize("Title")},
        position: {width: 600},
        content: `<p>${localize("Instructions")}</p>
            <label>${localize("PasteLabel")}
                <textarea name="specials" rows="14" style="width:100%;resize:vertical"></textarea>
            </label><p>${localize("AppendHint")}</p>`,
        rejectClose: false,
        ok: {label: localize("Preview"), callback: (event, button) => button.form.elements.specials.value},
    });
    if (!pasted) return;
    let entries;
    try { entries = parseThemeSpecials(pasted); }
    catch (error) { ui.notifications.warn(localize("Invalid")); return; }
    if (!entries.length) { ui.notifications.warn(localize("Invalid")); return; }
    const confirmed = await foundry.applications.api.DialogV2.confirm({
        window: {title: localize("Preview") + " — " + entries.length},
        position: {width: 600},
        content: `<p>${localize("Review")}</p><ol>${entries.map(entry =>
            `<li><strong>${escapeHTML(entry.name)}</strong><p>${escapeHTML(entry.description)}</p></li>`
        ).join("")}</ol>`,
        rejectClose: false,
        yes: {label: localize("Import")},
    });
    if (confirmed) await importThemeSpecials(app.document, entries);
}

Hooks.on("renderMistEngineThemebookItemSheet", (app, element) => {
    if (game.system.id !== "mist-engine-fvtt" || !app.isEditable || !app.document?.isOwner
        || app.document.system.options?.isStoryTheme) return;
    const section = element.querySelector('[name^="system.specialImprovements."]')?.closest(".box-shadowed-container")
        ?? element.querySelector('section[data-tab="form"] > .box-shadowed-container:last-child');
    const heading = section?.querySelector("h4");
    if (!heading || section.querySelector(".os-special-import")) return;
    const button = element.ownerDocument.createElement("button");
    button.type = "button";
    button.className = "os-special-import themebook-section-header";
    button.style.marginBlock = "0.5rem";
    button.textContent = localize("Title");
    button.addEventListener("click", async event => {
        event.preventDefault();
        event.stopPropagation();
        button.disabled = true;
        try { await openImport(app); }
        catch (error) {
            console.error("Otherscape Theme Specials import failed", error);
            ui.notifications.error(localize("Error"));
        } finally { button.disabled = false; }
    });
    heading.after(button);
});
