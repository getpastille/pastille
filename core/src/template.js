// Modèles de snippets : {{date}}, {{time}}, {{datetime}}, {{clipboard}}.

const pad = n => String(n).padStart(2, '0');

/**
 * @param {string} text
 * @param {{now?: Date, clipboard?: string}} ctx
 * @returns {string}
 */
export function expandTemplate(text, ctx = {}) {
    const now = ctx.now ?? new Date();
    const date = `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()}`;
    const time = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
    const values = {
        date,
        time,
        datetime: `${date} ${time}`,
        clipboard: ctx.clipboard ?? '',
    };
    return text.replace(/\{\{(\w+)\}\}/g, (all, key) =>
        Object.hasOwn(values, key) ? values[key] : all);
}
