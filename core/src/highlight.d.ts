// SPDX-License-Identifier: MIT
export const HIGHLIGHT_LIMIT: number;
export interface CodeMark {
    from: number;
    to: number;
    token: 'comment' | 'string' | 'number' | 'keyword';
}
export function highlight(code: string): CodeMark[];
