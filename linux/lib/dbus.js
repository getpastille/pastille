// SPDX-License-Identifier: MIT
// Pastille on the session bus, inside GNOME Shell's own connection: pastille:// links (the
// desktop entry calls Open) and scripts (Toggle) reach the palette with no program of its own.
//   gdbus call --session --dest org.gnome.Shell --object-path /io/github/perloudo/Pastille \
//     --method io.github.perloudo.Pastille.Open 'pastille://search?q=invoice'

import Gio from 'gi://Gio';

export const OBJECT_PATH = '/io/github/perloudo/Pastille';

const INTERFACE = `
<node>
  <interface name="io.github.perloudo.Pastille">
    <method name="Toggle"/>
    <method name="Open">
      <arg type="s" direction="in" name="url"/>
    </method>
  </interface>
</node>`;

/** What a pastille:// link asks: the palette, or the palette on a search. Null for anything else. */
export function parseLink(url) {
    if (typeof url !== 'string' || !url.startsWith('pastille://')) return null;
    const rest = url.slice('pastille://'.length);
    if (!rest.startsWith('search')) return {search: null};
    const query = rest.split('?')[1] ?? '';
    for (const pair of query.split('&')) {
        const [key, value = ''] = pair.split('=');
        if (key !== 'q') continue;
        try {
            return {search: decodeURIComponent(value.replace(/\+/g, ' '))};
        } catch {
            return {search: value};
        }
    }
    return {search: ''};
}

export class Bus {
    /** @param {{toggle(): void, open(link: {search: string|null}): void}} hooks */
    constructor(hooks) {
        this.hooks = hooks;
        this.exported = Gio.DBusExportedObject.wrapJSObject(INTERFACE, this);
        this.exported.export(Gio.DBus.session, OBJECT_PATH);
    }

    Toggle() {
        this.hooks.toggle();
    }

    Open(url) {
        const link = parseLink(url);
        if (link) this.hooks.open(link);
    }

    destroy() {
        this.exported?.unexport();
        this.exported = null;
    }
}
