import {themeCategories} from "./theme-categories.mjs";

const systemId = "mist-engine-fvtt";
const prefix = "OTHERSCAPE_MIST_SKIN.KitSpecials.";
const localize = key => game.i18n.localize(prefix + key);
const category = value => themeCategories[value] ?? value;
const meaningful = entry => Boolean(entry.name?.trim() || entry.description?.trim());

export function matchingThemebook(book, kit) {
    return book.type === "themebook" && book.visible !== false && !book.system?.options?.isStoryTheme
        && book.name?.trim().toLocaleLowerCase() === kit.system.themekit_type?.trim().toLocaleLowerCase()
        && category(book.system?.type) === category(kit.system.themebook_type);
}

export async function findKitThemebook(kit) {
    if (!kit.system.themekit_type?.trim() || !kit.system.themebook_type) return null;
    if (game.settings.get(systemId, "themekitIncludeWorldItems") !== false) {
        const book = game.items.find(item => matchingThemebook(item, kit));
        if (book) return book;
    }
    const allowed = game.settings.get(systemId, "themekitSourcePacks");
    for (const pack of game.packs) {
        if (pack.documentName !== "Item" || !pack.visible
            || (Array.isArray(allowed) && allowed.length && !allowed.includes(pack.collection))) continue;
        const index = await pack.getIndex({fields: ["name", "type", "system.type", "system.options.isStoryTheme"]});
        const match = index.find(item => matchingThemebook(item, kit));
        if (match) return pack.getDocument(match._id);
    }
    return null;
}

export async function copyThemebookSpecials(kit, book, confirmReplace) {
    const incoming = (book.system.specialImprovements ?? []).filter(meaningful);
    if (!incoming.length) return false;
    const before = JSON.stringify(kit.system.specialImprovements ?? []);
    const selection = [kit.system.themebook_type, kit.system.themekit_type].join("|");
    if ((kit.system.specialImprovements ?? []).some(meaningful) && !await confirmReplace()) return false;
    // A user may edit or select another book while the confirmation is open.
    if (before !== JSON.stringify(kit.system.specialImprovements ?? [])
        || selection !== [kit.system.themebook_type, kit.system.themekit_type].join("|")) return false;
    await kit.update({"system.specialImprovements": incoming.map(entry => ({
        name: entry.name ?? "", description: entry.description ?? "", active: false,
    }))});
    return true;
}

async function syncKit(kit, userId) {
    if (game.system.id !== systemId || kit.type !== "themekit" || userId !== game.user.id || !kit.isOwner) return;
    try {
        const selection = [kit.system.themebook_type, kit.system.themekit_type].join("|");
        const book = await findKitThemebook(kit);
        if (!book || selection !== [kit.system.themebook_type, kit.system.themekit_type].join("|")) return;
        await copyThemebookSpecials(kit, book, () => foundry.applications.api.DialogV2.confirm({
            window: {title: localize("Title")},
            content: `<p>${localize("Prompt")}</p>`,
            rejectClose: false,
            yes: {label: localize("Replace")},
            no: {label: localize("Keep")},
        }));
    } catch (error) {
        console.error("Otherscape Themebook specials could not be copied to Theme Kit", error);
        ui.notifications.error(localize("Error"));
    }
}

Hooks.on("updateItem", (item, changes, options, userId) => {
    const system = foundry.utils.expandObject(changes).system;
    if (!system || !("themekit_type" in system || "themebook_type" in system)) return;
    return syncKit(item, userId);
});
Hooks.on("createItem", (item, options, userId) => syncKit(item, userId));
