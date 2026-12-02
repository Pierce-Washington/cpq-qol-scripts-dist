// ==UserScript==
// @name         CPQ Diagnostic Logs (API)
// @namespace    http://tampermonkey.net
// @version      1.1
// @description  Readable viewer for the CPQ errorLog / perfLog / printServerLog REST APIs
// @author       Sven Hansen (PW)
// @match        https://*.oraclegovcloud2.com/cpq/rest/v19/errorLog*
// @match        https://*.bigmachines.com/cpq/rest/v19/errorLog*
// @match        https://*.oraclegovcloud2.com/cpq/rest/v19/perfLog*
// @match        https://*.bigmachines.com/cpq/rest/v19/perfLog*
// @match        https://*.oraclegovcloud2.com/cpq/rest/v19/printServerLog*
// @match        https://*.bigmachines.com/cpq/rest/v19/printServerLog*
// @updateURL    https://github.com/Pierce-Washington/cpq-qol-scripts-dist/raw/main/cpq/diagnostic-logs-api.user.js
// @downloadURL  https://github.com/Pierce-Washington/cpq-qol-scripts-dist/raw/main/cpq/diagnostic-logs-api.user.js
// @grant        none
// @noframes
// ==/UserScript==

(function () {
    'use strict';

    // Feature toggle (managed from general.user.js "CPQ feature toggles"
    // dialog; shared localStorage store, per site; checked at init only).
    try {
        if (JSON.parse(localStorage.getItem('tmFeatureToggles') || '{}')['diagnostic-logs'] === false) return;
    } catch { /* unreadable store = enabled */ }

    const LOG_APIS = ['errorLog', 'perfLog', 'printServerLog'];
    // Only take over the collection pages, not single entries (/<api>/<id>).
    const apiName = LOG_APIS.find(name => new RegExp(`/${name}/?$`).test(window.location.pathname));
    if (!apiName) return;

    const API_PATH = `/cpq/rest/v19/${apiName}`;
    const PAGE_SIZE = 50;
    const MAX_CATCHUP_PAGES = 10;

    // ------------------------------------------------------------------ state
    const entriesById = new Map(); // id → item, insertion order irrelevant (sorted on render)
    let nextOffset = 0;
    let hasMore = false;
    // Newest logTime seen at the last refresh; "New since refresh" shows only
    // entries after this and then advances it.
    let lastRefreshTime = '';
    let sinceOnlyMode = false;
    let textFilter = '';
    let eventFilter = '';

    // ------------------------------------------------------------------ utils
    // "Log event": the action segment of the triggering request URL
    // (…/actions/_open_transactionLine), else the last path segment.
    function eventOf(item) {
        try {
            const path = new URL(item.url).pathname;
            const action = /\/actions\/([^/?#]+)/.exec(path)?.[1];
            return action || path.split('/').filter(Boolean).pop() || '(none)';
        } catch {
            return '(none)';
        }
    }

    function formatTime(iso) {
        const date = new Date(iso);
        if (Number.isNaN(date.getTime())) return iso || '';
        const pad = (n, w = 2) => String(n).padStart(w, '0');
        return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
            `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}`;
    }

    // Stable chip color per requestId so one request's entries read as a group
    function requestColor(requestId) {
        let hash = 0;
        for (const ch of String(requestId || '')) hash = (hash * 31 + ch.codePointAt(0)) >>> 0;
        return `hsl(${hash % 360}, 55%, 55%)`;
    }

    function escapeHtml(value) {
        const div = document.createElement('div');
        div.textContent = value == null ? '' : String(value);
        return div.innerHTML;
    }

    // ------------------------------------------------------------------- data
    // perfLog/printServerLog schemas aren't confirmed — normalize the one field
    // the viewer depends on (logTime) and render everything else generically.
    function addItems(items) {
        (items || []).forEach(item => {
            if (!item.logTime && item.lastUpdateDate) item.logTime = item.lastUpdateDate;
            entriesById.set(item.id ?? `${item.logTime}|${entriesById.size}`, item);
        });
    }

    function ingest(payload) {
        addItems(payload.items);
        hasMore = Boolean(payload.hasMore);
        nextOffset = (payload.offset || 0) + (payload.items?.length || 0);
    }

    async function fetchPage(offset, limit = PAGE_SIZE) {
        const url = `${API_PATH}?limit=${limit}&offset=${offset}&orderby=${encodeURIComponent('logTime:desc')}`;
        const response = await fetch(url, { credentials: 'same-origin', headers: { Accept: 'application/json' } });
        if (!response.ok) throw new Error(`${apiName} API returned ${response.status}`);
        return response.json();
    }

    // Pull newest pages until we reach entries we've already seen (or a cap)
    async function fetchNewest() {
        let offset = 0;
        for (let page = 0; page < MAX_CATCHUP_PAGES; page++) {
            const payload = await fetchPage(offset);
            const items = payload.items || [];
            addItems(items);
            const oldest = items[items.length - 1];
            if (!items.length || !payload.hasMore || (lastRefreshTime && oldest.logTime <= lastRefreshTime)) break;
            offset += items.length;
        }
    }

    function sortedEntries() {
        return [...entriesById.values()].sort((a, b) => (a.logTime < b.logTime ? 1 : a.logTime > b.logTime ? -1 : b.id - a.id));
    }

    function newestTime() {
        let newest = '';
        entriesById.forEach(item => { if (item.logTime > newest) newest = item.logTime; });
        return newest;
    }

    // -------------------------------------------------------------------- ui
    function buildShell() {
        document.documentElement.innerHTML = `
            <head>
                <meta charset="utf-8">
                <title>CPQ Diagnostic Logs — ${apiName}</title>
                <style>
                    :root {
                        --bg: #242424; --surface: #282e3c; --hover: #2f3647; --text: #e2e4ee;
                        --muted: #8a93ab; --line: #505c7c; --accent: #8b95d6; --on-accent: #1d2130;
                        --new: #8fc9a3;
                    }
                    body { margin: 0; background: var(--bg); color: var(--text); font: 13px/1.5 "Segoe UI", system-ui, sans-serif; }
                    #toolbar {
                        position: sticky; top: 0; z-index: 5; display: flex; flex-wrap: wrap; gap: 8px;
                        align-items: center; padding: 10px 14px; background: var(--surface);
                        border-bottom: 1px solid var(--line); box-shadow: 0 2px 8px rgba(0,0,0,.35);
                    }
                    #toolbar .title { font-weight: 700; margin-right: 8px; }
                    #toolbar button, #toolbar select, #toolbar input {
                        background: var(--bg); color: var(--text); border: 1px solid var(--line);
                        border-radius: 6px; padding: 4px 10px; font: inherit;
                    }
                    #toolbar button { cursor: pointer; }
                    #toolbar button:hover { background: var(--hover); }
                    #toolbar button.primary { background: var(--accent); color: var(--on-accent); border-color: var(--accent); font-weight: 600; }
                    #toolbar input[type="search"] { min-width: 220px; }
                    #status { color: var(--muted); margin-left: auto; }
                    #entries { padding: 8px 14px 40px; }
                    .entry { border-bottom: 1px solid #333a4d; }
                    .entry-head {
                        display: flex; gap: 10px; align-items: baseline; padding: 4px 6px;
                        cursor: pointer; white-space: nowrap;
                    }
                    .entry-head:hover { background: var(--hover); }
                    .copy-btn {
                        flex: none; align-self: center; padding: 1px 6px;
                        background: rgba(139, 149, 214, 0.18); border: 1px solid var(--accent); border-radius: 4px;
                        color: var(--accent); font-size: 15px; font-weight: 700; line-height: 1.3; cursor: pointer;
                    }
                    .copy-btn:hover { background: var(--accent); color: var(--on-accent); }
                    .copy-btn.copied { background: var(--new); border-color: var(--new); color: var(--on-accent); }
                    .entry.new .time { color: var(--new); font-weight: 700; }
                    .time { color: var(--muted); font-family: ui-monospace, monospace; flex: none; }
                    .req { width: 10px; height: 10px; border-radius: 50%; flex: none; align-self: center; }
                    .event { color: var(--accent); flex: none; max-width: 28ch; overflow: hidden; text-overflow: ellipsis; }
                    .msg { overflow: hidden; text-overflow: ellipsis; }
                    .msg.empty { color: var(--muted); font-style: italic; }
                    .entry-body { display: none; padding: 6px 10px 10px 30px; }
                    .entry.open .entry-body { display: block; }
                    .entry-body pre {
                        margin: 6px 0; padding: 8px 10px; background: var(--surface); border: 1px solid var(--line);
                        border-radius: 6px; white-space: pre-wrap; word-break: break-word; font: 12px/1.5 ui-monospace, monospace;
                    }
                    .meta { color: var(--muted); font-size: 12px; }
                    .meta b { color: var(--text); font-weight: 600; }
                    #load-more { margin: 14px auto; display: block; }
                    .notice { color: var(--muted); padding: 20px; text-align: center; }
                </style>
            </head>
            <body>
                <div id="toolbar">
                    <span class="title">CPQ Logs</span>
                    <select id="api-select" title="Log API">
                        ${LOG_APIS.map(name => `<option value="${name}" ${name === apiName ? 'selected' : ''}>${name}</option>`).join('')}
                    </select>
                    <button type="button" id="refresh-new" class="primary" title="Fetch and show only entries newer than the last refresh">⟳ New since refresh</button>
                    <button type="button" id="show-all" title="Show everything loaded (latest first)">Show all</button>
                    <input type="search" id="text-filter" placeholder="Filter message / url / user...">
                    <select id="event-filter"><option value="">All events</option></select>
                    <span id="status"></span>
                </div>
                <div id="entries"></div>
                <button type="button" id="load-more" hidden>Load older entries</button>
            </body>`;
    }

    function rebuildEventFilter() {
        const select = document.getElementById('event-filter');
        const current = eventFilter;
        const events = [...new Set(sortedEntries().map(eventOf))].sort();
        select.innerHTML = '<option value="">All events</option>' +
            events.map(name => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join('');
        select.value = events.includes(current) ? current : '';
        eventFilter = select.value;
    }

    function matchesFilters(item) {
        if (eventFilter && eventOf(item) !== eventFilter) return false;
        if (sinceOnlyMode && lastRefreshTime && item.logTime <= lastRefreshTime) return false;
        if (textFilter) {
            const haystack = `${item.message || ''} ${item.url || ''} ${item.login || ''} ${item.requestId || ''}`.toLowerCase();
            if (!haystack.includes(textFilter)) return false;
        }
        return true;
    }

    function render() {
        const container = document.getElementById('entries');
        const visible = sortedEntries().filter(matchesFilters);
        container.replaceChildren();
        if (!visible.length) {
            const notice = document.createElement('div');
            notice.className = 'notice';
            notice.textContent = sinceOnlyMode ? 'No new entries since the last refresh.' : 'No entries match the current filters.';
            container.appendChild(notice);
        }
        visible.forEach(item => {
            const entry = document.createElement('div');
            entry.className = 'entry';
            if (sinceOnlyMode || (lastRefreshTime && item.logTime > lastRefreshTime)) entry.classList.add('new');
            const message = (item.message ?? '').trim();
            entry.innerHTML = `
                <div class="entry-head">
                    <span class="req" style="background:${requestColor(item.requestId)}" title="request ${escapeHtml(item.requestId)}"></span>
                    <span class="time">${escapeHtml(formatTime(item.logTime))}</span>
                    <button type="button" class="copy-btn" title="${message ? 'Copy print output' : 'Copy entry as JSON'}">⎘</button>
                    <span class="event" title="${escapeHtml(eventOf(item))}">${escapeHtml(eventOf(item))}</span>
                    <span class="msg ${message ? '' : 'empty'}">${escapeHtml(message || '(no message)')}</span>
                </div>
                <div class="entry-body">
                    ${message ? `<pre>${escapeHtml(item.message)}</pre>` : ''}
                    <div class="meta">${Object.entries(item)
                        .filter(([key, value]) => key !== 'links' && key !== 'message' && value != null && typeof value !== 'object')
                        .map(([key, value]) => `<b>${escapeHtml(key)}</b> ${escapeHtml(value)}`)
                        .join(' · ')}</div>
                </div>`;
            entry.querySelector('.entry-head').addEventListener('click', () => entry.classList.toggle('open'));
            // Copy the raw print output (often JSON destined for VS Code);
            // entries without a message copy the whole item as pretty JSON.
            entry.querySelector('.copy-btn').addEventListener('click', async event => {
                event.stopPropagation();
                const button = event.currentTarget;
                const { links, ...rest } = item;
                const text = message ? String(item.message) : JSON.stringify(rest, null, 2);
                try {
                    await navigator.clipboard.writeText(text);
                    button.textContent = '✓';
                    button.classList.add('copied');
                    setTimeout(() => {
                        button.textContent = '⎘';
                        button.classList.remove('copied');
                    }, 1200);
                } catch (error) {
                    setStatus(`copy failed: ${error.message}`);
                }
            });
            container.appendChild(entry);
        });
        document.getElementById('status').textContent =
            `${visible.length} shown / ${entriesById.size} loaded` +
            (lastRefreshTime ? ` · marker ${formatTime(lastRefreshTime)}` : '');
        document.getElementById('load-more').hidden = sinceOnlyMode || !hasMore;
    }

    function setStatus(text) {
        document.getElementById('status').textContent = text;
    }

    // ----------------------------------------------------------------- wiring
    function wire() {
        // Switching APIs reroutes the tab: a full navigation keeps state simple
        // and lets the parse-initial-JSON path handle the first page again.
        document.getElementById('api-select').addEventListener('change', event => {
            window.location.href = `/cpq/rest/v19/${event.target.value}?limit=${PAGE_SIZE}&orderby=${encodeURIComponent('logTime:desc')}`;
        });
        document.getElementById('refresh-new').addEventListener('click', async () => {
            setStatus('refreshing…');
            try {
                await fetchNewest();
                sinceOnlyMode = true;
                render();
                // Advance the marker AFTER rendering so the just-fetched batch
                // is what "since refresh" means next time around.
                lastRefreshTime = newestTime() || lastRefreshTime;
                rebuildEventFilter();
            } catch (error) {
                setStatus(`refresh failed: ${error.message}`);
            }
        });
        document.getElementById('show-all').addEventListener('click', () => {
            sinceOnlyMode = false;
            render();
        });
        document.getElementById('text-filter').addEventListener('input', event => {
            textFilter = event.target.value.trim().toLowerCase();
            render();
        });
        document.getElementById('event-filter').addEventListener('change', event => {
            eventFilter = event.target.value;
            render();
        });
        document.getElementById('load-more').addEventListener('click', async () => {
            setStatus('loading…');
            try {
                ingest(await fetchPage(nextOffset));
                rebuildEventFilter();
                render();
            } catch (error) {
                setStatus(`load failed: ${error.message}`);
            }
        });
    }

    // ------------------------------------------------------------------- init
    async function init() {
        // The page itself is the first API response — parse it instead of refetching.
        let initial = null;
        try {
            initial = JSON.parse(document.body?.textContent || 'null');
        } catch { /* viewer opened on a non-JSON render; fetch below */ }
        buildShell();
        wire();
        try {
            if (initial?.items) ingest(initial);
            else ingest(await fetchPage(0));
            lastRefreshTime = newestTime();
            rebuildEventFilter();
            render();
        } catch (error) {
            setStatus(`load failed: ${error.message}`);
        }
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
    else init();
})();
