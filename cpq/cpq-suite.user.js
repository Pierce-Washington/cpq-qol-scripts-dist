// ==UserScript==
// @name         CPQ QoL Suite
// @namespace    http://tampermonkey.net
// @version      1.22
// @description  All CPQ quality-of-life userscripts in one install (generated bundle - do not edit)
// @author       Sven Hansen (PW)
// @match        https://*.oraclegovcloud2.com/ords/r/cx-cpq/administration/*
// @match        https://*.oraclegovcloud2.com/*
// @match        https://*.bigmachines.com/ords/r/cx-cpq/administration/*
// @match        https://*.bigmachines.com/*
// @match        https://*.oraclegovcloud2.com/*/bml/bml-edit?*
// @match        https://*.bigmachines.com/*/bml/bml-edit?*
// @match        https://*.oraclegovcloud2.com/*/application/container/bml*
// @match        https://*.bigmachines.com/*/application/container/bml*
// @match        https://*.oraclegovcloud2.com/*/configuration/pipeline_viewer_config.jsp*
// @match        https://*.bigmachines.com/*/configuration/pipeline_viewer_config.jsp*
// @match        https://*.oraclegovcloud2.com/*/spring/bmllibrary*
// @match        https://*.bigmachines.com/*/spring/bmllibrary*
// @match        https://*.oraclegovcloud2.com/cpq/admin/*
// @match        https://*.bigmachines.com/cpq/admin/*
// @match        https://*.oraclegovcloud2.com/admin/log/log_file.jsp*
// @match        https://*.bigmachines.com/admin/log/log_file.jsp*
// @match        https://*.oraclegovcloud2.com/*/admin/log/log_file.jsp*
// @match        https://*.bigmachines.com/*/admin/log/log_file.jsp*
// @match        https://*.oraclegovcloud2.com/cpq/rest/v19/errorLog*
// @match        https://*.bigmachines.com/cpq/rest/v19/errorLog*
// @match        https://*.oraclegovcloud2.com/cpq/rest/v19/perfLog*
// @match        https://*.bigmachines.com/cpq/rest/v19/perfLog*
// @match        https://*.oraclegovcloud2.com/cpq/rest/v19/printServerLog*
// @match        https://*.bigmachines.com/cpq/rest/v19/printServerLog*
// @updateURL    https://github.com/Pierce-Washington/cpq-qol-scripts-dist/raw/main/cpq/cpq-suite.user.js
// @downloadURL  https://github.com/Pierce-Washington/cpq-qol-scripts-dist/raw/main/cpq/cpq-suite.user.js
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_addStyle
// @grant        GM_registerMenuCommand
// @grant        GM_unregisterMenuCommand
// @grant        GM_setClipboard
// @grant        unsafeWindow
// ==/UserScript==

(function () {
    'use strict';
    // Dupe guard: no-op if the individual scripts are also installed.
    if (window.__tmCpqSuite) return;
    window.__tmCpqSuite = true;

    // Each section runs under its source script's own @match patterns.
    function tmSuiteMatches(patterns) {
        return patterns.some(function (pattern) {
            var regex = new RegExp('^' + pattern.split('*').map(function (part) {
                return part.replace(/[.+?^$()|[\]\\{}]/g, '\\$&');
            }).join('.*') + '$');
            return regex.test(window.location.href);
        });
    }

    console.info('[tm-cpq-suite] v1.22 -', "general.user.js@1.10, admin-quick-links.user.js@2.0, bml-editor.user.js@1.4, log-viewer.user.js@1.1, diagnostic-logs-api.user.js@1.1");

/* ========== general.user.js (v1.10) ========== */
if (tmSuiteMatches(["https://*.oraclegovcloud2.com/ords/r/cx-cpq/administration/*", "https://*.oraclegovcloud2.com/*", "https://*.bigmachines.com/ords/r/cx-cpq/administration/*", "https://*.bigmachines.com/*"])) {
(function () {
    'use strict';

    // CPQ areas only. Fusion-embedded hosts also serve non-CPQ apps under
    // /fscmUI (e.g. /fscmUI/redwood/product-management/...) — skip those
    // pages wholesale. Everything else counts as CPQ: /cpq/*, /ords/r/cx-cpq,
    // /fscmUI/redwood/cx-cpq, and legacy standalone hosts with no /cpq prefix
    // at all (e.g. <site>.bigmachines.com/admin/...). If a future feature
    // targets a non-CPQ fscmUI area, whitelist its specific path here rather
    // than removing the gate.
    if (window.location.pathname.startsWith('/fscmUI/') && !window.location.pathname.includes('/cx-cpq/')) return;

    // Feature toggles: checked once at init (NOT retroactive — changes apply
    // on the next page load). Stored in localStorage so the same store serves
    // the individual scripts, the suite bundle, and iframe contexts alike;
    // storage is per CPQ site. Managed via the "CPQ feature toggles" dialog
    // (Tampermonkey menu). Absent id = enabled.
    function tmFeatureEnabled(id) {
        try {
            return JSON.parse(localStorage.getItem('tmFeatureToggles') || '{}')[id] !== false;
        } catch {
            return true;
        }
    }

    // APEX opens some editors (e.g. create-edit-attributes) in dialog iframes.
    // Only the menu-definition tools, report select-all and the View Function stash apply inside
    // frames; everything else (favicon, keep-alive, viewers) runs top-window
    // only. The stash MUST run in frames: the action editor dialog that hosts
    // the View Function buttons is itself an iframe, so a top-only listener
    // never sees the click.
    if (window.self !== window.top) {
        if (tmFeatureEnabled('menu-list-tools')) setupMenuListTools();
        if (tmFeatureEnabled('bml-vscode')) installViewFunctionContextStash();
        if (tmFeatureEnabled('rule-bulk-add')) installRuleAccessQueueProcessor();
        // Deployment Center (Recent Deployment History) is a drawer iframe
        if (tmFeatureEnabled('report-select-all')) setupReportSelectAll();
        return;
    }
    if (tmFeatureEnabled('bml-vscode')) installViewFunctionContextStash();
    if (tmFeatureEnabled('rule-bulk-add')) installRuleAccessQueueProcessor();

    /***************************
     * Feature toggle dialog — one menu entry managing every feature across
     * the whole collection (shared localStorage store, per site).
     ***************************/
    (function setupFeatureToggleDialog() {
        const FEATURES = [
            ['favicon', 'Custom favicon'],
            ['variable-labels', 'Attribute variable name labels'],
            ['attr-copy', 'Variable name / section copy chips'],
            ['pipeline-viewer', 'Pipeline viewer in new tab'],
            ['row-open-links', 'Attribute/action ↗ open-in-tab links'],
            ['show-all-rows', 'List View Show All'],
            ['report-select-all', 'Report Select column: select all'],
            ['migration-changed-filter', 'Migration Center: show changed only toggle'],
            ['search-collapse', 'Global Search collapsible results'],
            ['menu-list-tools', 'Menu definition import/export'],
            ['bml-quick-edit', 'Config rule BML quick edit links'],
            ['bml-vscode', 'BML → VS Code context (harvests & stash)'],
            ['rule-bulk-add', 'Bulk hiding rule attributes'],
            ['session-tools', 'Session expiry guard & probes'],
            ['quick-links', 'Quick links sidebar (incl. pinned tabs)'],
            ['help-tab', 'CPQ help (?) side tab'],
            ['oracle-docs-tab', 'Oracle CPQ docs (O) side tab'],
            ['bml-editor-tools', 'BML editor enhancements (tester, copy)'],
            ['log-viewer', 'Legacy log viewer (log_file.jsp)'],
            ['diagnostic-logs', 'Diagnostic Logs (API) viewer']
        ];

        GM_registerMenuCommand('CPQ feature toggles…', () => {
            document.getElementById('tm-feature-dialog')?.remove();
            const dialog = document.createElement('dialog');
            dialog.id = 'tm-feature-dialog';
            dialog.style.cssText = 'padding:0;border:1px solid #505c7c;border-radius:10px;background:#282e3c;'
                + 'color:#e2e4ee;font:13px/1.6 system-ui,sans-serif;box-shadow:0 10px 40px rgba(0,0,0,.5);min-width:340px;';
            const stored = (() => {
                try { return JSON.parse(localStorage.getItem('tmFeatureToggles') || '{}'); } catch { return {}; }
            })();
            dialog.innerHTML = `
                <div style="padding:12px 16px;font-weight:700;background:#3c455c">CPQ feature toggles</div>
                <div style="padding:10px 16px;max-height:60vh;overflow-y:auto">
                    <p style="margin:0 0 8px;color:#8a93ab">Per site; changes apply on the next page load.</p>
                    ${FEATURES.map(([id, label, defaultOn = true]) => `
                        <label style="display:flex;gap:8px;align-items:center;padding:2px 0;cursor:pointer">
                            <input type="checkbox" data-feature="${id}" data-default-on="${defaultOn ? 1 : 0}"
                                ${(stored[id] === undefined ? defaultOn : stored[id] !== false) ? 'checked' : ''}>
                            <span>${label}</span>
                        </label>`).join('')}
                </div>
                <div style="padding:10px 16px;text-align:right;display:flex;gap:8px;justify-content:flex-end">
                    <button type="button" data-act="cancel" style="padding:4px 12px;border:1px solid #505c7c;border-radius:6px;background:transparent;color:#e2e4ee;cursor:pointer">Cancel</button>
                    <button type="button" data-act="save" style="padding:4px 14px;border:none;border-radius:6px;background:#8b95d6;color:#1d2130;font-weight:600;cursor:pointer">Save</button>
                    <button type="button" data-act="save-reload" style="padding:4px 14px;border:none;border-radius:6px;background:#8fc9a3;color:#1d2130;font-weight:600;cursor:pointer">Save &amp; reload</button>
                </div>`;
            const save = () => {
                const toggles = {};
                dialog.querySelectorAll('input[data-feature]').forEach(box => {
                    // Store only deviations from each feature's default
                    if (box.checked !== (box.dataset.defaultOn === '1')) toggles[box.dataset.feature] = box.checked;
                });
                localStorage.setItem('tmFeatureToggles', JSON.stringify(toggles));
            };
            dialog.querySelector('[data-act="cancel"]').addEventListener('click', () => dialog.close());
            dialog.querySelector('[data-act="save"]').addEventListener('click', () => { save(); dialog.close(); });
            dialog.querySelector('[data-act="save-reload"]').addEventListener('click', () => { save(); window.location.reload(); });
            dialog.addEventListener('close', () => dialog.remove());
            document.body.append(dialog);
            dialog.showModal();
        });
    })();

    const SITE_NAME = window.location.host.split('.')[0];
    const FAVICON_WINDOW = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
    const FAVICON_DOCUMENT = FAVICON_WINDOW.document;
    const IS_CONTAINER_PAGE = FAVICON_WINDOW.location.pathname.includes('/container/');


    /***************************
     * Favicon customization for the site - this allows for dynamic color changes and selection of primary and secondary colors.
     ***************************/

    const ICON_COLORS_KEY = `iconColors_${SITE_NAME}`;
    const DEFAULT_COLORS = { primary: '#ed1c24', secondary: '#fffefe' };
    const PRESET_PRIMARIES = { DEV: '#2e9e44', TEST: '#f28c28' };
    // Variable-label colors are separate from favicon colors and scoped by site and page kind.
    const VARIABLE_COLOR_KEY = kind => `variableNameColor_${SITE_NAME}_${kind}`;
    const DEFAULT_VARIABLE_COLOR = '#800080';
    const buildCopyIconUri = color => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke="${color}" stroke-width="2"><rect x="5.5" y="4" width="9" height="11" rx="1.2"/><path d="M10.5 4V2a1 1 0 0 0-1-1h-7a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h2"/></svg>`)}`;

    function createVariableCopyButton(variableName, kind) {
        const copyValue = String(variableName).trim().replace(/^\[([\s\S]*)\]$/, '$1').trim();
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'tm-variable-copy';
        button.dataset.tmVariableLabel = kind;
        button.dataset.tmVariableKind = kind;
        button.dataset.tmVariableName = copyValue;
        button.title = copyValue;
        button.setAttribute('aria-label', `Copy variable name ${copyValue}`);
        button.style.cssText = 'display:inline-flex;align-items:center;justify-content:center;width:14px;height:14px;margin:0 0 0 3px;padding:0;border:0;background:transparent;vertical-align:middle;cursor:pointer;';

        const icon = document.createElement('img');
        icon.alt = copyValue;
        icon.title = copyValue;
        icon.width = 12;
        icon.height = 12;
        icon.src = buildCopyIconUri(VARIABLE_COLORS[kind] || DEFAULT_VARIABLE_COLOR);
        button.appendChild(icon);
        button.addEventListener('click', event => {
            event.preventDefault();
            event.stopPropagation();
            GM_setClipboard(copyValue);
        });
        return button;
    }

    function buildSvg({ primary, secondary }) {
        return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32">' +
            `<path d="M.08.08h31.84v31.84H.08zm10.5 7.75c-5.76.14-8.9 7.16-6.32 12.07.85 1.62 2.39 3.19 4.09 3.91 3.35 1.41 14.89.92 17.49-1.81 3.72-3.91 3.06-11.7-2.44-13.85-3.45-1.35-9.16-.41-12.82-.32Zm1.02 3.01c3.97-.23 16.73-.9 13.11 7.03-1.96 4.28-13.53 4.73-16.57 1.83-3.33-3.18-.79-8.62 3.46-8.86Z" fill="${primary}" fill-rule="evenodd" stroke="${primary}" stroke-width=".25" stroke-linejoin="round"/>` +
            `<path d="M10.58 7.83c3.66-.09 9.37-1.03 12.82.32 5.5 2.15 6.16 9.94 2.44 13.85-2.6 2.73-14.14 3.22-17.49 1.81-1.7-.72-3.24-2.29-4.09-3.91-2.58-4.91.56-11.93 6.32-12.07Zm1.02 3.01c-4.25.24-6.79 5.68-3.46 8.86 3.04 2.9 14.61 2.45 16.57-1.83 3.62-7.93-9.14-7.26-13.11-7.03Z" fill="${secondary}" fill-rule="evenodd" stroke="${secondary}" stroke-width=".25" stroke-linejoin="round"/>` +
            '</svg>';
    }

    const toDataUri = (colors) => `data:image/svg+xml,${encodeURIComponent(buildSvg(colors))}`;
    const isHex = (value) => /^#[0-9a-f]{6}$/i.test(value);

    const VARIABLE_COLORS = {
        config: isHex(GM_getValue(VARIABLE_COLOR_KEY('config'), DEFAULT_VARIABLE_COLOR))
            ? GM_getValue(VARIABLE_COLOR_KEY('config'), DEFAULT_VARIABLE_COLOR)
            : DEFAULT_VARIABLE_COLOR,
        commerce: isHex(GM_getValue(VARIABLE_COLOR_KEY('commerce'), DEFAULT_VARIABLE_COLOR))
            ? GM_getValue(VARIABLE_COLOR_KEY('commerce'), DEFAULT_VARIABLE_COLOR)
            : DEFAULT_VARIABLE_COLOR
    };

    function loadColors() {
        try {
            const saved = JSON.parse(GM_getValue(ICON_COLORS_KEY, '{}'));
            return {
                primary: isHex(saved.primary) ? saved.primary : DEFAULT_COLORS.primary,
                secondary: isHex(saved.secondary) ? saved.secondary : DEFAULT_COLORS.secondary
            };
        } catch {
            return { ...DEFAULT_COLORS };
        }
    }

    let colors = loadColors();
    let faviconHeadObserver = null;
    let faviconRootObserver = null;
    let observedFaviconHead = null;
    let latestPageFavicon = null;

    function hasIconRel(rel) {
        return String(rel || '').split(/\s+/).some(value => value.toLowerCase() === 'icon');
    }

    // Update Oracle's existing link so it doesn't compete with a second favicon.
    function applyFavicon(link = latestPageFavicon) {
        if (!link?.isConnected || link.parentElement !== FAVICON_DOCUMENT.head) {
            link = FAVICON_DOCUMENT.head?.querySelector('link[rel~="icon"]');
        }
        if (!link) return false;

        if (!link.relList.contains('icon')) link.rel = 'icon';
        if (link.type !== 'image/svg+xml') link.type = 'image/svg+xml';
        const href = toDataUri(colors);
        if (link.getAttribute('href') !== href) link.setAttribute('href', href);
        return true;
    }

    // /container/ pages replace their favicon after startup, so keep a head observer there only.
    function startFaviconObserver() {
        const head = FAVICON_DOCUMENT.head;
        if (!head) return;

        if (head !== observedFaviconHead) {
            faviconHeadObserver?.disconnect();
            observedFaviconHead = head;
            faviconHeadObserver = new FAVICON_WINDOW.MutationObserver(records => {
                let changedLink = null;
                let removedIconLink = false;

                for (const record of records) {
                    if (record.type === 'attributes' && record.target.localName === 'link') {
                        if (record.target.relList.contains('icon') ||
                            (record.attributeName === 'rel' && hasIconRel(record.oldValue))) {
                            changedLink = record.target;
                        }
                    } else if (record.type === 'childList') {
                        for (const node of record.addedNodes) {
                            if (node.localName === 'link' && node.relList.contains('icon')) changedLink = node;
                            if (node.querySelectorAll) {
                                const nestedIcon = [...node.querySelectorAll('link')]
                                    .find(link => link.relList.contains('icon'));
                                if (nestedIcon) changedLink = nestedIcon;
                            }
                        }
                        for (const node of record.removedNodes) {
                            if (node.localName === 'link' && hasIconRel(node.rel)) removedIconLink = true;
                        }
                    }
                }

                if (changedLink) latestPageFavicon = changedLink;
                if (changedLink) applyFavicon(changedLink);
                else if (removedIconLink) applyFavicon();
            });
            faviconHeadObserver.observe(head, {
                childList: true,
                subtree: true,
                attributes: true,
                attributeOldValue: true,
                attributeFilter: ['rel', 'href', 'type']
            });
        }

        applyFavicon();
    }

    function initializeFavicon() {
        if (!IS_CONTAINER_PAGE) {
            applyFavicon();
            return;
        }

        if (!faviconRootObserver && FAVICON_DOCUMENT.documentElement) {
            faviconRootObserver = new FAVICON_WINDOW.MutationObserver(records => {
                const headChanged = records.some(record =>
                    [...record.addedNodes, ...record.removedNodes].some(node =>
                        node.nodeType === FAVICON_WINDOW.Node.ELEMENT_NODE && node.localName === 'head'));
                if (headChanged) startFaviconObserver();
            });
            faviconRootObserver.observe(FAVICON_DOCUMENT.documentElement, { childList: true });
        }
        if (FAVICON_DOCUMENT.head) {
            startFaviconObserver();
            return;
        }
        // A one-shot observer is only needed if Tampermonkey runs before <head> exists.
        const observer = new FAVICON_WINDOW.MutationObserver(() => {
            if (!FAVICON_DOCUMENT.head) return;
            observer.disconnect();
            startFaviconObserver();
        });
        observer.observe(FAVICON_DOCUMENT.documentElement, { childList: true });
    }

    const picker = document.createElement('div');
    picker.id = 'tm-icon-picker';
    picker.hidden = true;
    picker.innerHTML = `
        <div class="tm-icon-fields">
            <section class="tm-picker-section tm-favicon-section">
                <div class="tm-picker-heading">Favicon</div>
                <div class="tm-favicon-controls">
                    <img alt="Icon preview">
                    <div class="tm-icon-fields">
                        <label><input type="color" name="primary"> Primary</label>
                        <label><input type="color" name="secondary"> Secondary</label>
                        <div class="tm-icon-actions">
                            <button type="button" data-preset="DEV">DEV</button>
                            <button type="button" data-preset="TEST">TEST</button>
                            <button type="button" data-action="reset">Reset favicon</button>
                        </div>
                    </div>
                </div>
            </section>
            <section class="tm-picker-section tm-variable-section">
                <div class="tm-picker-heading">Variable name colors</div>
                <div class="tm-variable-controls">
                    <label><input type="color" name="configVariableColor"> Config</label>
                    <label><input type="color" name="commerceVariableColor"> Commerce</label>
                    <button type="button" data-action="reset-variable-colors">Reset to purple</button>
                </div>
            </section>
            <button type="button" class="tm-icon-apply" data-action="apply">Apply Changes</button>
        </div>
    `;
    document.body.appendChild(picker);

    const preview = picker.querySelector('img');
    const inputs = picker.querySelectorAll('input[name="primary"], input[name="secondary"]');
    const variableColorInputs = picker.querySelectorAll('input[name="configVariableColor"], input[name="commerceVariableColor"]');
    let draft = { ...colors };
    let variableColorDraft = { ...VARIABLE_COLORS };

    function renderDraft() {
        preview.src = toDataUri(draft);
        inputs.forEach(input => { input.value = draft[input.name]; });
        variableColorInputs.forEach(input => {
            const kind = input.name === 'configVariableColor' ? 'config' : 'commerce';
            input.value = variableColorDraft[kind];
        });
    }

    function openPicker() {
        draft = { ...colors };
        variableColorDraft = { ...VARIABLE_COLORS };
        renderDraft();
        picker.hidden = false;
    }

    inputs.forEach(input => input.addEventListener('input', () => {
        draft[input.name] = input.value;
        renderDraft();
    }));

    variableColorInputs.forEach(input => input.addEventListener('input', () => {
        const kind = input.name === 'configVariableColor' ? 'config' : 'commerce';
        variableColorDraft[kind] = input.value;
    }));

    picker.querySelectorAll('[data-preset]').forEach(button => button.addEventListener('click', () => {
        draft.primary = PRESET_PRIMARIES[button.dataset.preset];
        renderDraft();
    }));

    picker.querySelector('[data-action="reset"]').addEventListener('click', () => {
        draft = { ...DEFAULT_COLORS };
        renderDraft();
    });

    picker.querySelector('[data-action="reset-variable-colors"]').addEventListener('click', () => {
        variableColorDraft = { config: DEFAULT_VARIABLE_COLOR, commerce: DEFAULT_VARIABLE_COLOR };
        renderDraft();
    });

    picker.querySelector('[data-action="apply"]').addEventListener('click', () => {
        colors = { ...draft };
        GM_setValue(ICON_COLORS_KEY, JSON.stringify(colors));
        Object.assign(VARIABLE_COLORS, variableColorDraft);
        Object.entries(VARIABLE_COLORS).forEach(([kind, color]) => {
            GM_setValue(VARIABLE_COLOR_KEY(kind), color);
            document.querySelectorAll(`.cpq-label[data-tm-variable-label="${kind}"]`)
                .forEach(label => { label.style.color = color; });
            document.querySelectorAll(`.tm-variable-copy[data-tm-variable-kind="${kind}"] img`)
                .forEach(icon => { icon.src = buildCopyIconUri(color); });
        });
        applyFavicon();
        picker.hidden = true;
    });

    document.addEventListener('click', (event) => {
        if (!picker.hidden && !picker.contains(event.target)) picker.hidden = true;
    });


    if (tmFeatureEnabled('favicon')) initializeFavicon();

    /***************************
    * Pipeline viewer
    *
    *
    * 1 - Make pipeline viewer open in a new tab for easier development
    * 2 - Add attribute variable names when applicable - only if config is valid in which case the XML will be populated
    *****************************/

    const url = new URL(window.document.location.href);
    const hostname = url.hostname;

    //add pipeline viewer TAB view to config for easier Development
    // Config pages can rebuild this toolbar on soft (history) navigation, so this runs
    // from a persistent observer instead of a one-shot waitForElement.
    function ensurePipelineViewerButtons() {
        if (!tmFeatureEnabled('pipeline-viewer')) return;
        if (typeof (_BM_USER_FULL_ACCESS) === 'undefined' || _BM_USER_FULL_ACCESS !== true) return;
        if (!window.location.href.includes('cpq/config')) return;
        if (document.getElementById('tm-pipeline-viewer')) return;
        const pipelineForm = document.querySelector('#pipelineViewer-form');
        const oobPipelineView = document.querySelector("oj-button[name='pipeline_viewer']");
        if (!pipelineForm || !oobPipelineView) return;
        setupPipelineViewer(pipelineForm, oobPipelineView);
    }

    function setupPipelineViewer(pipelineForm, oobPipelineView) {
        pipelineForm.target = "_blank";

        let newButton = document.createElement("button");
        newButton.id = 'tm-pipeline-viewer';
        newButton.className = "oj-button-text-only oj-button";
        newButton.style.color = "#ffffff";
        newButton.style.backgroundColor = "#008c56";
        //same as banner
        let newDiv = document.createElement("div");
        newDiv.className = "oj-button-label";
        let butSpan = document.createElement("span");
        butSpan.innerText = "Pipeline Viewer";
        newDiv.appendChild(butSpan);
        newButton.appendChild(newDiv);
        newButton.onclick = function () {
            const form = document.getElementById('pipelineViewer-form');
            if (form) {
                form.target = '_blank';
                form.submit();
            }
        }
        oobPipelineView.parentElement.appendChild(newButton);
        oobPipelineView.style.display = "none";
        //hide the OOB button

        const copyButton = newButton.cloneNode(true);
        copyButton.id = 'tm-copy-attribute-json';
        copyButton.querySelector('span').innerText = 'Copy Attribute JSON';
        copyButton.style.marginLeft = '6px';
        copyButton.onclick = copyConfigAttributeJson;
        newButton.after(copyButton);
    }

    const pipelineViewerObserver = new MutationObserver(ensurePipelineViewerButtons);
    function startPipelineViewerObserver() {
        if (document.body) pipelineViewerObserver.observe(document.body, { childList: true, subtree: true });
        else document.addEventListener('DOMContentLoaded', () => pipelineViewerObserver.observe(document.body, { childList: true, subtree: true }), { once: true });
        ensurePipelineViewerButtons();
    }
    startPipelineViewerObserver();


    /* pipeline viewer add variable names */
    if (window.location.href.includes('pipeline_viewer_config.jsp')) {
        const configXML = new DOMParser().parseFromString(document.querySelector("textarea[name='configXML']").textContent, 'text/xml');
        const attrVarToLabelMap = {};
        configXML.querySelectorAll('attribute').forEach(attr => {
            let value = attr.querySelector('value')?.textContent ?? '';
            attrVarToLabelMap[attr.getAttribute('_variableName')] = attr.getAttribute('label');
        });

        //Apply where applicable
        document.querySelectorAll('#tab_attributes td.form-label').forEach(td => {
            let displayName = td.innerText;
            let matches = Object.entries(attrVarToLabelMap).filter(([variableName, label]) => label === displayName);
            if (matches.length === 1) {
                const span = document.createElement("span");
                span.classList.add('cpq-label');
                span.dataset.tmVariableLabel = 'config';
                span.innerText = ` [${matches[0][0]}]`;
                span.style.color = VARIABLE_COLORS.config;
                span.dataset.tmVariableName = matches[0][0];
                span.appendChild(createVariableCopyButton(matches[0][0], 'config'));
                td.appendChild(span);
            }
        });
    }

    /* config attributes: shared by the variable labels and the copy button */
    const MULTI_SELECT_SEPARATOR = '~';
    const LEGACY_MULTI_SELECT_SEPARATOR = '$_tilda_$';
    const ARRAY_SEPARATOR = '$,$';
    const CONFIG_ATTRIBUTE_SELECTORS = {
        single: '.input-form-control[id$="-wrapper"]',
        array: '.cpq-table-column-header-cell[data-key]'
    };

    // Attributes render a `<var>-wrapper` (even when hidden); array set columns carry the variable in data-key.
    function findConfigAttributes(root, pageWindow) {
        const attributeExists = pageWindow.CPQJS?.attributeExists;
        const found = [];
        Object.entries(CONFIG_ATTRIBUTE_SELECTORS).forEach(([kind, selector]) => {
            const elements = new Set(root.querySelectorAll(selector));
            const ancestor = root.closest?.(selector);
            if (ancestor) elements.add(ancestor);
            elements.forEach(element => {
                const name = kind === 'array' ? element.getAttribute('data-key') : element.id.slice(0, -'-wrapper'.length);
                if (!name) return;
                if (typeof attributeExists === 'function' && !attributeExists.call(pageWindow.CPQJS, name)) return;
                found.push({ name, kind, element });
            });
        });
        return found;
    }

    function formatAttributeValue(value) {
        if (value === null || value === undefined) return '';
        if (Array.isArray(value)) return value.map(formatAttributeValue).join(MULTI_SELECT_SEPARATOR);
        return String(value).replaceAll(LEGACY_MULTI_SELECT_SEPARATOR, MULTI_SELECT_SEPARATOR);
    }

    // getAttributeVal(name, row) throws once row is out of range, which marks the end of an array attribute.
    function readConfigAttributeValue(cpqjs, name, kind) {
        if (kind !== 'array') {
            try {
                return formatAttributeValue(cpqjs.getAttributeVal(name));
            } catch { /* array attributes need a row index */ }
        }
        const rows = [];
        for (let row = 0; row < 1000; row++) {
            try {
                rows.push(formatAttributeValue(cpqjs.getAttributeVal(name, row)));
            } catch {
                break;
            }
        }
        return rows.join(ARRAY_SEPARATOR);
    }

    function collectConfigAttributeValues(pageWindow) {
        const cpqjs = pageWindow.CPQJS;
        if (typeof cpqjs?.getAttributeVal !== 'function') throw new Error('CPQJS.getAttributeVal is not available on this page.');
        const data = {};
        for (const { name, kind } of findConfigAttributes(pageWindow.document, pageWindow)) {
            if (!(name in data)) data[name] = readConfigAttributeValue(cpqjs, name, kind);
        }
        return data;
    }

    function showNotice(message, isError = false) {
        const notice = document.createElement('div');
        notice.textContent = message;
        notice.setAttribute('role', isError ? 'alert' : 'status');
        notice.style.cssText = `position:fixed;right:20px;bottom:20px;z-index:2147483647;max-width:420px;padding:10px 14px;border:1px solid ${isError ? '#ff6b6b' : '#8fc9a3'};border-radius:6px;background:#282e3c;color:#e2e4ee;font:14px/1.45 sans-serif;`;
        document.body.append(notice);
        setTimeout(() => notice.remove(), isError ? 7000 : 3000);
    }

    async function copyConfigAttributeJson() {
        try {
            const pageWindow = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
            const data = await collectConfigAttributeValues(pageWindow);
            const count = Object.keys(data).length;
            if (!count) throw new Error('No attributes found on this page.');

            GM_setClipboard(JSON.stringify(data), 'text');
            showNotice(`Copied ${count} attribute values as JSON.`);
        } catch (error) {
            console.error('Copy attribute values failed:', error);
            showNotice(`Copy attribute values failed: ${error.message}`, true);
        }
    }




    function getAttributeRouteKind(href) {
        if (href.includes('/config/')) return 'config';
        if (['/commerce/transaction', '/container/quotes/quotes-detail'].some(path => href.includes(path))) return 'commerce';
        return null;
    }

    function installAttributeVariableLabels(pageWindow = window) {
        if (!tmFeatureEnabled('variable-labels')) return () => {};
        const SETTINGS = {
            storageKey: kind => `attributeVariableLabels_${SITE_NAME}_${kind}${kind === 'commerce' ? '_v2' : ''}`,
            variableFontSize: '12px',
            variablePadding: '0 0 0 4px',
            selectors: {
                configAttribute: '.oj-component-initnode',
                lineColumn: '.cpq-table-column-header-cell',
                commerceInput: 'oj-c-input-text, oj-c-select-single',
                commerceMutationTargets: 'oj-c-input-text, oj-c-select-single, [data-field-name], .oj-flex, .oj-component-initnode, .cpq-table-column-header-cell',
                lineItemsGrid: '#cx-cpq-line-items-data-grid-0',
                lineItemsGridHeader: '.oj-datagrid-column-header-cell'
            }
        };
        const document = pageWindow.document;
        const routeKind = getAttributeRouteKind(pageWindow.location.href);
        const isConfigPage = routeKind === 'config';
        const isCommercePage = routeKind === 'commerce';
        const visibility = {
            config: GM_getValue(SETTINGS.storageKey('config'), true),
            commerce: GM_getValue(SETTINGS.storageKey('commerce'), false)
        };
        const tableColumns = [];
        let gridRetryTimer = null;

        if (!document.body) return () => {};

        function makeVariableLabel(text, kind, id) {
            const label = document.createElement('span');
            label.classList.add('cpq-label');
            label.dataset.tmVariableLabel = kind;
            label.textContent = text;
            label.style.color = VARIABLE_COLORS[kind] || DEFAULT_VARIABLE_COLOR;
            label.style.fontSize = SETTINGS.variableFontSize;
            label.dataset.tmVariableName = text;
            label.appendChild(createVariableCopyButton(text, kind));
            if (id) label.id = id;
            return label;
        }

        function showConfigAttributeVar({ name, kind, element }) {
            if (kind === 'array') {
                showConfigLineAttributeVar(element);
                return;
            }
            if (document.getElementById(`elementId_${name}`)) return;
            const label = element.querySelector(`label[id^="${CSS.escape(name)}-label"]`);
            label?.insertAdjacentElement('afterend', makeVariableLabel(name, 'config', `elementId_${name}`));
        }

        function showConfigLineAttributeVar(element) {
            const dataKey = element.getAttribute('data-key');
            const tableHeader = element.querySelector('.oj-table-column-header');
            const headerText = tableHeader?.querySelector('.cpq-table-column-header-text');
            if (!dataKey || !headerText || tableColumns.indexOf(headerText) !== -1) return;

            tableColumns.push(headerText);
            headerText.appendChild(createVariableCopyButton(dataKey, 'config'));
        }

        function handleConfigMutations(mutations) {
            mutations.forEach(mutation => {
                mutation.addedNodes.forEach(addedNode => {
                    if (addedNode.nodeType !== pageWindow.Node.ELEMENT_NODE || addedNode.closest('[data-tm-variable-label]')) return;
                    findConfigAttributes(addedNode, pageWindow).forEach(showConfigAttributeVar);
                });
            });
        }

        function showLineAttributeVar(element, isRedwood = false) {
            if (isRedwood) return;
            const dataKey = element.getAttribute('data-key');
            const tableHeader = element.querySelector('.oj-table-column-header');
            const headerText = tableHeader?.querySelector('.cpq-table-column-header-text');
            if (!dataKey || !headerText || tableColumns.indexOf(headerText) !== -1) return;

            tableColumns.push(headerText);
            headerText.appendChild(document.createTextNode('  '));
            headerText.appendChild(makeVariableLabel(dataKey, 'commerce'));
        }

        function showTransactionAttributeVar(element, isRedwood = false) {
            if (isRedwood) {
                pageWindow.setTimeout(() => {
                    if (!visibility.commerce) return;
                    const attributeLabel = element.getElementsByTagName('label');
                    let fieldVarName = element.attributes['data-field-name'];
                    if (element.classList.contains('oj-flex') && attributeLabel.length > 0) {
                        fieldVarName = element.querySelectorAll('*[data-field-name]')[0]?.attributes['data-field-name'];
                    }
                    if (!attributeLabel[0] || !fieldVarName || element.querySelectorAll('span[id^="elementId_"]').length > 0) return;

                    const label = makeVariableLabel(`[${fieldVarName.value}]`, 'commerce', `elementId_${fieldVarName.value}`);
                    label.style.padding = SETTINGS.variablePadding;
                    // Editable fields float the <label> inside the field's
                    // bordered container — classic JET (.oj-text-field-container)
                    // and the newer preact components (CSS-module classes like
                    // LabelStyles_insideNonReadonly / textFieldContainerBase) —
                    // so a chip appended to the label lands inside the input
                    // box. Place it after the container (outside the border)
                    // instead. Read-only fields keep the in-label placement.
                    const labelEl = attributeLabel[0];
                    const fieldContainer = labelEl.closest('.oj-text-field-container')
                        || (/LabelStyles_insideNonReadonly/.test(labelEl.className)
                            ? labelEl.closest('[class*="textFieldContainerBase"]') : null);
                    if (fieldContainer) {
                        label.style.display = 'inline-block';
                        // Editable components (menus especially) open on
                        // pointerdown/mousedown — stopping only the click isn't
                        // enough, so swallow the press on the chip entirely.
                        ['pointerdown', 'mousedown', 'touchstart', 'click'].forEach(type =>
                            label.addEventListener(type, event => event.stopPropagation())
                        );
                        fieldContainer.insertAdjacentElement('afterend', label);
                    } else {
                        attributeLabel[0].append(label);
                    }
                }, 100);
                return;
            }

            if (element.tagName.toLowerCase().startsWith('oj-') || element.tagName.toLowerCase() === 'input' || (element.id && (element.id.includes('ui-') || element.id.includes('bom-')))) return;
            const variableName = element.id.substring(0, element.id.indexOf('-'));
            element.insertAdjacentElement('afterend', makeVariableLabel(variableName, 'commerce', `elementId_${element.id}`));
        }

        function handleCommerceMutations(mutations) {
            mutations.forEach(mutation => {
                if (mutation.type !== 'childList') return;
                mutation.addedNodes.forEach(rootNode => {
                    if (rootNode.nodeType !== pageWindow.Node.ELEMENT_NODE) return;
                    const addedNodes = [rootNode, ...rootNode.querySelectorAll(SETTINGS.selectors.commerceMutationTargets)];
                    addedNodes.forEach(addedNode => {
                        if (addedNode.localName && SETTINGS.selectors.commerceInput.split(', ').includes(addedNode.localName)) {
                            showTransactionAttributeVar(addedNode, true);
                        }
                        if (!addedNode.classList) return;
                        if (addedNode.attributes['data-field-name'] ||
                            (addedNode.classList.contains('oj-flex') && addedNode.querySelectorAll('label').length > 0)) {
                            showTransactionAttributeVar(addedNode, true);
                        }
                        if (addedNode.classList.contains('oj-component-initnode')) {
                            if (addedNode.id && !document.getElementById(`elementId_${addedNode.id}`)) {
                                showTransactionAttributeVar(addedNode);
                            }
                        } else if (addedNode.classList.contains('cpq-table-column-header-cell')) {
                            showLineAttributeVar(addedNode);
                        }
                    });
                });
            });
            if (visibility.commerce) processLineItemGridColumns();
        }

        function getKnockout() {
            const pageRequire = pageWindow.require || pageWindow.bmdev?.require;
            return pageWindow.ko || pageRequire?.s?.contexts?._?.defined?.knockout ||
                pageWindow.bmdev?.require?.s?.contexts?._?.defined?.knockout || null;
        }

        function normalizeHeader(value) {
            return String(value ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
        }

        function processLineItemGridColumns() {
            if (!visibility.commerce) return false;
            const grid = document.querySelector(SETTINGS.selectors.lineItemsGrid);
            const knockout = grid && getKnockout();
            if (!grid || typeof knockout?.dataFor !== 'function') return;

            let columns = null;
            try {
                columns = knockout.dataFor(grid)?.$fragment?.variables?.columnsList;
                if (typeof columns === 'function') columns = columns();
            } catch {
                return;
            }
            if (!Array.isArray(columns) || !columns.length) return;

            const headers = [...grid.querySelectorAll(SETTINGS.selectors.lineItemsGridHeader)];
            if (!headers.length) return;

            let matchedHeader = false;
            columns.forEach(column => {
                const headerText = column?.headerText ?? column?.headerTest;
                const variableName = column?.id;
                const normalizedName = normalizeHeader(headerText);
                if (!normalizedName || variableName === undefined || variableName === null) return;

                const header = headers.find(element => {
                    const text = element.cloneNode(true);
                    text.querySelectorAll('[data-tm-variable-label]').forEach(label => label.remove());
                    return normalizeHeader(text.textContent) === normalizedName;
                });
                if (!header) return;
                matchedHeader = true;
                if ([...header.querySelectorAll('[data-tm-variable-label="commerce"]')]
                    .some(label => label.dataset.tmVariableName === String(variableName))) return;

                const copyButton = createVariableCopyButton(variableName, 'commerce');
                header.appendChild(copyButton);
            });
            return matchedHeader;
        }

        function scheduleGridRetry() {
            if (gridRetryTimer) pageWindow.clearInterval(gridRetryTimer);
            let retryCount = 0;
            gridRetryTimer = pageWindow.setInterval(() => {
                retryCount += 1;
                if (processLineItemGridColumns() || retryCount >= 40) {
                    pageWindow.clearInterval(gridRetryTimer);
                    gridRetryTimer = null;
                }
            }, 250);
        }

        function processExistingElements(kind) {
            if (kind === 'config') {
                findConfigAttributes(document, pageWindow).forEach(showConfigAttributeVar);
            } else {
                document.querySelectorAll(SETTINGS.selectors.commerceInput).forEach(element => showTransactionAttributeVar(element, true));
                document.querySelectorAll('[data-field-name], .oj-flex').forEach(element => {
                    if (element.hasAttribute('data-field-name') || element.querySelectorAll('label').length > 0) {
                        showTransactionAttributeVar(element, true);
                    }
                });
                document.querySelectorAll(`${SETTINGS.selectors.configAttribute}[id]`).forEach(element => {
                    if (element.classList.contains('oj-component-initnode')) showTransactionAttributeVar(element);
                });
                document.querySelectorAll(`${SETTINGS.selectors.lineColumn}[data-key]`).forEach(showLineAttributeVar);
                processLineItemGridColumns();
            }
        }

        function setVisibility(kind, visible) {
            visibility[kind] = visible;
            GM_setValue(SETTINGS.storageKey(kind), visible);
            if (visible) {
                if ((kind === 'config' && isConfigPage) || (kind === 'commerce' && isCommercePage)) processExistingElements(kind);
                if (kind === 'commerce' && isCommercePage) scheduleGridRetry();
                return;
            }
            if (kind === 'commerce' && gridRetryTimer) {
                pageWindow.clearInterval(gridRetryTimer);
                gridRetryTimer = null;
            }
            // Remove the labels AND every copy button of this kind — buttons
            // are usually nested inside the label chip, but grid headers and
            // legacy tables get standalone buttons.
            document.querySelectorAll(
                `[data-tm-variable-label="${kind}"], .tm-variable-copy[data-tm-variable-kind="${kind}"]`
            ).forEach(label => {
                const spacer = label.previousSibling;
                if (spacer?.nodeType === pageWindow.Node.TEXT_NODE && spacer.textContent === '  ') spacer.remove();
                label.remove();
            });
            if (kind === 'config') tableColumns.length = 0;
        }

        const kind = isConfigPage ? 'config' : isCommercePage ? 'commerce' : null;
        if (kind) {
            const menuCommandId = GM_registerMenuCommand('Toggle attribute variable names', () => setVisibility(kind, !visibility[kind]));
            const handler = isConfigPage ? handleConfigMutations : handleCommerceMutations;
            const observer = new pageWindow.MutationObserver(mutations => {
                if (visibility[kind]) handler(mutations);
            });
            observer.observe(document.body, { childList: true, subtree: true });
            if (visibility[kind]) processExistingElements(kind);
            if (kind === 'commerce' && visibility.commerce) scheduleGridRetry();
            return () => {
                observer.disconnect();
                if (gridRetryTimer) pageWindow.clearInterval(gridRetryTimer);
                GM_unregisterMenuCommand(menuCommandId);
            };
        }

        return () => {};
    }

    // The quotes list opens Quote Detail via history navigation, so re-check the label route without a reload.
    const routeWindow = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
    let attributeRouteKind = getAttributeRouteKind(routeWindow.location.href);
    let disposeAttributeLabels = installAttributeVariableLabels(routeWindow);

    function syncAttributeLabelRoute() {
        ensurePipelineViewerButtons();
        const kind = getAttributeRouteKind(routeWindow.location.href);
        if (kind === attributeRouteKind) return;
        attributeRouteKind = kind;
        disposeAttributeLabels();
        disposeAttributeLabels = installAttributeVariableLabels(routeWindow);
    }

    ['pushState', 'replaceState'].forEach(method => {
        const original = routeWindow.history[method];
        routeWindow.history[method] = function (...args) {
            const result = original.apply(this, args);
            syncAttributeLabelRoute();
            return result;
        };
    });
    routeWindow.addEventListener('popstate', syncAttributeLabelRoute);



    /***************************
     * Shared commerce context helpers — APEX page items are page-number
     * prefixed (P43_* on quote-detail-transaction, P45_* at line level), so
     * item names are derived from apex.env.APP_PAGE_ID instead of hard-coding
     * the prefix, with a rendered-item scan as fallback. The bare `_ID` item
     * is the document id on both levels. tmCommerceVars (localStorage, shared
     * across scripts) maps "p:/d:/a:/attr:<id>" → variable names.
     ***************************/
    const TM_COMMERCE_VARS_KEY = 'tmCommerceVars';
    const TM_VAR_NAME_PATTERN = /^[a-zA-Z_][a-zA-Z0-9_]*$/;
    const pageContextWindow = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;

    function readCommerceVars() {
        try {
            const stored = JSON.parse(localStorage.getItem(TM_COMMERCE_VARS_KEY) || '{}');
            return stored && typeof stored === 'object' ? stored : {};
        } catch {
            return {};
        }
    }

    function readApexItem(name) {
        try { return pageContextWindow.apex?.item?.(name)?.getValue?.() || ''; } catch { return ''; }
    }

    // Resolve a page item by suffix without knowing the page number. When
    // apex.env.APP_PAGE_ID is known, use ONLY that prefix: dialog regions from
    // other pages render inline with their own prefixes (e.g. the P80 action
    // editor inside the P45 line page, where P80_VARIABLE_NAME is the
    // *action's* var), and a loose scan would adopt their items. The scan is
    // the fallback for pages where APP_PAGE_ID is unavailable.
    function apexItemBySuffix(suffix) {
        const pageId = pageContextWindow.apex?.env?.APP_PAGE_ID;
        if (pageId) return readApexItem(`P${pageId}_${suffix}`);
        const exact = new RegExp(`^P\\d+_${suffix}$`);
        for (const element of document.querySelectorAll(`[id$="_${suffix}"]`)) {
            if (exact.test(element.id)) {
                const value = readApexItem(element.id);
                if (value) return value;
            }
        }
        return '';
    }

    function getApexCommerceContext() {
        return {
            processId: apexItemBySuffix('PROCESS_ID') || readApexItem('PROCESSID'),
            documentId: apexItemBySuffix('DOCUMENT_ID') || apexItemBySuffix('ID'),
            processVar: apexItemBySuffix('CURRENT_PROCESS_VARIABLE_NAME') || apexItemBySuffix('PROCESS_VARIABLE_NAME'),
            documentVar: apexItemBySuffix('VARIABLE_NAME')
        };
    }

    /***************************
     * Attribute/action "open in new tab" links — on the Manage Transaction
     * (quote-detail-transaction) and Manage Transaction Line pages, the
     * Attributes and Actions tab rows open in-page. Each row's NAME anchor
     * carries the entity id (data-id; the row-actions menu button has
     * "<id>,<var>" as fallback), and the detail pages are addressable with
     * plain params (no checksum): ?processid=&documentid=&cm_attribute_id= /
     * cm_action_id=&session=. The session param MUST be the current page's
     * own (see Sessions & checksums in LESSONS.md). Prepends a ↗ link ahead
     * of the name.
     ***************************/
    if (tmFeatureEnabled('row-open-links')) (function setupTransactionRowOpenLinks() {
        const pageWindow = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
        const PAGE_PATTERN = /\/quote-detail-transaction(-line)?$/;
        // The name span is block-level, so an inline icon would wrap onto its
        // own line right above the name — float a clearly separated chip
        // beside it instead (same visual language as .tm-varcopy).
        GM_addStyle(`
            .tm-row-open {
                float: left;
                margin: 1px 12px 0 0;
                padding: 0 6px;
                border: 1px solid #8b95d6;
                border-radius: 4px;
                color: #8b95d6;
                text-decoration: none;
                font-weight: 700;
                line-height: 1.5;
            }
            .tm-row-open:hover {
                color: #5b68c0;
                border-color: #5b68c0;
                background: rgba(139, 149, 214, 0.12);
                text-decoration: none;
            }
        `);
        const GRIDS = [
            ['#attributesGrid', 'cm_attribute_id'],
            ['#actionsGrid', 'cm_action_id']
        ];
        const diagnosed = new Set();

        function getContext() {
            const params = new URLSearchParams(pageWindow.location.search);
            const apexContext = getApexCommerceContext();
            return {
                processid: params.get('processid') || apexContext.processId,
                documentid: params.get('documentid') || apexContext.documentId,
                session: params.get('session'),
                debug: params.get('debug')
            };
        }

        function rowEntityId(cell) {
            const anchorId = cell.querySelector('a[data-id]')?.dataset.id;
            if (anchorId) return anchorId;
            return cell.closest('tr')?.querySelector('button[data-id]')?.dataset.id?.split(',')[0] || '';
        }

        function ensureRowLinks() {
            if (!PAGE_PATTERN.test(pageWindow.location.pathname)) return;
            const context = getContext();
            if (!context.processid || !context.documentid || !context.session) {
                if (!diagnosed.has('context') && document.querySelector(GRIDS[0][0] + ', ' + GRIDS[1][0])) {
                    diagnosed.add('context');
                    console.warn('[tm-rowlinks] missing context — no open links will be added', context);
                }
                return;
            }
            GRIDS.forEach(([region, idParam]) => {
                // Column headers differ per grid: NAME on attributes,
                // ACTION_NAME on actions.
                document.querySelectorAll(`${region} td[headers="NAME"], ${region} td[headers="ACTION_NAME"]`).forEach(cell => {
                    if (cell.querySelector('.tm-row-open')) return;
                    const entityId = rowEntityId(cell);
                    if (!/^\d+$/.test(entityId)) return;
                    const url = new URL(pageWindow.location.origin + pageWindow.location.pathname);
                    url.searchParams.set('processid', context.processid);
                    url.searchParams.set('documentid', context.documentid);
                    url.searchParams.set(idParam, entityId);
                    if (context.debug) url.searchParams.set('debug', context.debug);
                    url.searchParams.set('session', context.session);
                    const link = document.createElement('a');
                    link.className = 'tm-row-open';
                    link.href = url.toString();
                    link.target = '_blank';
                    link.rel = 'noopener';
                    link.textContent = '↗';
                    link.title = 'Open in new tab';
                    // The grid opens rows in-page on click — keep that behavior
                    // off our link.
                    link.addEventListener('click', event => event.stopPropagation());
                    cell.prepend(link);
                });
                // One-shot diagnostics: grid rendered rows but nothing was linkable
                if (!diagnosed.has(region)) {
                    const grid = document.querySelector(region);
                    const rows = grid?.querySelectorAll('tbody tr');
                    if (grid && rows?.length && !grid.querySelector('.tm-row-open')) {
                        diagnosed.add(region);
                        const firstRow = rows[0];
                        console.warn(`[tm-rowlinks] ${region} has rows but no open links were added`, {
                            rowCount: rows.length,
                            cellHeaders: [...(firstRow.cells || [])].map(cellEl => cellEl.getAttribute('headers')),
                            dataIdCarriers: [...firstRow.querySelectorAll('[data-id]')].map(el => `${el.tagName}#${el.id || ''} data-id=${el.dataset.id}`),
                            firstRowSample: firstRow.innerHTML.slice(0, 500)
                        });
                    }
                }
            });
        }

        const observer = new MutationObserver(ensureRowLinks);
        const start = () => {
            observer.observe(document.body, { childList: true, subtree: true });
            ensureRowLinks();
        };
        if (document.body) start();
        else document.addEventListener('DOMContentLoaded', start, { once: true });
    })();

    /***************************
     * APEX report "Show all" — paginated admin reports (e.g. Manage Transaction
     * Line attributes) fetch 30 rows at a time via an AJAX POST whose paging
     * window travels as plain form fields. Clicking our button triggers the
     * report's own Next action while an XHR hook widens that window to cover
     * every row, so APEX renders/swaps the full set itself.
     ***************************/
    if (tmFeatureEnabled('show-all-rows')) (function setupReportShowAll() {
        const pageWindow = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
        let widenNextPaginate = false;

        const originalSend = pageWindow.XMLHttpRequest.prototype.send;
        pageWindow.XMLHttpRequest.prototype.send = function (body) {
            if (widenNextPaginate && typeof body === 'string' && body.includes('p_widget_action=paginate')) {
                widenNextPaginate = false;
                body = body
                    .replace(/p_pg_min_row=\d+/, 'p_pg_min_row=1')
                    .replace(/p_pg_max_rows=\d+/, 'p_pg_max_rows=10000');
            }
            return originalSend.call(this, body);
        };

        function ensureShowAllButtons() {
            document.querySelectorAll('.rw-ReportPagination').forEach(pagination => {
                if (pagination.querySelector('.tm-show-all-rows')) return;
                const counter = pagination.querySelector('.rw-ReportPagination-text');
                const nextLink = pagination.querySelector('a[href*="action$paginate"]');
                if (!counter || !nextLink) return;
                // "row(s) 1 - 30 of 178" — skip when everything is already shown
                const match = /(\d+)\s*-\s*(\d+) of (\d+)/.exec(counter.textContent);
                if (match && Number(match[2]) - Number(match[1]) + 1 >= Number(match[3])) return;

                const button = document.createElement('button');
                button.type = 'button';
                button.className = 'tm-show-all-rows rw-Button rw-Button--sm rw-Button--borderless';
                button.textContent = match ? `Show all ${match[3]}` : 'Show all';
                button.style.cssText = 'margin-left:8px;cursor:pointer;';
                button.addEventListener('click', () => {
                    widenNextPaginate = true;
                    nextLink.click();
                });
                counter.after(button);
            });
        }

        const observer = new MutationObserver(ensureShowAllButtons);
        const startObserver = () => {
            observer.observe(document.body, { childList: true, subtree: true });
            ensureShowAllButtons();
        };
        if (document.body) startObserver();
        else document.addEventListener('DOMContentLoaded', startObserver, { once: true });
    })();

    /***************************
     * Global Search on BML — collapsible results. search_script.jsp renders
     * each hit as its own bordered table: tr.view-header ("Script #N … title")
     * followed by the script body row (<pre> inside tr.bgcolor-list-*). With
     * hundreds of hits the page is unscannable — add per-script
     * Expand | Collapse links in each header plus a global
     * Expand All | Collapse All bar, starting collapsed.
     ***************************/
    if (tmFeatureEnabled('search-collapse')) (function setupGlobalSearchCollapse() {
        if (!window.location.pathname.includes('/admin/scripts/search_script.jsp')) return;

        function init() {
            const headers = [...document.querySelectorAll('tr.view-header > td.view-header')]
                .filter(td => /^\s*Script #\d+/.test(td.textContent));
            if (!headers.length) return;

            const makeLink = (text, onClick) => {
                const link = document.createElement('a');
                link.href = '#';
                link.textContent = text;
                link.style.cssText = 'font-weight:700;cursor:pointer;';
                link.addEventListener('click', event => {
                    event.preventDefault();
                    onClick();
                });
                return link;
            };

            const entries = headers.map(td => {
                const bodyRow = td.closest('tr')?.nextElementSibling;
                const setOpen = open => { if (bodyRow) bodyRow.style.display = open ? '' : 'none'; };
                td.append(' | ', makeLink('Expand', () => setOpen(true)), ' | ', makeLink('Collapse', () => setOpen(false)));
                return setOpen;
            });
            const setAll = open => entries.forEach(setOpen => setOpen(open));

            // Global bar above the first result table
            const bar = document.createElement('div');
            bar.style.cssText = 'padding:4px 8px;background:#cdd8a8;font-weight:700;font-size:15px;';
            bar.append(makeLink('Expand All', () => setAll(true)), ' | ', makeLink('Collapse All', () => setAll(false)));
            headers[0].closest('table')?.before(bar);

            setAll(false);
        }

        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
        else init();
    })();

    /***************************
     * Session expiry guard — no background traffic. Watches the page's own
     * fetch/XHR responses for the telltale bounce to IDCS/SSO login (an expired
     * session 200s after redirecting there, so failures are otherwise silent)
     * and raises a banner offering re-auth in a new tab. Re-authenticating in
     * another tab restores the cookies for this origin, so the original tab
     * keeps its unsaved work and the failed action can simply be retried.
     ***************************/
    if (tmFeatureEnabled('session-tools')) (function setupSessionExpiryGuard() {
        const pageWindow = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
        const ENABLED_KEY = 'expiryGuardEnabled';
        // Default OFF: at least one false positive has been observed and the
        // detection isn't trustworthy yet. Opt in via the Tampermonkey menu;
        // detections are always console-logged so true vs false positives can
        // be studied without UI noise.
        let enabled = GM_getValue(ENABLED_KEY, false);
        let menuId = null;

        function registerMenu() {
            if (menuId !== null) GM_unregisterMenuCommand(menuId);
            menuId = GM_registerMenuCommand(`Session expiry guard: ${enabled ? 'ON' : 'OFF'} (toggle)`, () => {
                enabled = !enabled;
                GM_setValue(ENABLED_KEY, enabled);
                if (!enabled) document.getElementById('tm-session-expired-banner')?.remove();
                registerMenu();
            });
        }
        registerMenu();

        // The /cpq (legacy JSP) session authenticates the CPQ REST APIs that
        // APEX dialogs call — and it expires independently of the APEX session,
        // so an admin page can look healthy while its dialogs are doomed.
        // Probe it cheaply with a 1-row errorLog request: redirect:"manual"
        // means an expired session shows up as an opaque redirect (to SSO)
        // instead of silently following into login HTML.
        async function probeCpqSession() {
            try {
                const response = await fetch('/cpq/rest/v19/errorLog?limit=1', {
                    credentials: 'same-origin',
                    cache: 'no-store',
                    redirect: 'manual',
                    headers: { Accept: 'application/json' }
                });
                if (response.type === 'opaqueredirect' || response.status === 401 || response.status === 403) return false;
                return response.ok;
            } catch {
                return false;
            }
        }

        GM_registerMenuCommand('Check CPQ REST session now', async () => {
            const alive = await probeCpqSession();
            console.info('[tm-session] manual probe:', alive ? 'CPQ REST session OK' : 'CPQ REST session EXPIRED');
            if (alive) {
                const toast = document.createElement('div');
                toast.textContent = '✓ CPQ REST session is alive';
                toast.style.cssText = 'position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:2147483647;'
                    + 'padding:8px 16px;background:#2e7d32;color:#fff;border-radius:6px;font:14px system-ui,sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.35);';
                document.body.append(toast);
                setTimeout(() => toast.remove(), 2500);
            } else {
                showBanner(true, 'CPQ REST session has expired — dialogs making REST calls will fail. Re-authenticate in a new tab, then retry here.');
            }
        });

        // Prediction: when the guard is enabled, probe once on APEX admin pages
        // shortly after load, so the banner appears BEFORE a dialog fails.
        if (window.location.pathname.startsWith('/ords')) {
            setTimeout(async () => {
                if (!enabled) return;
                if (!(await probeCpqSession())) {
                    console.warn('[tm-session] predictive probe: CPQ REST session expired while this APEX page is alive');
                    showBanner(true, 'Heads up: the CPQ REST session behind this page\'s dialogs has expired. Re-authenticate in a new tab before opening dialogs.');
                }
            }, 3000);
        }

        // A same-origin request should never end up cross-origin — when it does,
        // it was an auth redirect (IDCS lives on its own host). Same-origin login
        // paths are a secondary signal.
        function looksLikeLoginBounce(finalUrl) {
            if (!finalUrl) return false;
            try {
                const url = new URL(finalUrl, pageWindow.location.href);
                if (url.origin !== pageWindow.location.origin) return /idcs|identity|oam|sso|login/i.test(url.host + url.pathname);
                return /\/sso\/|login\.jsp/i.test(url.pathname);
            } catch {
                return false;
            }
        }

        function isSameOriginRequest(input) {
            try {
                const requestUrl = input instanceof pageWindow.Request ? input.url : String(input);
                return new URL(requestUrl, pageWindow.location.href).origin === pageWindow.location.origin;
            } catch {
                return false;
            }
        }

        function showBanner(force = false, message) {
            if ((!enabled && !force) || document.getElementById('tm-session-expired-banner') || !document.body) return;
            const banner = document.createElement('div');
            banner.id = 'tm-session-expired-banner';
            banner.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:2147483647;display:flex;gap:12px;align-items:center;justify-content:center;padding:10px 16px;background:#b00020;color:#fff;font:14px/1.4 system-ui,sans-serif;box-shadow:0 2px 6px rgba(0,0,0,.35);';
            const text = document.createElement('span');
            text.textContent = message || 'CPQ session expired — requests are bouncing to login. Re-authenticate in a new tab, then retry your last action here; this page and any unsaved work stay untouched.';
            const buttonStyle = 'cursor:pointer;border:1px solid #fff;border-radius:4px;padding:4px 12px;font:inherit;background:#fff;color:#b00020;';
            const reauth = document.createElement('button');
            reauth.type = 'button';
            reauth.textContent = 'Re-authenticate in new tab';
            reauth.style.cssText = buttonStyle;
            // Target a /cpq page: it routes through SSO and restores the legacy
            // JSP session that the CPQ REST APIs (dialog calls) authenticate
            // against — the APEX session is separate and often still alive.
            reauth.addEventListener('click', () => pageWindow.open(pageWindow.location.origin + '/cpq/commerce/display_company_profile.jsp?_bm_trail_refresh_=true', '_blank'));
            const dismiss = document.createElement('button');
            dismiss.type = 'button';
            dismiss.textContent = 'Dismiss';
            dismiss.style.cssText = buttonStyle + 'background:transparent;color:#fff;';
            dismiss.addEventListener('click', () => banner.remove());
            banner.append(text, reauth, dismiss);
            document.body.append(banner);
        }

        function inspectResponse(finalUrl, status) {
            if (status === 401 || looksLikeLoginBounce(finalUrl)) {
                // Always log, even when the banner is disabled — this is the
                // data needed to separate real expiries from false positives.
                console.warn('[tm-session] possible session expiry detected', { finalUrl, status, bannerEnabled: enabled });
                showBanner();
            } else if (status > 0 && status < 400) {
                // A later same-origin success means the session is live again
                document.getElementById('tm-session-expired-banner')?.remove();
            }
        }

        const originalFetch = pageWindow.fetch;
        pageWindow.fetch = function (...args) {
            const result = originalFetch.apply(this, args);
            try {
                if (isSameOriginRequest(args[0])) {
                    result.then(response => inspectResponse(response.url, response.status), () => {});
                }
            } catch { /* never interfere with the page's own request handling */ }
            return result;
        };

        const xhrProto = pageWindow.XMLHttpRequest.prototype;
        const originalOpen = xhrProto.open;
        xhrProto.open = function (method, url, ...rest) {
            try {
                this._tmSameOrigin = isSameOriginRequest(url);
                if (this._tmSameOrigin && !this._tmExpiryHooked) {
                    this._tmExpiryHooked = true;
                    this.addEventListener('loadend', () => {
                        if (this._tmSameOrigin) inspectResponse(this.responseURL, this.status);
                    });
                }
            } catch { /* never interfere with the page's own request handling */ }
            return originalOpen.call(this, method, url, ...rest);
        };
    })();

    /***************************
     * Commerce process/document variable-name harvest — legacy BML editor
     * pages (edit_rule_inputs.jsp etc.) only carry numeric process_id /
     * document_id, but the "Copy for VSCode" path in bml-editor.user.js needs
     * the variable names. Sources, best first: (1) grid row anchors that carry
     * data-id + data-varname + data-table-name (attributes/actions grids on
     * the transaction pages — no auth needed, unlike the CPQ APIs BigTools
     * used); (2) page items via the page-agnostic context helpers; (3) admin
     * pages rendering process_id/document_id/action_id links inside table
     * rows with a "Variable Name" column. All land in shared localStorage
     * tmCommerceVars ("p:/d:/a:/attr:<id>").
     * admin-quick-links.user.js also writes process entries here.
     ***************************/
    if (tmFeatureEnabled('bml-vscode')) (function setupCommerceVarHarvest() {

        function putVar(stored, kind, id, varName) {
            if (!id || !varName || !TM_VAR_NAME_PATTERN.test(varName)) return false;
            const key = `${kind}:${id}`;
            if (stored[key]?.v === varName) return false;
            stored[key] = { v: varName, t: Date.now() };
            return true;
        }

        function harvestApexItems(stored) {
            const context = getApexCommerceContext();
            let changed = putVar(stored, 'p', context.processId, context.processVar);
            changed = putVar(stored, 'd', context.documentId, context.documentVar) || changed;
            return changed;
        }

        // Grid rows pair entity id and variable name directly on the NAME
        // anchor. Attribute rows carry data-varname + data-table-name
        // (bm_cm_attribute / bm_cm_array_attr_set ...); action rows carry
        // data-action-var-name (+ data-doc-id) instead.
        function harvestGridRowData(stored) {
            let changed = false;
            document.querySelectorAll('a[data-id][data-varname][data-table-name]').forEach(anchor => {
                const kind = /action/i.test(anchor.dataset.tableName) ? 'a' : 'attr';
                changed = putVar(stored, kind, anchor.dataset.id, anchor.dataset.varname) || changed;
            });
            document.querySelectorAll('a[data-id][data-action-var-name]').forEach(anchor => {
                changed = putVar(stored, 'a', anchor.dataset.id, anchor.dataset.actionVarName) || changed;
            });
            return changed;
        }

        function harvest() {
            const links = document.querySelectorAll('a[href*="process_id="], a[href*="document_id="], a[href*="action_id="], a[href*="p66_id="]');
            const stored = readCommerceVars();
            let changed = harvestApexItems(stored);
            changed = harvestGridRowData(stored) || changed;

            // The variable-name cell is found via the table's own header row, so
            // this works on legacy JSP tables and APEX reports alike.
            function varNameCellIndex(table) {
                const headers = table.querySelectorAll('tr th, tr:first-child td');
                for (let i = 0; i < headers.length; i++) {
                    if (/variable\s*name/i.test(headers[i].textContent)) return i;
                }
                return -1;
            }

            links.forEach(link => {
                const row = link.closest('tr');
                const table = row?.closest('table');
                if (!row || !table) return;
                const index = varNameCellIndex(table);
                if (index < 0) return;
                const varName = row.cells?.[index]?.textContent.trim();
                if (!varName) return;
                // Commerce rule rows (transaction/-line Rules tab) link via
                // createrule?p66_id=<ruleId>; store the rule type (Hiding /
                // Constraint / Validation) alongside the var name.
                const ruleId = /createrule\?[^"']*p66_id=(\d+)/.exec(link.href)?.[1];
                if (ruleId) {
                    const ruleType = row.querySelector('td[headers="RULE_TYPE"]')?.textContent.trim() || '';
                    const key = `r:${ruleId}`;
                    if (putVar(stored, 'r', ruleId, varName) || stored[key]?.rt !== ruleType) {
                        stored[key] = { ...stored[key], v: varName, rt: ruleType, t: Date.now() };
                        changed = true;
                    }
                    return;
                }
                // A row's link carries its ancestors' ids too (an action links
                // with action_id + document_id + process_id) — key by the most
                // specific id, which is what the row is "about".
                const actionId = /action_id=(\d+)/.exec(link.href)?.[1];
                const docId = /document_id=(\d+)/.exec(link.href)?.[1];
                const processId = /process_id=(\d+)/.exec(link.href)?.[1];
                changed = (actionId
                    ? putVar(stored, 'a', actionId, varName)
                    : docId
                        ? putVar(stored, 'd', docId, varName)
                        : putVar(stored, 'p', processId, varName)) || changed;
            });
            if (changed) localStorage.setItem(TM_COMMERCE_VARS_KEY, JSON.stringify(stored));
        }
        const observer = new MutationObserver(harvest);
        const start = () => {
            observer.observe(document.body, { childList: true, subtree: true });
            harvest();
        };
        if (document.body) start();
        else document.addEventListener('DOMContentLoaded', start, { once: true });
    })();

    /***************************
     * "View Function" click stash — the advanced-function buttons on the APEX
     * action editor (a dialog with its own page prefix, e.g.
     * p80AdvancedModifyBeforeFormulasBtn) are plain buttons whose navigation
     * happens inside APEX dynamic actions, so there is no URL to augment.
     * Capture the context at click time (the button id carries the page
     * number → P<n>_VARIABLE_NAME is the action's var; the id/class names the
     * hook) into localStorage; bml-editor.user.js consumes it when the legacy
     * editor loads moments later. Self-contained (no top-level helpers): it
     * also runs inside dialog iframes, where process/document context is read
     * from the hosting top window.
     ***************************/
    function installViewFunctionContextStash() {
        const frameWindow = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
        const inFrame = window.self !== window.top;

        function readItem(win, name) {
            try { return win.apex?.item?.(name)?.getValue?.() || ''; } catch { return ''; }
        }

        function itemBySuffix(win, suffix) {
            try {
                const pageId = win.apex?.env?.APP_PAGE_ID;
                return pageId ? readItem(win, `P${pageId}_${suffix}`) : '';
            } catch { return ''; }
        }

        document.addEventListener('click', event => {
            // composedPath pierces shadow DOM (JET wraps some buttons), and the
            // label can live on the title, text, aria-label, or data-otel-label.
            const origin = event.composedPath?.()[0] ?? event.target;
            const button = origin.closest?.('button, a, [role="button"], oj-button');
            if (!button) return;
            const label = `${button.title || ''} ${button.textContent || ''} `
                + `${button.getAttribute?.('aria-label') || ''} ${button.dataset?.otelLabel || ''}`;
            if (!/function/i.test(label)) return;
            if (!/view function|define function|definefunction|definethenfunction/i.test(label.replace(/\s+/g, ' '))) {
                // Near-miss: a control mentioning "function" that we didn't
                // recognize — log it so new button variants are identifiable.
                console.debug('[tm-vscode] unrecognized function control clicked', { id: button.id, label: label.trim().slice(0, 100) });
                return;
            }
            const pageNum = /^p(\d+)/i.exec(button.id)?.[1]
                || frameWindow.apex?.env?.APP_PAGE_ID;
            const varName = (pageNum && readItem(frameWindow, `P${pageNum}_VARIABLE_NAME`))
                || itemBySuffix(frameWindow, 'VARIABLE_NAME');
            if (!varName) {
                console.warn('[tm-vscode] View/Define Function clicked but no variable name found',
                    { buttonId: button.id, pageNum, inFrame, appPageId: frameWindow.apex?.env?.APP_PAGE_ID });
                return;
            }
            const marker = `${button.id} ${button.className} ${button.dataset.otelLabel || ''}`;
            const hook = /before/i.test(marker) ? 'beforeFormulas'
                : /after/i.test(marker) ? 'afterFormulas'
                    : /validat/i.test(marker) ? 'validation'
                        : /thenfunction|action/i.test(marker) ? 'action'
                            : /definefunction|condition/i.test(marker) ? 'condition' : '';
            // Commerce rule editors (page 66) expose the rule type as a SELECT
            // (P66_RULE_TYPE_1: 1=Constraint, 2=Access, 3=Validation,
            // 9=Filter); prefer the selected option's text, mapping bare codes.
            let ruleType = '';
            if (pageNum) {
                const typeSelect = frameWindow.document.getElementById(`P${pageNum}_RULE_TYPE_1`);
                ruleType = typeSelect?.selectedOptions?.[0]?.textContent.split(':')[0].trim()
                    || readItem(frameWindow, `P${pageNum}_RULE_TYPE_1`)
                    || readItem(frameWindow, `P${pageNum}_RULE_TYPE`)
                    || '';
                if (/^\d+$/.test(ruleType)) {
                    ruleType = { 1: 'Constraint', 2: 'Access', 3: 'Validation', 9: 'Filter' }[ruleType] || ruleType;
                }
            }
            // Process/document context lives on the hosting page, not the dialog
            let hostWindow = frameWindow;
            try {
                if (inFrame && frameWindow.top) hostWindow = frameWindow.top;
            } catch { /* cross-origin top — keep the frame */ }
            const processVar = itemBySuffix(hostWindow, 'CURRENT_PROCESS_VARIABLE_NAME')
                || itemBySuffix(hostWindow, 'PROCESS_VARIABLE_NAME');
            const documentVar = itemBySuffix(hostWindow, 'VARIABLE_NAME');
            const stash = { varName, hook, ruleType, processVar, documentVar, ts: Date.now() };
            localStorage.setItem('tmLegacyBmlPending', JSON.stringify(stash));
            console.info('[tm-vscode] View Function context stashed', { ...stash, inFrame });
        }, true);
    }

    /***************************
     * Rule access bulk add — commerce rule editors (createrule / edit rule,
     * JET pages) only add affected attributes one at a time through a drawer
     * dialog (APEX page 69 "Create Rule Access": P69_ATTRIBUTE text field over
     * a #search-tree-container picker, P69_ACCESS_OPERATOR hidden/read-only
     * radios, CREATE button). Workaround: queue a pasted list of variable
     * names in localStorage; the parent clicks #addAccess, the processor
     * inside the drawer iframe searches/selects the attribute, sets the
     * operator, clicks CREATE, and the parent reopens the drawer until the
     * queue drains.
     ***************************/
    // NOTE: these are function declarations with inline literals (no top-level
    // consts) because the frame branch returns before top-level statements run,
    // and the processor must work inside the drawer iframe.
    function readRuleAccessQueue() {
        try {
            const queue = JSON.parse(localStorage.getItem('tmRuleAccessQueue') || 'null');
            if (!queue?.names?.length || Date.now() - (queue.ts || 0) > 10 * 60 * 1000) return null;
            return queue;
        } catch {
            return null;
        }
    }

    function writeRuleAccessQueue(queue) {
        if (queue?.names?.length) localStorage.setItem('tmRuleAccessQueue', JSON.stringify(queue));
        else localStorage.removeItem('tmRuleAccessQueue');
    }

    // Runs in the drawer iframe (and harmlessly on top windows — it bails
    // unless the page-69 items are present AND a queue is waiting).
    function installRuleAccessQueueProcessor() {
        const framePageWindow = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;

        function waitFor(probe, timeout = 8000, every = 250) {
            return new Promise((resolve, reject) => {
                const startedAt = Date.now();
                const timer = setInterval(() => {
                    const result = probe();
                    if (result) {
                        clearInterval(timer);
                        resolve(result);
                    } else if (Date.now() - startedAt > timeout) {
                        clearInterval(timer);
                        reject(new Error('timed out'));
                    }
                }, every);
            });
        }

        // In-dialog banner; optionally with a skip button (skipping cancels
        // this dialog — the parent pump then continues with the next name).
        function showDialogNotice(text, onSkip, skipLabel, isError = false) {
            document.getElementById('tm-rule-access-notice')?.remove();
            const notice = document.createElement('div');
            notice.id = 'tm-rule-access-notice';
            // Errors (needs-your-attention pauses) are loud red; the routine
            // "processing…" banner stays amber.
            const bg = isError ? '#b00020' : '#b7791f';
            notice.style.cssText = `position:sticky;top:0;z-index:9999;padding:${isError ? '12px 14px' : '8px 12px'};background:${bg};color:#fff;`
                + `font:${isError ? '700 14px' : '13px'}/1.4 system-ui,sans-serif;border-radius:0 0 6px 6px;${isError ? 'box-shadow:0 3px 10px rgba(0,0,0,.4);' : ''}`;
            notice.textContent = text;
            if (onSkip) {
                const skip = document.createElement('button');
                skip.type = 'button';
                skip.textContent = skipLabel || 'Skip';
                skip.style.cssText = `margin-left:10px;padding:2px 12px;border:none;border-radius:4px;background:#fff;color:${bg};font:inherit;font-weight:700;cursor:pointer;`;
                skip.addEventListener('click', onSkip);
                notice.append(skip);
            }
            document.body.prepend(notice);
        }

        function cancelDialog() {
            document.querySelector('button[data-otel-label="CANCEL"]')?.click();
        }

        async function processNext() {
            if (!document.getElementById('P69_ATTRIBUTE')) return;
            const queue = readRuleAccessQueue();
            if (!queue) return;
            const name = queue.names[0];
            const log = (...args) => console.info('[tm-rule-access]', ...args);
            // Whatever happens below, consume the name so the queue can never
            // loop on the same entry; manual fallback keeps this dialog open.
            const consume = () => {
                queue.names.shift();
                writeRuleAccessQueue(queue);
            };
            // User-requested skip: consume the name and cancel this dialog —
            // the parent reopens the drawer for the next name automatically.
            let skipRequested = false;
            const skipNow = () => {
                consume();
                console.info('[tm-rule-access] skipped', name, '— continuing with', readRuleAccessQueue()?.names?.[0] ?? '(done)');
                cancelDialog();
            };
            showDialogNotice(`⇪ Bulk add: processing "${name}"… (${queue.names.length - 1} more after this)`,
                () => { skipRequested = true; }, 'Skip this attribute');
            try {
                const input = document.getElementById('P69_ATTRIBUTE');
                // Full pointer/focus sequence — the page wires popup/treeView
                // setup to real interaction, not just .focus()
                ['pointerdown', 'mousedown', 'mouseup', 'click'].forEach(type =>
                    input.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true })));
                input.focus();
                input.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
                input.value = name;
                ['keydown', 'input', 'keyup'].forEach(type => input.dispatchEvent(
                    type === 'input' ? new Event('input', { bubbles: true }) : new KeyboardEvent(type, { bubbles: true, key: name.slice(-1) })
                ));
                // Also drive APEX's own plumbing in case the page listens there
                try { framePageWindow.apex?.item?.('P69_ATTRIBUTE')?.setValue?.(name, null, true); } catch { /* best effort */ }
                try { framePageWindow.apex?.jQuery?.('#P69_ATTRIBUTE').trigger('keyup'); } catch { /* best effort */ }
                // The page filters on Enter, but its handler needs the lazy
                // treeView widget ("cannot call methods on treeView prior to
                // initialization") — so press Enter repeatedly until results
                // appear instead of once up front.
                const pressEnter = () => ['keydown', 'keypress', 'keyup'].forEach(type => {
                    const enter = new KeyboardEvent(type, { bubbles: true, cancelable: true, key: 'Enter', code: 'Enter' });
                    Object.defineProperty(enter, 'keyCode', { get: () => 13 });
                    Object.defineProperty(enter, 'which', { get: () => 13 });
                    input.dispatchEvent(enter);
                });
                log('searching for', name);
                // Results render in the #cmRuleTreeContainer popup ("Hierarchy
                // Tree Container", an APEX treeView) — NOT in
                // #search-tree-container, which only holds the clear button.
                // Tree labels may wrap icons/spans, so match on any element
                // whose text contains the name; array children share the array's
                // suffix, so several nodes can match — only auto-click when the
                // choice is unambiguous (an exact-text node, or a single match).
                // IMPORTANT: the tree displays attribute *display names*, not
                // variable names — the var name can't be matched against node
                // text. The page's own filter (driven by the var name we typed)
                // does the identification; we just read what's left: the leaf
                // nodes of the filtered tree. Exactly one leaf → that's the
                // attribute. Several (arrays share the search term) → ask the
                // user. A title attribute carrying the var name is used as a
                // tiebreaker when present.
                const getLeaves = () => {
                    // Verified markup: #cmRuleTreeContainer > #cmRuleTree >
                    // #cmRuleTree_tree.a-TreeView with li.a-TreeView-node rows;
                    // leaves are explicitly li.a-TreeView-node--leaf. NOTE:
                    // role=treeitem sits on the label SPAN inside every node
                    // (folders and leaves alike), so it must not be used to
                    // disqualify leaves. Folder ancestors (Transaction Line >
                    // Attributes) are non-leaf nodes and don't count.
                    const roots = ['#cmRuleTreeContainer', '#cmRuleTree', '#search-tree-container']
                        .map(selector => document.querySelector(selector)).filter(Boolean);
                    roots.push(...document.querySelectorAll('.a-TreeView'));
                    for (const root of roots) {
                        let leaves = [...root.querySelectorAll('li.a-TreeView-node--leaf')];
                        if (!leaves.length) {
                            leaves = [...root.querySelectorAll('li')].filter(item => !item.querySelector('li'));
                        }
                        if (leaves.length) return leaves;
                    }
                    return [];
                };
                const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
                // Press Enter on EVERY tick (a press can be eaten while the
                // treeView initializes, leaving the full unfiltered hierarchy
                // rendered — which must not be mistaken for ambiguity). Accept
                // the leaf set only when its signature (count + texts) is
                // identical across two consecutive ticks, i.e. stable across a
                // fresh Enter — proof the filter is applied and idempotent.
                let leaves = [];
                let previousSignature = '';
                let stableTicks = 0;
                const deadline = Date.now() + 15000;
                while (Date.now() < deadline) {
                    pressEnter();
                    await sleep(400);
                    if (skipRequested) {
                        skipNow();
                        return;
                    }
                    const current = getLeaves();
                    const signature = `${current.length}|${current.map(leaf => leaf.textContent.trim()).join('¦').slice(0, 400)}`;
                    if (current.length && signature === previousSignature && ++stableTicks >= 2) {
                        leaves = current;
                        break;
                    }
                    if (signature !== previousSignature) stableTicks = 0;
                    previousSignature = signature;
                }
                if (!leaves.length) {
                    const container = document.getElementById('search-tree-container') || document.getElementById('cmRuleTreeContainer');
                    console.warn('[tm-rule-access] filtered tree never rendered for', name, {
                        containerId: container?.id ?? '(none)',
                        childCount: container?.querySelectorAll('*').length ?? 0,
                        sample: container?.innerHTML.slice(0, 800) ?? '(none)'
                    });
                    consume();
                    showDialogNotice(`⇪ Bulk add: no match found for "${name}" — add it manually (or Cancel), then the next attribute continues automatically.`, cancelDialog, 'Skip (cancel)', true);
                    return;
                }
                const lower = name.toLowerCase();
                const titled = leaves.find(leaf => [leaf, ...leaf.querySelectorAll('[title]')]
                    .some(el => (el.getAttribute?.('title') || '').toLowerCase() === lower));
                const pick = titled || (leaves.length === 1 ? leaves[0] : null);
                if (!pick) {
                    consume();
                    // A big leaf set means the filter never applied at all —
                    // different instruction than a genuine multi-match. The
                    // name is already consumed, so skipping just cancels.
                    if (leaves.length > 12) {
                        showDialogNotice(`⇪ Bulk add: the filter did not apply for "${name}" — press Enter in the search field, pick the attribute, then Create; the next attribute continues automatically.`, cancelDialog, 'Skip (cancel)', true);
                        log('filter never applied for', name, `(${leaves.length} leaves rendered)`);
                    } else {
                        showDialogNotice(`⇪ Bulk add: ${leaves.length} matches for "${name}" — click the correct one and press Create; the next attribute continues automatically.`, cancelDialog, 'Skip (cancel)', true);
                        log('ambiguous leaves for', name, leaves.map(leaf => leaf.textContent.trim().slice(0, 60)).slice(0, 12));
                    }
                    return;
                }
                if (skipRequested) {
                    skipNow();
                    return;
                }
                const node = pick.querySelector('.a-TreeView-content, .a-TreeView-label, a, span') || pick;
                ['mousedown', 'mouseup', 'click'].forEach(type =>
                    node.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true })));
                log('selected node:', node.textContent.trim());
                // Radios carry data-display "Hide" / "Read-Only" (values 15/21)
                const wantOperator = queue.operator === 'readonly' ? /read/i : /^hide/i;
                const radios = [...document.querySelectorAll('input[name="P69_ACCESS_OPERATOR"], input[id^="P69_ACCESS_OPERATOR_"]')];
                const radio = radios.find(candidate => wantOperator.test(candidate.dataset.display || '')
                    || wantOperator.test(document.querySelector(`label[for="${candidate.id}"]`)?.textContent || ''));
                if (radio && !radio.checked) radio.click();
                consume();
                await new Promise(resolve => setTimeout(resolve, 250));
                if (skipRequested) {
                    console.info('[tm-rule-access] skipped', name, 'before Create');
                    cancelDialog();
                    return;
                }
                const createButton = await waitFor(() => document.querySelector('button[data-otel-label="CREATE"]'), 3000);
                createButton.click();
                log(`created access for ${name}; ${queue.names.length} remaining`);
            } catch (error) {
                console.warn(`[tm-rule-access] automation stopped on "${name}": ${error.message}.`,
                    'Finish this one manually — remaining queue:', readRuleAccessQueue()?.names);
            }
        }

        // JET needs a beat to initialize the drawer contents
        const start = () => setTimeout(processNext, 900);
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
        else start();
    }

    // Parent side: "⇪ Add from list" next to the rule editor's Add Access
    // button. Stores the queue and keeps reopening the drawer until done.
    if (tmFeatureEnabled('rule-bulk-add')) (function setupRuleAccessBulkAdd() {
        let pumpTimer = null;
        let lastOpenClick = 0;
        let statusEl = null;

        function drawerOpen() {
            return [...document.querySelectorAll('iframe')].some(frame => {
                try { return frame.contentWindow.location.pathname.includes('edit-rule-condition'); } catch { return false; }
            });
        }

        function clickAddAccess() {
            lastOpenClick = Date.now();
            (document.querySelector('#addAccess button') || document.getElementById('addAccess'))?.click();
        }

        function setStatus(text) {
            if (!statusEl) return;
            statusEl.textContent = text;
            statusEl.style.display = text ? 'block' : 'none';
        }

        function stopPump(message) {
            if (pumpTimer) clearInterval(pumpTimer);
            pumpTimer = null;
            setStatus(message || '');
        }

        function startPump() {
            stopPump();
            pumpTimer = setInterval(() => {
                const queue = readRuleAccessQueue();
                if (!queue) {
                    stopPump('Bulk add finished — review the cards, then save the rule.');
                    return;
                }
                setStatus(`Adding attributes… ${queue.names.length} remaining (next: ${queue.names[0]})`);
                // Only (re)open when the drawer is closed, with a cooldown so a
                // slow-opening drawer isn't double-clicked.
                if (!drawerOpen() && Date.now() - lastOpenClick > 4000) clickAddAccess();
            }, 1000);
        }

        function buildPanel(anchor) {
            const existing = document.getElementById('tm-bulk-access-panel');
            if (existing) {
                statusEl = existing.querySelector('[data-role="status"]');
                return existing;
            }
            const panel = document.createElement('div');
            panel.id = 'tm-bulk-access-panel';
            panel.style.cssText = 'position:fixed;top:80px;right:20px;z-index:2147483646;width:300px;padding:12px;'
                + 'background:#282e3c;color:#e2e4ee;border:1px solid #505c7c;border-radius:8px;'
                + 'box-shadow:0 4px 18px rgba(0,0,0,.45);font:13px/1.4 system-ui,sans-serif;display:none;';
            panel.innerHTML = `
                <button type="button" data-act="close" title="Close and stop" style="position:absolute;top:6px;right:8px;background:none;border:none;color:#8a93ab;font-size:15px;cursor:pointer">✕</button>
                <b>Bulk add hiding rule attributes</b>
                <p style="margin:6px 0;color:#8a93ab">One variable name per line. Each is added through the page's own dialog.</p>
                <textarea rows="7" style="width:100%;box-sizing:border-box;background:#242424;color:#e2e4ee;border:1px solid #505c7c;border-radius:6px;font:12px/1.4 ui-monospace,monospace"></textarea>
                <div style="display:flex;gap:8px;align-items:center;margin-top:8px">
                    <select style="background:#242424;color:#e2e4ee;border:1px solid #505c7c;border-radius:6px;padding:3px 6px">
                        <option value="hidden">hidden</option>
                        <option value="readonly">read-only</option>
                    </select>
                    <button type="button" data-act="start" style="background:#8b95d6;color:#1d2130;border:none;border-radius:6px;padding:4px 12px;font-weight:600;cursor:pointer">Start</button>
                    <button type="button" data-act="stop" style="background:none;color:#e2e4ee;border:1px solid #505c7c;border-radius:6px;padding:4px 10px;cursor:pointer">Stop</button>
                </div>
                <div data-role="status" style="margin-top:8px;color:#8fc9a3;display:none"></div>`;
            statusEl = panel.querySelector('[data-role="status"]');
            panel.querySelector('[data-act="start"]').addEventListener('click', () => {
                const names = panel.querySelector('textarea').value.split('\n').map(line => line.trim()).filter(Boolean);
                if (!names.length) return;
                writeRuleAccessQueue({ names, operator: panel.querySelector('select').value, ts: Date.now() });
                startPump();
                clickAddAccess();
            });
            panel.querySelector('[data-act="stop"]').addEventListener('click', () => {
                writeRuleAccessQueue(null);
                stopPump('Stopped — queue cleared.');
            });
            // Closing the panel also stops any in-flight import
            panel.querySelector('[data-act="close"]').addEventListener('click', () => {
                writeRuleAccessQueue(null);
                stopPump('');
                panel.style.display = 'none';
            });
            document.body.append(panel);
            return panel;
        }

        // Bulk add only applies to Access Rules. Verified markup: the rule
        // type is a SELECT, id/name P66_RULE_TYPE_1 (options 1=Constraint,
        // 2=Access, 3=Validation, 9=Filter) — not a radio group.
        function accessRuleSelected() {
            if (!/\/createrule\b/.test(window.location.pathname)) return false;
            const pageWindow = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
            try {
                const itemValue = pageWindow.apex?.item?.('P66_RULE_TYPE_1')?.getValue?.();
                if (itemValue !== undefined && itemValue !== null && itemValue !== '') {
                    return String(itemValue) === '2';
                }
            } catch { /* fall through to DOM */ }
            return String(document.getElementById('P66_RULE_TYPE_1')?.value) === '2';
        }

        function ensureButton() {
            const addAccess = document.getElementById('addAccess');
            const existing = document.getElementById('tm-bulk-access');
            if (!addAccess || !accessRuleSelected()) {
                if (existing) {
                    existing.remove();
                    const panel = document.getElementById('tm-bulk-access-panel');
                    if (panel) panel.style.display = 'none';
                }
                return;
            }
            if (existing) return;
            const button = document.createElement('button');
            button.type = 'button';
            button.id = 'tm-bulk-access';
            button.textContent = '⇪ Add from list';
            button.style.cssText = 'margin-left:8px;padding:4px 10px;background:#8b95d6;color:#1d2130;border:none;border-radius:6px;font-weight:600;cursor:pointer;vertical-align:middle;';
            const panel = buildPanel(addAccess);
            button.addEventListener('click', () => {
                panel.style.display = panel.style.display === 'none' ? 'block' : 'none';
            });
            addAccess.after(button);
        }

        document.addEventListener('change', event => {
            if (event.target?.name === 'P66_RULE_TYPE' || event.target?.id?.startsWith?.('P66_RULE_TYPE')) ensureButton();
        }, true);
        // Styled select widgets may fire click (not change) on the visible
        // control — re-evaluate shortly after any click in the field container
        document.addEventListener('click', event => {
            if (event.target?.closest?.('[id^="P66_RULE_TYPE"]')) setTimeout(ensureButton, 150);
        }, true);

        const observer = new MutationObserver(ensureButton);
        const start = () => {
            observer.observe(document.body, { childList: true, subtree: true });
            ensureButton();
        };
        if (document.body) start();
        else document.addEventListener('DOMContentLoaded', start, { once: true });
    })();

    /***************************
     * Section attribute copy — commerce layout sections are oj-collapsible
     * elements whose fields carry data-field-name (the CPQ variable name).
     * Add a ⎘ chip to each section header that copies the section's variable
     * names as a newline-separated list — the exact format the rule editor's
     * "Add from list" bulk add consumes. Only attributes currently rendered
     * in the DOM are captured (expand the section first if it loads lazily).
     ***************************/
    if (tmFeatureEnabled('attr-copy')) (function setupCollapsibleAttributeCopy() {

        // Form fields carry data-field-name; on-screen array sets render as a
        // plain table whose columns carry data-field (th[data-field=
        // requestedDate_eTORoutingArray_l_c], plus pseudo columns like
        // __select), and the array set's own var name is the suffix of its
        // container id (cx-cpq-array-sets-table-<var>).
        function sectionVarNames(collapsible) {
            const names = [];
            collapsible.querySelectorAll('[data-field-name], [id^="cx-cpq-array-sets-table-"], th[data-field]').forEach(el => {
                if (el.hasAttribute('data-field-name')) names.push(el.getAttribute('data-field-name'));
                else if (el.id?.startsWith('cx-cpq-array-sets-table-')) names.push(el.id.slice('cx-cpq-array-sets-table-'.length));
                else names.push(el.getAttribute('data-field'));
            });
            // Pseudo columns (__select etc.) start with underscores — require a
            // leading letter, which every real CPQ variable name has.
            return [...new Set(names.filter(name => name && /^[a-zA-Z][a-zA-Z0-9_]*$/.test(name)))];
        }

        function ensureCopyChips() {
            document.querySelectorAll('oj-collapsible').forEach(collapsible => {
                if (collapsible.querySelector('.tm-section-attr-copy')) return;
                const header = collapsible.querySelector('[slot="header"], .oj-collapsible-header');
                // Put the chip right after the section title, not at the end of
                // the full-width header flex bar (which lands it far right).
                const title = header?.querySelector('h1, h2, h3, h4, .oj-typography-subheading-xs') || header;
                if (!title || !sectionVarNames(collapsible).length) return;
                const button = document.createElement('button');
                button.type = 'button';
                button.className = 'tm-section-attr-copy';
                button.textContent = '⎘';
                button.title = 'Copy this section\'s attribute variable names (one per line)';
                button.style.cssText = 'margin-left:8px;padding:0 6px;background:rgba(139,149,214,0.15);'
                    + 'border:1px solid #8b95d6;border-radius:4px;color:#5b68c0;font-size:13px;font-weight:700;'
                    + 'line-height:1.4;cursor:pointer;vertical-align:middle;';
                button.addEventListener('click', event => {
                    // Don't toggle the collapsible
                    event.preventDefault();
                    event.stopPropagation();
                    const names = sectionVarNames(collapsible);
                    GM_setClipboard(names.join('\n'), 'text');
                    const original = button.textContent;
                    button.textContent = `✓ ${names.length}`;
                    setTimeout(() => { button.textContent = original; }, 1200);
                });
                title.append(button);
            });
        }

        const observer = new MutationObserver(ensureCopyChips);
        const start = () => {
            observer.observe(document.body, { childList: true, subtree: true });
            ensureCopyChips();
        };
        if (document.body) start();
        else document.addEventListener('DOMContentLoaded', start, { once: true });
    })();

    /***************************
     * Rule variable-name harvest — the rule editor page doesn't expose the
     * rule's variable name, only the rules list does. Harvest ruleId → varName
     * pairs from any page that renders edit-rule-config links alongside a
     * variable-name column, so the BML quick edit links can carry the rule var
     * (as a tmRuleVar param on the un-checksummed bml-edit URL).
     ***************************/
    const RULE_VARS_KEY = 'tmRuleVars';
    const RULE_VARS_MAX = 2000;

    function getStoredRuleVars() {
        try {
            const stored = JSON.parse(localStorage.getItem(RULE_VARS_KEY) || '{}');
            return stored && typeof stored === 'object' ? stored : {};
        } catch {
            return {};
        }
    }

    // Entries are { v: varName, t: lastSeen }; earlier versions stored bare strings
    function getRuleVar(ruleId) {
        const entry = getStoredRuleVars()[ruleId];
        return typeof entry === 'string' ? entry : entry?.v;
    }

    if (tmFeatureEnabled('bml-vscode')) (function setupRuleVarHarvest() {
        function harvest() {
            const links = document.querySelectorAll('a[href*="edit-rule-config"]');
            if (!links.length) return;
            const ruleVars = getStoredRuleVars();
            let changed = false;
            links.forEach(link => {
                const ruleId = /p22_id=(\d+)/.exec(link.href)?.[1];
                if (!ruleId) return;
                const row = link.closest('tr');
                const varName = row?.querySelector('.variable-column, [headers*="VARIABLE_NAME"]')?.textContent.trim();
                if (!varName) return;
                const existing = ruleVars[ruleId];
                if ((typeof existing === 'string' ? existing : existing?.v) !== varName) {
                    ruleVars[ruleId] = { v: varName, t: Date.now() };
                    changed = true;
                }
            });
            if (!changed) return;
            // Bound the map: rule ids are numeric keys (so object order is numeric,
            // not insertion) — trim by last-seen timestamp instead.
            const entries = Object.entries(ruleVars);
            if (entries.length > RULE_VARS_MAX) {
                entries
                    .sort((a, b) => (typeof a[1] === 'string' ? 0 : a[1].t) - (typeof b[1] === 'string' ? 0 : b[1].t))
                    .slice(0, entries.length - RULE_VARS_MAX)
                    .forEach(([key]) => delete ruleVars[key]);
            }
            localStorage.setItem(RULE_VARS_KEY, JSON.stringify(ruleVars));
        }
        const observer = new MutationObserver(harvest);
        const start = () => {
            observer.observe(document.body, { childList: true, subtree: true });
            harvest();
        };
        if (document.body) start();
        else document.addEventListener('DOMContentLoaded', start, { once: true });
    })();

    /***************************
     * Config rule "BML quick edit" — on edit-rule-config pages, the rule's
     * action attributes and their family/line/model paths sit in APEX page
     * items, and the Redwood BML editor is addressable with plain query params
     * (no checksum). Attach an inline link to each attribute in the
     * recommendation-action list that has an Advanced (script) value, opening
     * its action BML in a new tab — skipping the checksummed intermediate page
     * and the expensive rule-page reload on the way back.
     ***************************/
    if (tmFeatureEnabled('bml-quick-edit')) (function setupBmlQuickEdit() {
        if (!window.location.pathname.includes('edit-rule-config')) return;

        // apex may not exist at script start; resolve lazily from the page window
        const getApex = () => (typeof unsafeWindow !== 'undefined' ? unsafeWindow : window).apex;

        const itemValue = (name) => {
            try { return getApex().item(name).getValue(); } catch { return ''; }
        };

        function getScriptedActions() {
            if (typeof getApex()?.item !== 'function') return null;
            const actionsRaw = itemValue('P22_THENACTIONS');
            const pathsRaw = itemValue('P22_PATH_ATTRIBUTES_MAP');
            const attributesRaw = itemValue('P22_ATTRIBUTES_MAP');
            const ruleTypeCode = itemValue('P22_RULE_TYPE') || itemValue('P22_RULE_TYPE_CREATE');
            if (!actionsRaw || !pathsRaw || !ruleTypeCode) return null;
            let actions, paths, attributes;
            try {
                actions = JSON.parse(actionsRaw);
                paths = JSON.parse(pathsRaw);
                attributes = attributesRaw ? JSON.parse(attributesRaw) : {};
            } catch {
                return null;
            }
            if (!Array.isArray(actions)) return null;

            // Path keys look like "root:family:line:model:varName"
            const pathByVar = {};
            Object.keys(paths).forEach(key => {
                const parts = key.split(':');
                if (parts.length >= 5) pathByVar[parts[4]] = { family: parts[1], line: parts[2], model: parts[3] };
            });

            return actions
                // only attributes whose value is an Advanced function (a script exists)
                .filter(action => action.value?.valueType === 'Advanced' && action.value?.function)
                .map(action => ({
                    varName: action.attribute,
                    label: attributes[action.attribute_id]?.label || '',
                    path: pathByVar[action.attribute],
                    ruleTypeCode
                }))
                .filter(({ varName, path }) => varName && path);
        }

        function bmlEditUrl({ varName, path, ruleTypeCode }) {
            const params = new URLSearchParams({
                attributeName: varName,
                functionType: 'CONFIG_RULE_ACTION',
                mode: 'edit',
                productFamily: path.family,
                productLine: path.line,
                model: path.model,
                ruleTypeCode,
                type: 'config'
            });
            // The rule's variable name (harvested from the rules list) lets the
            // Open-in-VSCode envelope build the full BigTools folder path.
            const ruleVar = getRuleVar(itemValue('P22_ID'));
            if (ruleVar) params.set('tmRuleVar', ruleVar);
            return '/fscmUI/redwood/cx-cpq/application/container/bml/bml-edit?' + params;
        }

        // The action list renders client-side; anchor on the row that names the
        // attribute (data-varname when present, label text otherwise).
        function findAttributeAnchor(varName, label) {
            const byVar = document.querySelector(`[data-varname="${CSS.escape(varName)}"]`);
            if (byVar) return byVar;
            const texts = [varName, label].filter(Boolean);
            const candidates = [...document.querySelectorAll('span, a, td, div')]
                .filter(el => el.childElementCount === 0 && texts.includes(el.textContent.trim()));
            return candidates[0] || null;
        }

        function ensureQuickEditLinks() {
            const scripted = getScriptedActions();
            if (!scripted?.length) return;
            scripted.forEach(entry => {
                const id = `tm-bml-qe-${entry.varName}`;
                if (document.getElementById(id)) return;
                const anchor = findAttributeAnchor(entry.varName, entry.label);
                if (!anchor) return;
                const link = document.createElement('a');
                link.id = id;
                link.href = bmlEditUrl(entry);
                link.target = '_blank';
                link.textContent = '⧉ BML';
                link.title = `Open the action BML for ${entry.varName} in a new tab`;
                link.style.cssText = 'margin-left:8px;padding:1px 8px;font-size:11px;font-weight:600;' +
                    'color:#8b95d6;border:1px solid #8b95d6;border-radius:999px;text-decoration:none;' +
                    'white-space:nowrap;vertical-align:middle;';
                link.addEventListener('click', event => event.stopPropagation());
                anchor.after(link);
            });
        }

        const observer = new MutationObserver(ensureQuickEditLinks);
        const start = () => {
            observer.observe(document.body, { childList: true, subtree: true });
            ensureQuickEditLinks();
        };
        if (document.body) start();
        else document.addEventListener('DOMContentLoaded', start, { once: true });
    })();

    /***************************
     * Migration Center "changed only" filter — import-from-source shows the
     * package as flattened trees (oj-table + oj-row-expander depth classes);
     * each row has one diff icon (.oj-fa-cx-cpq-mig-res-diff-icon) that is
     * oj-ux-ico-check when it matches the source. Parents already reflect
     * their children's status, but ancestors of a changed row are kept
     * regardless. Purely visual: hidden rows keep any selection they had.
     ***************************/
    if (tmFeatureEnabled('migration-changed-filter')) (function setupMigrationChangedFilter() {
        const STORE_KEY = 'tmMigrationChangedOnly';
        let changedOnly = localStorage.getItem(STORE_KEY) === '1';

        GM_addStyle(`
            tr.tm-mig-hidden { display: none !important; }
            .tm-mig-filter {
                margin: 4px 0 6px;
                padding: 3px 10px;
                font-size: 12px;
                font-weight: 600;
                color: #8b95d6;
                background: transparent;
                border: 1px solid #8b95d6;
                border-radius: 4px;
                cursor: pointer;
            }
            .tm-mig-filter:hover { color: #5b68c0; border-color: #5b68c0; }
            .tm-mig-filter.tm-on { color: #fff; background: #5b68c0; border-color: #5b68c0; }
        `);

        const tables = () => [...document.querySelectorAll('oj-table[id^="cx-cpq-mig-"]')];

        function rowDepth(row) {
            const match = row.querySelector('[class*="oj-rowexpander-depth-"]')?.className
                .match(/oj-rowexpander-depth-(\d+)/);
            return match ? Number(match[1]) : 0;
        }

        function applyFilter(table) {
            const rows = [...table.querySelectorAll('tbody.oj-table-body > tr.oj-table-body-row')];
            if (!changedOnly) {
                rows.forEach(row => row.classList.remove('tm-mig-hidden'));
                return;
            }
            const keep = new Set();
            const ancestors = []; // stack of rows at shallower depths
            rows.forEach(row => {
                const depth = rowDepth(row);
                while (ancestors.length && rowDepth(ancestors[ancestors.length - 1]) >= depth) ancestors.pop();
                const icon = row.querySelector('.oj-fa-cx-cpq-mig-res-diff-icon');
                // No icon (unknown) or anything other than check counts as changed
                if (!icon || !icon.classList.contains('oj-ux-ico-check')) {
                    keep.add(row);
                    ancestors.forEach(ancestor => keep.add(ancestor));
                }
                ancestors.push(row);
            });
            rows.forEach(row => row.classList.toggle('tm-mig-hidden', !keep.has(row)));
        }

        function syncButtons() {
            document.querySelectorAll('.tm-mig-filter').forEach(button => {
                button.classList.toggle('tm-on', changedOnly);
                button.textContent = changedOnly ? '◐ Changed only' : '○ Show all';
                button.title = changedOnly
                    ? 'Showing only rows that differ from the source (click to show all)'
                    : 'Click to hide rows that match the source (✓)';
            });
        }

        function ensureMigrationFilter() {
            tables().forEach(table => {
                if (!table.previousElementSibling?.classList.contains('tm-mig-filter')) {
                    const button = document.createElement('button');
                    button.type = 'button';
                    button.className = 'tm-mig-filter';
                    button.addEventListener('click', () => {
                        changedOnly = !changedOnly;
                        localStorage.setItem(STORE_KEY, changedOnly ? '1' : '0');
                        syncButtons();
                        tables().forEach(applyFilter);
                    });
                    table.before(button);
                    syncButtons();
                }
                applyFilter(table);
            });
        }

        // Rows render lazily (expand, scroll); re-filter once per frame
        let pending = false;
        const observer = new MutationObserver(() => {
            if (pending) return;
            pending = true;
            requestAnimationFrame(() => { pending = false; ensureMigrationFilter(); });
        });
        const start = () => {
            observer.observe(document.body, { childList: true, subtree: true });
            ensureMigrationFilter();
        };
        if (document.body) start();
        else document.addEventListener('DOMContentLoaded', start, { once: true });
    })();

    /***************************
     * Report select-all — APEX reports with a "Select" column of
     * span.u-selector[role=checkbox] cells (e.g. Recent Deployment History in
     * the config flows drawer) have no header checkbox. Add one to th#CHECKED
     * that clicks each displayed row selector, so the page's own handlers
     * update state (and enable buttons like Delete History).
     ***************************/
    if (tmFeatureEnabled('report-select-all')) setupReportSelectAll();
    function setupReportSelectAll() {
        GM_addStyle(`
            .tm-select-all {
                margin-right: 6px;
                padding: 0 6px;
                font-size: 11px;
                font-weight: 600;
                color: #8b95d6;
                background: transparent;
                border: 1px solid #8b95d6;
                border-radius: 4px;
                cursor: pointer;
                vertical-align: middle;
            }
            .tm-select-all:hover { color: #5b68c0; border-color: #5b68c0; }
        `);

        const selectors = table => [...table.querySelectorAll(
            'td[headers="CHECKED"] [role="checkbox"].u-selector')];

        function ensureSelectAll() {
            document.querySelectorAll('th.rw-Report-colHead[id="CHECKED"]').forEach(th => {
                if (th.querySelector('.tm-select-all')) return;
                const table = th.closest('table');
                if (!table || !selectors(table).length) return;
                const button = document.createElement('button');
                button.type = 'button';
                button.className = 'tm-select-all';
                button.textContent = 'All';
                button.title = 'Select all displayed rows (click again to clear)';
                button.addEventListener('click', event => {
                    event.stopPropagation();
                    event.preventDefault();
                    const boxes = selectors(table);
                    const target = !boxes.every(box => box.getAttribute('aria-checked') === 'true');
                    boxes.filter(box => (box.getAttribute('aria-checked') === 'true') !== target)
                        .forEach(box => box.click());
                });
                th.prepend(button);
            });
        }

        const observer = new MutationObserver(ensureSelectAll);
        const start = () => {
            observer.observe(document.body, { childList: true, subtree: true });
            ensureSelectAll();
        };
        if (document.body) start();
        else document.addEventListener('DOMContentLoaded', start, { once: true });
    }

    /***************************
     * Variable-name copy — on attribute list reports (commerce
     * quote-detail-transaction(-line) and config-detail-attributes alike), the
     * "Variable Name" column renders as td[headers=VARIABLE_NAME]. Add a small
     * always-visible copy button (dimmed until hover) to each cell, plus a
     * copy-all button on the column header (displayed rows only, one per line).
     ***************************/
    if (tmFeatureEnabled('attr-copy')) (function setupVarNameCopy() {
        GM_addStyle(`
            .tm-varcopy {
                margin-right: 8px;
                padding: 0 2px;
                background: none;
                border: none;
                color: #8b95d6;
                font-size: 16px;
                line-height: 1;
                cursor: pointer;
                opacity: 0.65;
                vertical-align: middle;
            }
            td:hover > .tm-varcopy, .tm-varcopy:hover, .tm-varcopy:focus-visible { opacity: 1; }
            .tm-varcopy:hover { color: #5b68c0; }
        `);

        // Cell text minus our own chip (which prepends '⎘'/'✓')
        function cellVarName(cell) {
            const tagged = cell.querySelector('.variable-column')?.title;
            if (tagged) return tagged.trim();
            return [...cell.childNodes]
                .filter(node => !(node.classList && node.classList.contains('tm-varcopy')))
                .map(node => node.textContent).join('').trim();
        }

        function makeCopyButton(varName, title = `Copy ${varName}`) {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'tm-varcopy';
            button.textContent = '⎘';
            button.title = title;
            button.addEventListener('click', event => {
                event.stopPropagation();
                event.preventDefault();
                GM_setClipboard(typeof varName === 'function' ? varName() : varName);
                button.textContent = '✓';
                setTimeout(() => { button.textContent = '⎘'; }, 1200);
            });
            return button;
        }

        function ensureCopyButtons() {
            document.querySelectorAll('td.rw-Report-cell[headers*="VARIABLE_NAME"]').forEach(cell => {
                if (cell.querySelector('.tm-varcopy')) return;
                const varName = cellVarName(cell);
                if (!varName) return;
                // Lead the cell with the button: the cell clips overflow, so a
                // trailing button would be the first thing cut off.
                cell.prepend(makeCopyButton(varName));
            });
            // Column header: copy every displayed variable name in that report
            document.querySelectorAll('th.rw-Report-colHead[id="VARIABLE_NAME"]').forEach(th => {
                if (th.querySelector('.tm-varcopy')) return;
                const table = th.closest('table');
                th.prepend(makeCopyButton(() => [...table.querySelectorAll(
                    'td.rw-Report-cell[headers*="VARIABLE_NAME"]')]
                    .map(cellVarName).filter(Boolean).join('\n'),
                    'Copy all displayed variable names (one per line)'));
            });
            // On-screen array set columns: th[data-field=<col>_<arrayVar>]
            // (skip pseudo columns like __select, which start with underscores)
            document.querySelectorAll('[id^="cx-cpq-array-sets-table-"] th[data-field]').forEach(th => {
                if (th.querySelector('.tm-varcopy')) return;
                const varName = th.getAttribute('data-field');
                if (!varName || !/^[a-zA-Z]/.test(varName)) return;
                const button = makeCopyButton(varName);
                button.style.opacity = '0.65';
                (th.querySelector('.dtg-header') || th).prepend(button);
            });
        }

        const observer = new MutationObserver(ensureCopyButtons);
        const start = () => {
            observer.observe(document.body, { childList: true, subtree: true });
            ensureCopyButtons();
        };
        if (document.body) start();
        else document.addEventListener('DOMContentLoaded', start, { once: true });
    })();

    /***************************
     * Menu definition import/export — on attribute edit pages, the static menu
     * ("Menu Definition") is a JET oj-table ([id$="seledit-table"]) bound to
     * knockout rows {displayedText, variableName}; persistence runs through
     * updateCLOB on input blur. Copy List serializes the current options as
     * one-per-line "display|variable" (pipe omitted when they match); Import
     * List adds options from the same format by driving the page's own
     * Add Entry button + inputs so the normal save path fires.
     ***************************/
    if (tmFeatureEnabled('menu-list-tools')) setupMenuListTools();
    function setupMenuListTools() {
        const pageWindow = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
        const pageDoc = pageWindow.document;

        GM_addStyle(`
            .tm-menulist-btn {
                margin-right: 8px;
                padding: 4px 10px;
                font-size: 12px;
                font-weight: 600;
                color: #8b95d6;
                background: transparent;
                border: 1px solid #8b95d6;
                border-radius: 4px;
                cursor: pointer;
                white-space: nowrap;
            }
            .tm-menulist-btn:hover { color: #5b68c0; border-color: #5b68c0; }
            #tm-menulist-panel {
                position: fixed;
                top: 50%;
                left: 50%;
                transform: translate(-50%, -50%);
                z-index: 2147483646;
                width: 420px;
                padding: 14px;
                background: #fff;
                border: 1px solid #b6bdd1;
                border-radius: 8px;
                box-shadow: 0 8px 30px rgba(0,0,0,0.3);
                font-size: 13px;
            }
            #tm-menulist-panel textarea {
                box-sizing: border-box;
                width: 100%;
                height: 200px;
                margin: 8px 0;
                font-family: monospace;
                font-size: 12px;
            }
            #tm-menulist-status { color: #5b68c0; min-height: 1.2em; }
        `);

        const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

        async function waitUntil(check, timeout = 4000, interval = 50) {
            const end = Date.now() + timeout;
            while (Date.now() < end) {
                const result = check();
                if (result) return result;
                await sleep(interval);
            }
            return null;
        }

        // Commerce edit pages use p##-seledit-table / p##-edit-add-menu-item;
        // the create-attribute page uses p##-table / p##-add-menu-item. The
        // configuration attribute drawer (APEX page 29 iframe) reuses the
        // "Menu Definition" table with a plain #add-ssm-button and rows of
        // {display_name, variable_name}; saved rows lock their variable name.
        const getMenuTable = () => pageDoc.querySelector(
            'oj-table[aria-label="Menu Definition"], oj-table[id$="seledit-table"]');
        const getConfigAddButton = () => pageDoc.getElementById('add-ssm-button');
        const getAddEntryButton = () => pageDoc.querySelector(
            'oj-button[id$="add-menu-item"] button') || getConfigAddButton();

        async function readMenuRows() {
            const table = getMenuTable();
            if (!table?.data) throw new Error('Menu table data is not ready.');
            const rows = [];
            const iterator = table.data.fetchFirst({ size: -1 })[Symbol.asyncIterator]();
            for (let next = await iterator.next(); !next.done; next = await iterator.next()) {
                next.value.data.forEach(data => rows.push(data));
            }
            return rows;
        }

        // Row fields may be plain strings, knockout observables (functions), or
        // wrapper objects depending on how the page built its data provider.
        function unwrapCell(value, depth = 0) {
            if (value === null || value === undefined || depth > 4) return '';
            if (typeof value === 'function') return unwrapCell(value(), depth + 1);
            if (typeof value === 'object') {
                for (const key of ['value', 'displayedText', 'display_name', 'variableName', 'variable_name', 'text', 'label']) {
                    if (key in value) return unwrapCell(value[key], depth + 1);
                }
                return '';
            }
            return String(value);
        }

        function serializeRows(rows) {
            if (rows.length) console.debug('[tm-menulist] row sample:', rows[0]);
            return rows.map(row => {
                const data = typeof row === 'object' && row !== null && 'data' in row ? row.data : row;
                const display = unwrapCell(data?.displayedText ?? data?.display_name ?? data).trim();
                const variable = unwrapCell(data?.variableName ?? data?.variable_name).trim();
                return variable && variable !== display ? `${display}|${variable}` : display;
            }).join('\n');
        }

        const INVALID_VARIABLE_CHARS = /[[\]~|]/;
        // Map to the nearest valid character where one exists; | is dropped
        const INVALID_REPLACEMENTS = { '[': '(', ']': ')', '~': '-', '|': '' };
        const stripInvalid = value => value.replace(/[[\]~|]/g, ch => INVALID_REPLACEMENTS[ch]).trim();

        function parseList(text) {
            return text.split(/\r?\n/)
                .map(line => line.trim())
                .filter(Boolean)
                .map(line => {
                    const pipe = line.indexOf('|');
                    if (pipe === -1) return { display: line, variable: line };
                    return {
                        display: line.slice(0, pipe).trim(),
                        variable: line.slice(pipe + 1).trim() || line.slice(0, pipe).trim()
                    };
                });
        }

        // Mimic typing so JET syncs the knockout row and updateCLOB runs on blur
        function setJetInput(ojInput, value) {
            const input = ojInput.querySelector('input');
            if (!input) throw new Error('Menu row input not found.');
            input.focus();
            input.value = value;
            input.dispatchEvent(new Event('input', { bubbles: true }));
            input.dispatchEvent(new Event('change', { bubbles: true }));
            input.blur();
            input.dispatchEvent(new FocusEvent('blur'));
            ojInput.dispatchEvent(new FocusEvent('blur'));
        }

        function menuRows(table) {
            return [...table.querySelectorAll('tbody.oj-table-body tr')].map(row => {
                const inputs = [...row.querySelectorAll('oj-input-text')];
                const trash = [...row.querySelectorAll('oj-button')]
                    .find(button => button.querySelector('.oj-ux-ico-trash'));
                const deleteButton = trash && !trash.classList.contains('oj-disabled')
                    ? trash.querySelector('button:not([disabled])') : null;
                return inputs.length >= 2 ? { inputs, deleteButton } : null;
            }).filter(Boolean);
        }

        // The page persists only via updateCLOB, which is bound to input blur —
        // deleteAction just edits the knockout array. So never empty the table
        // (a rerender would restore rows from the stale CLOB): overwrite rows
        // in place, add extras, trim surplus last, then blur once more so the
        // deletions reach the CLOB too.
        async function importOptions(entries, statusEl) {
            const table = getMenuTable();
            const addButton = getAddEntryButton();
            if (!table || !addButton) throw new Error('Menu definition editor not found on this page.');
            const editable = () => menuRows(table).filter(row => row.deleteButton);

            async function fillRow(row, entry) {
                setJetInput(row.inputs[0], entry.display);
                // Let setVariableName's auto-fill settle before overriding it
                await sleep(80);
                setJetInput(row.inputs[1], entry.variable);
                await sleep(60);
            }

            // 0) Retire the old variable names first: overwriting in place can
            //    otherwise trip duplicate-variable validation when a new name
            //    matches a not-yet-overwritten old row. Unique temp names make
            //    the old set collision-free before the real values go in.
            const preexisting = editable();
            if (preexisting.length && entries.length) {
                const stamp = Date.now().toString(36);
                for (let index = 0; index < preexisting.length; index++) {
                    statusEl.textContent = `Preparing existing options… (${preexisting.length - index})`;
                    setJetInput(preexisting[index].inputs[1], `tm_tmp_${stamp}_${index}`);
                    await sleep(40);
                }
            }

            // 1) Overwrite existing editable rows in place
            const existing = editable();
            const overwriteCount = Math.min(existing.length, entries.length);
            for (let index = 0; index < overwriteCount; index++) {
                statusEl.textContent = `Updating ${index + 1} of ${entries.length}: ${entries[index].display}`;
                await fillRow(existing[index], entries[index]);
            }

            // 2) Add rows for the remaining entries
            for (let index = overwriteCount; index < entries.length; index++) {
                const entry = entries[index];
                statusEl.textContent = `Adding ${index + 1} of ${entries.length}: ${entry.display}`;
                const before = menuRows(table).length;
                addButton.click();
                const appeared = await waitUntil(() => menuRows(table).length > before);
                if (!appeared) throw new Error(`Row did not appear for "${entry.display}".`);
                const rows = editable();
                await fillRow(rows[rows.length - 1], entry);
            }

            // Deletes alone never reach the CLOB (updateCLOB is blur-bound), so
            // a rerender mid-trim would restore them. Persist after every
            // delete by re-bluring a surviving input with its unchanged value.
            function nudgePersist() {
                const survivor = editable()[0];
                if (!survivor) return;
                const input = survivor.inputs[1].querySelector('input');
                input?.focus();
                input?.blur();
                input?.dispatchEvent(new FocusEvent('blur'));
                survivor.inputs[1].dispatchEvent(new FocusEvent('blur'));
            }

            // 3) Trim surplus rows from the end, persisting each removal
            while (editable().length > entries.length) {
                const rows = editable();
                statusEl.textContent = `Removing surplus options… (${rows.length - entries.length} left)`;
                const before = menuRows(table).length;
                rows[rows.length - 1].deleteButton.click();
                const removed = await waitUntil(() => menuRows(table).length < before);
                if (!removed) throw new Error('Could not remove a surplus option.');
                nudgePersist();
                await sleep(150);
            }
            statusEl.textContent = `List replaced with ${entries.length} option${entries.length === 1 ? '' : 's'}.`;
        }

        // Configuration menus: saved rows keep their variable name (input is
        // disabled) and delete via the row's Actions menu. Replace therefore
        // keeps rows whose variable is in the list (updating the display
        // name, preserving the option's identity), deletes every other row,
        // then adds the remaining entries as new rows.
        function configRows(table) {
            return [...table.querySelectorAll('tbody.oj-table-body tr')].map(tr => {
                const inputs = [...tr.querySelectorAll('oj-input-text')];
                if (inputs.length < 2) return null;
                const variableInput = inputs[1].querySelector('input');
                return {
                    tr,
                    inputs,
                    display: inputs[0].querySelector('input')?.value ?? '',
                    variable: (variableInput?.value ?? '').trim(),
                    locked: !!variableInput?.disabled
                };
            }).filter(Boolean);
        }

        // JET menus react to the full pointer/mouse sequence, not bare click()
        function press(element) {
            const opts = { bubbles: true, cancelable: true, view: pageWindow };
            element.dispatchEvent(new PointerEvent('pointerdown', opts));
            element.dispatchEvent(new MouseEvent('mousedown', opts));
            element.dispatchEvent(new PointerEvent('pointerup', opts));
            element.dispatchEvent(new MouseEvent('mouseup', opts));
            element.dispatchEvent(new MouseEvent('click', opts));
        }

        const isVisible = element => !!element && element.getClientRects().length > 0;

        // Row Actions (⋯) → Delete; confirms a follow-up dialog if one appears
        async function deleteConfigRow(table, row) {
            const before = configRows(table).length;
            const menuButton = row.tr.querySelector('oj-menu-button button');
            if (!menuButton) throw new Error(`No Actions menu for "${row.display}".`);
            press(menuButton);
            const option = await waitUntil(() => [...pageDoc.querySelectorAll('oj-option[value="Delete"]')]
                .find(isVisible));
            if (!option) throw new Error(`Delete action did not appear for "${row.display}".`);
            press(option.querySelector('a') || option);
            const removed = await waitUntil(() => {
                if (configRows(table).length < before) return true;
                const confirmButton = [...pageDoc.querySelectorAll(
                    'oj-dialog button, .ui-dialog button, .rw-Dialog button, [role="dialog"] button')]
                    .find(button => isVisible(button) && /^(delete|yes|ok|confirm)$/i.test(button.textContent.trim()));
                if (confirmButton) press(confirmButton);
                return false;
            }, 6000, 100);
            if (!removed) throw new Error(`Could not delete "${row.display}".`);
            await sleep(100);
        }

        async function replaceConfigOptions(entries, statusEl) {
            const table = getMenuTable();
            const addButton = getConfigAddButton();
            if (!table || !addButton) throw new Error('Menu definition editor not found on this page.');
            if (pageDoc.getElementById('menu-items-search')?.value) {
                throw new Error('Clear the "Search menu items" box first so every option is visible.');
            }
            const wanted = new Set(entries.map(entry => entry.variable));

            // 1) Delete rows whose variable is not in the new list
            let deleted = 0;
            for (let doomed = configRows(table).filter(row => !wanted.has(row.variable)); doomed.length;
                 doomed = configRows(table).filter(row => !wanted.has(row.variable))) {
                statusEl.textContent = `Removing ${doomed[0].display || doomed[0].variable}… (${doomed.length} left)`;
                await deleteConfigRow(table, doomed[0]);
                deleted++;
            }

            // 2) Update kept rows' display names; 3) add the rest
            const byVariable = new Map(configRows(table).map(row => [row.variable, row]));
            let updated = 0, added = 0;
            for (let index = 0; index < entries.length; index++) {
                const entry = entries[index];
                const existing = byVariable.get(entry.variable);
                if (existing) {
                    if (existing.display !== entry.display) {
                        statusEl.textContent = `Updating ${index + 1} of ${entries.length}: ${entry.display}`;
                        setJetInput(existing.inputs[0], entry.display);
                        await sleep(60);
                        updated++;
                    }
                    continue;
                }
                statusEl.textContent = `Adding ${index + 1} of ${entries.length}: ${entry.display}`;
                const before = configRows(table).length;
                addButton.click();
                const appeared = await waitUntil(() => configRows(table).length > before);
                if (!appeared) throw new Error(`Row did not appear for "${entry.display}".`);
                // The new row is the one whose variable input is still editable
                const fresh = configRows(table).filter(row => !row.locked && !row.variable).pop()
                    || configRows(table).filter(row => !row.locked).pop();
                if (!fresh) throw new Error(`New row not found for "${entry.display}".`);
                setJetInput(fresh.inputs[0], entry.display);
                // Let setVariableName's auto-fill settle before overriding it
                await sleep(80);
                setJetInput(fresh.inputs[1], entry.variable);
                await sleep(60);
                byVariable.set(entry.variable, fresh);
                added++;
            }
            statusEl.textContent = `List replaced with ${entries.length} option${entries.length === 1 ? '' : 's'} `
                + `(${added} added, ${updated} renamed, ${deleted} removed).`;
        }

        function openImportPanel() {
            const isConfig = !!getConfigAddButton();
            document.getElementById('tm-menulist-panel')?.remove();
            const panel = document.createElement('div');
            panel.id = 'tm-menulist-panel';
            panel.innerHTML = `
                <strong>Import menu options</strong>
                <div>One per line — <code>Display</code> or <code>Display|variableName</code></div>
                <div><em>Replaces the current options (use Copy List first to keep a backup).${isConfig
                    ? ' Options whose variable name is not in the list are deleted.' : ''}</em></div>
                <textarea spellcheck="false" placeholder="Opt1\nOpt2\nOpt4|Option4"></textarea>
                <div id="tm-menulist-status"></div>
                <button type="button" class="tm-menulist-btn" data-action="import">Replace options</button>
                <button type="button" class="tm-menulist-btn" data-action="close">Close</button>
            `;
            const statusEl = panel.querySelector('#tm-menulist-status');
            panel.querySelector('[data-action="close"]').addEventListener('click', () => panel.remove());
            panel.querySelector('[data-action="import"]').addEventListener('click', async (event) => {
                const entries = parseList(panel.querySelector('textarea').value);
                if (!entries.length) {
                    statusEl.textContent = 'Nothing to import.';
                    return;
                }
                // CPQ rejects [ ] ~ | in menu variable names (and, on config
                // menus, display names too); offer to replace them
                const fields = isConfig ? ['display', 'variable'] : ['variable'];
                const changes = [];
                entries.forEach(entry => fields.forEach(field => {
                    if (INVALID_VARIABLE_CHARS.test(entry[field])) changes.push({ entry, field });
                }));
                if (changes.length) {
                    const preview = changes.slice(0, 10).map(({ entry, field }) =>
                        `  ${field}: ${entry[field]} → ${stripInvalid(entry[field]) || '(empty)'}`).join('\n');
                    const more = changes.length > 10 ? `\n  …and ${changes.length - 10} more` : '';
                    const what = isConfig ? 'display/variable name' : 'variable name';
                    if (!confirm(`${changes.length} ${what}${changes.length === 1 ? '' : 's'} contain invalid characters, which will be replaced ([ → (, ] → ), ~ → -, | removed):\n\n${preview}${more}\n\nContinue?`)) {
                        statusEl.textContent = 'Import cancelled.';
                        return;
                    }
                    changes.forEach(({ entry, field }) => { entry[field] = stripInvalid(entry[field]); });
                    const empty = changes.find(({ entry, field }) => !entry[field]);
                    if (empty) {
                        statusEl.textContent = `A ${empty.field} name has no valid characters left after cleanup — fix that line and retry.`;
                        return;
                    }
                }
                event.target.disabled = true;
                try {
                    await (isConfig ? replaceConfigOptions : importOptions)(entries, statusEl);
                } catch (error) {
                    statusEl.textContent = `Import failed: ${error.message}`;
                } finally {
                    event.target.disabled = false;
                }
            });
            document.body.appendChild(panel);
            panel.querySelector('textarea').focus();
        }

        function ensureMenuListButtons() {
            if (document.getElementById('tm-menulist-copy')) return;
            const addButton = getAddEntryButton();
            const toolbar = (addButton?.closest('oj-button') || addButton)?.parentElement;
            if (!toolbar || !getMenuTable()) return;

            const copyButton = document.createElement('button');
            copyButton.type = 'button';
            copyButton.id = 'tm-menulist-copy';
            copyButton.className = 'tm-menulist-btn';
            copyButton.textContent = '⎘ Copy List';
            copyButton.title = 'Copy menu options as Display|variableName lines';
            copyButton.addEventListener('click', async () => {
                try {
                    GM_setClipboard(serializeRows(await readMenuRows()));
                    copyButton.textContent = '✓ Copied';
                } catch (error) {
                    copyButton.textContent = '✗ Failed';
                    console.error('[tm-menulist] copy failed:', error);
                }
                setTimeout(() => { copyButton.textContent = '⎘ Copy List'; }, 1500);
            });

            const importButton = document.createElement('button');
            importButton.type = 'button';
            importButton.id = 'tm-menulist-import';
            importButton.className = 'tm-menulist-btn';
            importButton.textContent = '⇪ Import List';
            importButton.title = 'Add menu options from a pasted list';
            importButton.addEventListener('click', openImportPanel);

            // Commerce toolbar leads with the Add button; config ends with it
            if (addButton === getConfigAddButton()) addButton.before(copyButton, importButton);
            else toolbar.prepend(copyButton, importButton);
        }

        const observer = new MutationObserver(ensureMenuListButtons);
        const start = () => {
            observer.observe(document.body, { childList: true, subtree: true });
            ensureMenuListButtons();
        };
        if (document.body) start();
        else document.addEventListener('DOMContentLoaded', start, { once: true });
    }

    /******* HELPERS */
    function waitForElement(selector) {
        return new Promise(resolve => {
            const existing = document.querySelector(selector);
            if (existing) return resolve(existing);
            const observer = new MutationObserver(() => {
                const element = document.querySelector(selector);
                if (element) {
                    observer.disconnect();
                    resolve(element);
                }
            });
            observer.observe(document.documentElement, { childList: true, subtree: true });
        });
    }


    // Favicon and site icon customization styles
    GM_addStyle(`
        #tm-icon-picker {
            position: fixed;
            top: 16px;
            right: 56px;
            z-index: 999998;
            display: flex;
            align-items: center;
            gap: 12px;
            padding: 12px;
            background: #242424;
            color: #e2e4ee;
            border: 1px solid #505c7c;
            border-radius: 8px;
            box-shadow: 0 6px 24px rgba(0, 0, 0, 0.45);
            font: 14px 'Nunito', 'Segoe UI', system-ui, sans-serif;
        }
        #tm-icon-picker[hidden] { display: none; }
        #tm-icon-picker img { width: 64px; height: 64px; }
        #tm-icon-picker .tm-icon-fields { display: grid; gap: 6px; }
        #tm-icon-picker label { display: flex; align-items: center; gap: 8px; cursor: pointer; }
        #tm-icon-picker input[type="color"] { width: 28px; height: 22px; padding: 0; border: none; background: none; cursor: pointer; }
        #tm-icon-picker .tm-picker-section { padding: 10px 0; }
        #tm-icon-picker .tm-picker-heading {
            margin-bottom: 8px;
            color: #a5adcb;
            font-size: 11px;
            font-weight: 700;
            text-transform: uppercase;
        }
        #tm-icon-picker .tm-favicon-section { border-bottom: 1px solid #505c7c; }
        #tm-icon-picker .tm-favicon-controls { display: flex; align-items: center; gap: 12px; }
        #tm-icon-picker .tm-variable-section { border-bottom: 1px solid #505c7c; }
        #tm-icon-picker .tm-variable-controls { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
        #tm-icon-picker button {
            justify-self: start;
            padding: 2px 8px;
            font: inherit;
            font-size: 12px;
            color: #8b95d6;
            background: transparent;
            border: 1px solid #8b95d6;
            border-radius: 999px;
            cursor: pointer;
        }
        #tm-icon-picker button:hover { color: #fdff00; border-color: #fdff00; }
        #tm-icon-picker .tm-icon-actions { display: flex; flex-wrap: wrap; gap: 4px; }
        #tm-icon-picker .tm-variable-controls [data-action="reset-variable-colors"] { grid-column: 1 / -1; }
        #tm-icon-picker .tm-icon-apply { color: #1d2130; background: #8b95d6; }
        #tm-icon-picker .tm-icon-apply:hover { color: #1d2130; background: #fdff00; }
    `);

    GM_registerMenuCommand('🎨 Customize Icon & Variable Display', () => {
        if (picker.hidden) openPicker(); else picker.hidden = true;
    });

})();
}

/* ========== admin-quick-links.user.js (v2.0) ========== */
if (window.self === window.top && tmSuiteMatches(["https://*.oraclegovcloud2.com/ords/r/cx-cpq/administration/*", "https://*.oraclegovcloud2.com/*", "https://*.bigmachines.com/ords/r/cx-cpq/administration/*", "https://*.bigmachines.com/*"])) {
(function () {
    'use strict';

    // CPQ areas only: Fusion-embedded hosts also serve non-CPQ apps under
    // /fscmUI (e.g. product-management landing pages) — skip those. See the
    // matching gate in general.user.js for the reasoning.
    if (window.location.pathname.startsWith('/fscmUI/') && !window.location.pathname.includes('/cx-cpq/')) return;

    // Feature toggle (managed from general.user.js "CPQ feature toggles"
    // dialog; shared localStorage store, per site; checked at init only).
    try {
        if (JSON.parse(localStorage.getItem('tmFeatureToggles') || '{}')['quick-links'] === false) return;
    } catch { /* unreadable store = enabled */ }

    // 1. Build the necessary data from what's available on the page (mostly APEX).

    const DETAIL_ABOUT = window.location.href.includes('config-detail-about');
    const COMMERCE_KEYWORDS = ['quote-detail-', 'commerce/analytics', 'steps-diagram?'];
    const COMMERCE_DETAIL = COMMERCE_KEYWORDS.some(keyword => window.location.href.includes(keyword));

    const SITE_NAME = window.location.host.split(".")[0];
    const CONFIG_MEMORY_KEY = `ConfigDir_${SITE_NAME}`;
    const COMMERCE_MEMORY_KEY = `CommerceDir_${SITE_NAME}`;

    const IN_APEX = typeof apex !== 'undefined';

    // Record which LB node served this page so the log viewer can offer node
    // switching/merging without ever having visited the log page on that node.
    // Shared with log-viewer.user.js via localStorage (GM storage is per-script).
    try {
        const nodeValue = document.cookie.split('; ').find(c => c.startsWith('APACHE_LB_NODE='))?.split('=')[1];
        if (nodeValue) {
            const nodeName = decodeURIComponent(nodeValue);
            let knownNodes = [];
            try { knownNodes = JSON.parse(localStorage.getItem('tmKnownNodes') || '[]'); } catch { /* reset */ }
            if (!Array.isArray(knownNodes)) knownNodes = [];
            if (!knownNodes.includes(nodeName)) {
                knownNodes.push(nodeName);
                localStorage.setItem('tmKnownNodes', JSON.stringify(knownNodes));
            }
        }
    } catch { /* cookie/storage unavailable; node recording is best-effort */ }

    // Process trampoline landing: a non-About process quick link routes through
    // the signed quote-detail-about link (which sets the current process
    // server-side), then we redirect to the page the user actually wanted.
    // The target is built here, from the About page's own session, so the page
    // that set the process and the page we open share one session (using the
    // clicking page's session instead yields ORA-01403 / a fresh re-auth).
    (function handleProcessTrampoline() {
        let pending;
        try { pending = JSON.parse(localStorage.getItem('tmProcessTrampoline') || 'null'); } catch { return; }
        if (!pending) return;
        localStorage.removeItem('tmProcessTrampoline');
        if (!pending.page || !/^[a-z0-9-]+$/.test(pending.page) || Date.now() - (pending.ts || 0) > 30000) return;
        const here = new URL(window.location.href);
        if (!here.pathname.endsWith('/quote-detail-about')) return;
        if (here.searchParams.get('current_process_id') !== String(pending.processId)) return;
        const session = here.searchParams.get('session');
        // Carry the original page's own params (deep-link context like
        // processid/documentid) — but never a stale session or checksum.
        const target = new URL(`${here.origin}/ords/r/cx-cpq/administration/${pending.page}`);
        Object.entries(pending.params || {}).forEach(([key, value]) => {
            if (/^[a-z0-9_]+$/i.test(key) && key !== 'session' && key !== 'cs') target.searchParams.set(key, value);
        });
        if (session) target.searchParams.set('session', session);
        window.location.replace(target.toString());
    })();


    // This may be a constant, but keep it dynamic to reflect the current page context.
    // const pId = (window.location.href.match(/(p[0-9]+)_segment_id/) || [])[1];

    // Collect page data into a single object for easy access.
    // let pageData = {};
    // Select elements that have an APEX item ID structure.
    // apex.jQuery("input[id^='P'], select[id^='P'], textarea[id^='P']").each(function () {
    //     let itemId = this.id;
    //     if (itemId) {
    //         // Use apex.item API to safely fetch the value
    //         pageData[itemId] = apex.item(itemId).getValue();
    //     }
    // });


    const CONFIG_DIR = JSON.parse(GM_getValue(CONFIG_MEMORY_KEY, '{"name":"All Products","var":"AllProductFamilies","children":[]}'));

    const COMMERCE_DIR = JSON.parse(GM_getValue(COMMERCE_MEMORY_KEY, '[]'));

    // This contains the full hierarchy on config-detail-about pages.
    // It does not contain variable names, only IDs and names.
    if (IN_APEX) {
        if (apex.item('P225_JSON_DATA')) {
            const PAGE_HIERARCHY = JSON.parse(apex?.item('P225_JSON_DATA')?.getValue() || '[]');
            if (DETAIL_ABOUT && PAGE_HIERARCHY.length > 0) {
                /***********************
                 * Data comes in like so:
                [
                    {
                        type: "Family",
                        children: [
                            {
                                type: "Line",
                                children: [{
                                    type: "Model Header",
                                    children: [{
                                        type: "Model"
                                    }]
                                }]
                            }
                        ]
                    }
                ]
                */

                // This generates the Family -> Line -> Model breadcrumb at the top of the page.
                const BREADCRUMB_DETAILS = apex.item('P0_PRODUCT_FAMILY_BREADCRUMB_LINK').getValue();
                const tmpDoc = document.createElement('div');
                tmpDoc.insertAdjacentHTML('beforeend', BREADCRUMB_DETAILS);
                const breadcrumbLinks = tmpDoc.querySelectorAll('a');

                const PAGE_PRODUCT_FAMILY_VAR = apex.item('PRODUCT_FAMILY').getValue();
                const PAGE_PRODUCT_FAMILY_NAME = breadcrumbLinks[0]?.innerText;
                const PAGE_PROD_LINE_VAR = apex.item('PRODUCT_LINE').getValue();
                const PAGE_PROD_LINE_NAME = breadcrumbLinks[1]?.innerText;
                const PAGE_MODEL_VAR = apex.item('P225_BM_VARIABLE_NAME').getValue();
                const PAGE_MODEL_NAME = apex.item('P225_BM_NAME').getValue();

                // Refresh data with the hierarchy from PAGE_HIERARCHY.
                // CONFIG_DIR.children = PAGE_HIERARCHY;

                const familyInfo = PAGE_HIERARCHY[0];

                let FAMILY_DATA = CONFIG_DIR.children.find(child => child.segId === familyInfo.SegmentID);
                if (!FAMILY_DATA) {
                    CONFIG_DIR.children.push({ children: [] });
                    FAMILY_DATA = CONFIG_DIR.children[CONFIG_DIR.children.length - 1];
                    }
                FAMILY_DATA.name = familyInfo.Name;
                FAMILY_DATA.segId = familyInfo.SegmentID;
                FAMILY_DATA.var = PAGE_PRODUCT_FAMILY_VAR;
                //console.log('Processing family:', familyInfo);
                familyInfo.children.forEach((pLine) => {
                    let lineObj = FAMILY_DATA.children.find(child => child.id === pLine.Id);
                    //console.log('Processing product line:', pLine);
                    if (!lineObj) {
                        lineObj = { children: [], id: pLine.Id };
                        FAMILY_DATA.children.push(lineObj);
                    }
                    lineObj.name = pLine.Name;
                    if (pLine.Name == PAGE_PROD_LINE_NAME) {
                        lineObj.var = PAGE_PROD_LINE_VAR;
                    }

                    // Handle models.
                    pLine.children.forEach((modelHeader) => {
                        // There is an extra layer between line and model.
                        modelHeader.children.forEach((model) => {
                            let modelObj = lineObj.children.find(child => child.id === model.Id);
                            if (!modelObj) {
                                modelObj = { children: [], id: model.Id };
                                lineObj.children.push(modelObj);
                            }
                            modelObj.name = model.Name;
                            if (model.Name == PAGE_MODEL_NAME) {
                                modelObj.var = PAGE_MODEL_VAR;
                            }
                        });
                    });
                });
                GM_setValue(CONFIG_MEMORY_KEY, JSON.stringify(CONFIG_DIR));
                //console.log('Updated History:', CONFIG_DIR);
            }
        }
        if (COMMERCE_DETAIL) {
            const COMMERCE_PROCESS_NAME = apex.item('P15_PROCESS_NAME').getValue() || `Unknown Process Name (${COMMERCE_DIR.length})`;
            const COMMERCE_PROCESS_ID = apex.item('PROCESSID').getValue() || apex.item('P43_PROCESS_ID').getValue();
            const COMMERCE_PROCESS_VAR = apex.item('P15_VARIABLE_NAME').getValue() || apex.item('P43_PROCESS_VARIABLE_NAME').getValue() || apex.item('P43_CURRENT_PROCESS_VARIABLE_NAME').getValue();

            if (COMMERCE_PROCESS_ID && COMMERCE_PROCESS_VAR) {

                let COMMERCE_DATA = COMMERCE_DIR.find(child => child.id === COMMERCE_PROCESS_ID);
                if (!COMMERCE_DATA) {
                    COMMERCE_DIR.push({ id: COMMERCE_PROCESS_ID, name: COMMERCE_PROCESS_NAME, var: COMMERCE_PROCESS_VAR });
                    COMMERCE_DATA = COMMERCE_DIR[COMMERCE_DIR.length - 1];
                }
                if (COMMERCE_PROCESS_NAME.indexOf('Unknown Process Name') === -1) {
                    COMMERCE_DATA.name = COMMERCE_PROCESS_NAME;
                }
                COMMERCE_DATA.var = COMMERCE_PROCESS_VAR;
                GM_setValue(COMMERCE_MEMORY_KEY, JSON.stringify(COMMERCE_DIR));
            }
        }
    }



    // 2. Inject CSS styles.
    GM_addStyle(`
        /* Theme — edit these to restyle the sidebar */
        #tm-sidebar {
            --tm-width: 320px;
            --tm-radius: 8px;
            --tm-font-size: 16px;
            --tm-font: 'Nunito', 'Segoe UI', system-ui, -apple-system, sans-serif;

            --tm-bg: #242424;
            --tm-surface: #282e3c;
            --tm-hover: #2f3647;
            --tm-text: #e2e4ee;
            --tm-muted: #8a93ab;
            --tm-line: #505c7c;
            --tm-on-accent: #1d2130;
            --tm-shadow: rgba(0, 0, 0, 0.45);

            --tm-accent: #8b95d6;
            --tm-accent-hover: #a5adec;
            --tm-accent-soft: rgba(139, 149, 214, 0.18);
            --tm-highlight: #fdff00;
            --tm-on-highlight: #242424;
            --tm-fav: var(--tm-highlight);
            --tm-header-bg: #3c455c;
            --tm-header-text: #e2e4ee;
            --tm-match-bg: rgba(152, 136, 41, 0.55);

            --tm-family: #b3b9f0;
            --tm-family-guide: #505c7c;
            --tm-line-color: #8fc9a3;
            --tm-line-guide: #3d5a4a;
            --tm-model: #c9cfe0;

            /* Per-depth values, overridden on li[data-depth] below */
            --tm-depth-color: var(--tm-text);
            --tm-depth-guide: var(--tm-line);
            --tm-depth-weight: 400;
        }
        #tm-sidebar li[data-depth="1"] { --tm-depth-color: var(--tm-family);     --tm-depth-guide: var(--tm-family-guide); --tm-depth-weight: 700; }
        #tm-sidebar li[data-depth="2"] { --tm-depth-color: var(--tm-line-color); --tm-depth-guide: var(--tm-line-guide);   --tm-depth-weight: 600; }
        #tm-sidebar li[data-depth="3"] { --tm-depth-color: var(--tm-model);      --tm-depth-weight: 400; }

        /* Container */
        #tm-sidebar {
            position: fixed;
            top: 0;
            right: calc(-1 * var(--tm-width));
            width: var(--tm-width);
            height: 100vh;
            box-sizing: border-box;
            display: flex;
            flex-direction: column;
            background: var(--tm-bg);
            color: var(--tm-text);
            font-family: var(--tm-font);
            font-size: var(--tm-font-size);
            line-height: 1.4;
            border-left: 1px solid var(--tm-line);
            box-shadow: -6px 0 24px var(--tm-shadow);
            transition: right 0.3s ease-in-out;
            z-index: 999999;
        }
        #tm-sidebar.open { right: 0; }

        /* Toggle button */
        #tm-sidebar-toggle {
            position: absolute;
            left: -32px;
            top: 20px;
            width: 32px;
            height: 32px;
            display: flex;
            align-items: center;
            justify-content: center;
            background: var(--tm-accent);
            color: var(--tm-on-accent);
            border: none;
            border-radius: 10px 0 0 10px;
            box-shadow: -3px 3px 10px var(--tm-shadow);
            font-size: 16px;
            cursor: grab;
            touch-action: none;
            user-select: none;
        }
        #tm-sidebar-toggle:hover { background: var(--tm-accent-hover); }
        #tm-sidebar-toggle.dragging { cursor: grabbing; }

        /* Error-log + session-refresh popup tabs, pinned under the sidebar toggle */
        #tm-error-log-btn, #tm-session-refresh-btn, #tm-help-btn, #tm-oracle-docs-btn {
            position: absolute;
            left: -26px;
            width: 26px;
            height: 26px;
            display: flex;
            align-items: center;
            justify-content: center;
            background: var(--tm-surface);
            color: var(--tm-text);
            border: 1px solid var(--tm-line);
            border-right: none;
            border-radius: 10px 0 0 10px;
            box-shadow: -3px 3px 10px var(--tm-shadow);
            font-size: 12px;
            cursor: pointer;
            user-select: none;
        }
        #tm-error-log-btn:hover, #tm-session-refresh-btn:hover, #tm-help-btn:hover, #tm-oracle-docs-btn:hover { background: var(--tm-accent); }

        /* Pinned favorite tabs, stacked under the error-log tab */
        .tm-fav-pin {
            position: absolute;
            left: -26px;
            width: 26px;
            height: 26px;
            display: flex;
            align-items: center;
            justify-content: center;
            border: 1px solid var(--tm-line);
            border-right: none;
            border-radius: 10px 0 0 10px;
            box-shadow: -3px 3px 10px var(--tm-shadow);
            font-size: 14px;
            font-weight: 700;
            cursor: pointer;
            user-select: none;
            text-decoration: none;
        }
        .tm-fav-pin:hover { filter: brightness(1.2); text-decoration: none; }
        .tm-pin-btn { opacity: 0.55; }
        .tm-pin-btn.active, .tm-pin-btn:hover { opacity: 1; }
        .tm-pin-color {
            width: 18px;
            height: 18px;
            padding: 0;
            border: 1px solid var(--tm-line);
            border-radius: 4px;
            background: none;
            cursor: pointer;
            flex: none;
        }

        /* Header & content */
        .tm-sidebar-header {
            padding: 18px 20px 14px;
            font-size: 1.1em;
            font-weight: 700;
            color: var(--tm-header-text);
            background: var(--tm-header-bg);
        }
        .tm-sidebar-content {
            flex-grow: 1;
            overflow-y: auto;
        }

        /* Drawers */
        .tm-section { border-bottom: 1px solid var(--tm-line); }
        .tm-section-header {
            display: flex;
            align-items: center;
            gap: 8px;
            width: 100%;
            padding: 10px 18px;
            background: var(--tm-surface);
            color: var(--tm-text);
            border: none;
            font: inherit;
            font-size: 0.8em;
            font-weight: 700;
            letter-spacing: 0.06em;
            text-transform: uppercase;
            text-align: left;
            cursor: pointer;
        }
        .tm-section-header:hover { background: var(--tm-hover); }
        .tm-section-caret {
            color: var(--tm-muted);
            font-size: 9px;
            transition: transform 0.15s;
        }
        .tm-section:not(.collapsed) .tm-section-caret { transform: rotate(90deg); }
        .tm-section-body { padding: 12px 18px 16px; }
        .tm-section.collapsed > .tm-section-body { display: none; }
        .tm-empty-message { display: none; color: var(--tm-muted); font-size: 0.85em; }
        .tm-section.tm-empty .tm-toolbar,
        .tm-section.tm-empty .tm-tree { display: none; }
        .tm-section.tm-empty .tm-empty-message { display: block; }
        .tm-group-label {
            flex: 1;
            color: var(--tm-depth-color);
            font-size: 0.9em;
            font-weight: var(--tm-depth-weight);
            cursor: pointer;
            user-select: none;
        }
        .tm-fav-btn {
            flex: 0 0 auto;
            margin-left: auto;
            padding: 0 2px;
            background: none;
            border: none;
            color: var(--tm-muted);
            font-size: 0.85em;
            cursor: pointer;
            opacity: 0;
        }
        .tm-tree-row:hover > .tm-fav-btn,
        .tm-fav-btn.active,
        .tm-fav-btn:focus-visible { opacity: 1; }
        @media (hover: none) {
            .tm-fav-btn { opacity: 1; }
        }
        .tm-fav-btn.active { color: var(--tm-fav); }
        .tm-fav-btn:hover { color: var(--tm-fav); }
        .tm-custom-form {
            display: grid;
            gap: 6px;
            margin-bottom: 12px;
        }
        .tm-custom-form[hidden] { display: none; }
        .tm-custom-form .tm-search-input { width: 100%; }
        .tm-custom-form button { justify-self: start; width: auto; padding: 6px 10px; }
        .tm-custom-error { color: var(--tm-highlight); font-size: 0.85em; }
        .tm-custom-error:empty { display: none; }
        .tm-delete-btn { margin-left: 0; }
        .tm-tree-row:hover > .tm-delete-btn { opacity: 1; }

        /* Toolbar: search + expand/collapse */
        .tm-toolbar {
            display: flex;
            gap: 6px;
            margin-bottom: 12px;
        }
        .tm-search-input,
        .tm-tree-action {
            box-sizing: border-box;
            background: var(--tm-surface);
            border: 1px solid var(--tm-line);
            border-radius: var(--tm-radius);
            outline: none;
        }
        .tm-search-input {
            flex: 1;
            min-width: 0;
            padding: 6px 10px;
            color: var(--tm-text);
            font-size: 0.9em;
        }
        .tm-search-input:focus {
            border-color: var(--tm-accent);
            box-shadow: 0 0 0 3px var(--tm-accent-soft);
        }
        .tm-tree-action {
            width: 30px;
            color: var(--tm-muted);
            font-size: 14px;
            cursor: pointer;
        }
        .tm-tree-action:hover {
            color: var(--tm-accent);
            border-color: var(--tm-accent);
        }

        /* Tree */
        .tm-tree, .tm-tree ul {
            list-style: none;
            margin: 0;
            padding: 0;
        }
        .tm-tree ul {
            margin-left: 7px;
            padding-left: 14px;
            border-left: 2px solid var(--tm-depth-guide);
        }
        .tm-tree li[data-depth="0"] > ul {
            margin-left: 0;
            padding-left: 0;
            border-left: none;
        }
        .tm-tree li.collapsed > ul,
        .tm-tree li.collapsed > .tm-detail-links,
        .tm-tree li.tm-hidden { display: none; }

        .tm-tree-row {
            display: flex;
            align-items: center;
            gap: 4px;
            padding: 3px 4px;
            border-radius: 6px;
        }
        .tm-tree-row:hover { background: var(--tm-hover); }

        .tm-tree-caret {
            flex: 0 0 16px;
            padding: 0;
            background: none;
            border: none;
            color: var(--tm-muted);
            font-size: 9px;
            cursor: pointer;
            transition: transform 0.15s;
        }
        .tm-tree-caret:disabled { visibility: hidden; }
        .tm-tree li:not(.collapsed) > .tm-tree-row > .tm-tree-caret { transform: rotate(90deg); }

        .tm-tree-row > a,
        .tm-tree-row > .tm-inactive {
            font-size: 0.9em;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .tm-tree-row > a {
            color: var(--tm-depth-color);
            font-weight: var(--tm-depth-weight);
            text-decoration: none;
        }
        .tm-tree-row > a:hover {
            text-decoration: underline;
            text-decoration-color: var(--tm-accent);
        }
        .tm-tree-row > a.tm-current {
            color: var(--tm-highlight);
            font-weight: 700;
        }
        .tm-tree-row > .tm-inactive {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            color: var(--tm-muted);
            font-style: italic;
            cursor: not-allowed;
        }
        .tm-inactive-icon {
            font-size: 0.85em;
            font-style: normal;
        }
        .tm-tree .tm-match {
            padding: 0 2px;
            background: var(--tm-match-bg);
            border-radius: 3px;
        }

        /* Detail page pills: Attrs / Actions / Rules / Flows */
        .tm-detail-links {
            display: flex;
            flex-wrap: nowrap;
            gap: 3px;
            margin: 1px 0 4px 24px;
        }
        .tm-tree li[data-depth="0"] > .tm-detail-links { margin-left: 4px; }
        .tm-detail-links a {
            padding: 1px 6px;
            font-size: 0.68em;
            font-weight: 600;
            line-height: 1.5;
            white-space: nowrap;
            text-decoration: none;
            color: var(--tm-accent);
            background: var(--tm-accent-soft);
            border-radius: 999px;
        }
        .tm-detail-links a:hover {
            color: var(--tm-on-accent);
            background: var(--tm-accent);
        }
        .tm-detail-links a.tm-current {
            color: var(--tm-on-highlight);
            background: var(--tm-highlight);
        }

        .tm-deploy-btn {
            flex: 0 0 auto;
            padding: 0 6px;
            font: inherit;
            font-size: 0.68em;
            font-weight: 600;
            line-height: 1.5;
            color: var(--tm-accent);
            background: transparent;
            border: 1px solid var(--tm-accent);
            border-radius: 999px;
            cursor: pointer;
        }
        .tm-deploy-btn:hover,
        .tm-deploy-btn:focus-visible {
            color: var(--tm-highlight);
            border-color: var(--tm-highlight);
            outline: none;
        }

        /* Push the page's native right-hand drawer (e.g. deployment center) left of the open sidebar */
        .ui-dialog--drawer { transition: right 0.3s ease-in-out; }
        /* px must match --tm-width on #tm-sidebar */
        body:has(#tm-sidebar.open) div.ui-dialog--apex.rw-DrawerDialog--pulloutEnd { right: 320px!important; }
    `);

    // 3. Create DOM structure.
    const sidebar = document.createElement('div');
    sidebar.id = 'tm-sidebar';

    sidebar.innerHTML = `
        <button id="tm-sidebar-toggle">◀</button>
        <div class="tm-sidebar-header">Quick Links</div>
        <div class="tm-sidebar-content">
            <div class="tm-toolbar" style="padding:8px 10px;border-bottom:1px solid var(--tm-line)">
                <input type="search" id="tm-global-search" class="tm-search-input" placeholder="Search all links...">
            </div>
            <section class="tm-section" data-section="admin">
                <button type="button" class="tm-section-header"><span class="tm-section-caret">▶</span>Admin</button>
                <div class="tm-section-body">
                    <div class="tm-toolbar">
                        <button type="button" id="tm-add-link" class="tm-tree-action" title="Add custom link" aria-label="Add custom link">+</button>
                    </div>
                    <form id="tm-custom-form" class="tm-custom-form" hidden>
                        <input class="tm-search-input" name="label" placeholder="Link name" aria-label="Link name">
                        <input class="tm-search-input" name="url" placeholder="URL on this site" aria-label="URL on this site">
                        <span class="tm-custom-error" role="alert"></span>
                        <button type="submit" class="tm-tree-action">Add link</button>
                    </form>
                    <ul id="tm-admin-links" class="tm-tree"></ul>
                </div>
            </section>
            <section class="tm-section" data-section="process">
                <button type="button" class="tm-section-header"><span class="tm-section-caret">▶</span>Process Quick Links</button>
                <div class="tm-section-body">
                    <div class="tm-empty-message">No data yet.  Visit a commerce process page to discover quick links.</div>
                    <ul id="tm-process-links" class="tm-tree"></ul>
                </div>
            </section>
            <section class="tm-section" data-section="config">
                <button type="button" class="tm-section-header"><span class="tm-section-caret">▶</span>Config Quick Links</button>
                <div class="tm-section-body">
                    <div class="tm-empty-message">No data yet.  Visit a configuration detail page (config-detail-.*) to discover quick links.</div>
                    <div class="tm-toolbar">
                        <button type="button" id="tm-expand-all" class="tm-tree-action" title="Expand all">⊞</button>
                        <button type="button" id="tm-collapse-all" class="tm-tree-action" title="Collapse all">⊟</button>
                    </div>
                    <ul id="tm-tree" class="tm-tree"></ul>
                </div>
            </section>
            <section class="tm-section" data-section="pins">
                <button type="button" class="tm-section-header"><span class="tm-section-caret">▶</span>Pinned</button>
                <div class="tm-section-body">
                    <div class="tm-empty-message">Nothing pinned yet — use 📌 on any link.</div>
                    <ul id="tm-pinned-list" class="tm-tree"></ul>
                </div>
            </section>
        </div>
    `;
    document.body.appendChild(sidebar);

    /**
     * This can be hacked to perform regardless of page but it does require a few pieces.  These are what Apex uses to form the url params
     * APP_PAGE_ID = p_flow_step_id = 225 for a model page (seemignly constant across site)
     * APP_ID = p_flow_id (varies per page)
     * APP_SESSION = p_instance (varies per page)
     */
    function deployProductFamily(productFamily) {
        const prevEnv = JSON.stringify(apex.env);
        apex.env.APP_PAGE_ID = 225; // example assignment, adjust as needed
        apex.server.process('getCatalogDefDeploymentCenterURL', {}, {
            dataType: 'text',
            success: function (url) {
                apex.env.APP_PAGE_ID = JSON.parse(prevEnv).APP_PAGE_ID; // restore previous environment
                //this URL will be built to match our desired product family by replacing a url param
                //shape: #action$a-dialog-open?url=...config-deployment-center%3Fp61_prod_fam_var_name%3D<family>%26debug%3DNO%26session%3D<session>%26dialogCs%3D<checksum>&appId=...&pageId=61&tmpl=DRAWER&...

                const updatedFamilyURL = url.replace(/p61_prod_fam_var_name%3D.+?(?=%26)+/, `p61_prod_fam_var_name%3D${encodeURIComponent(productFamily)}`);
                apex.navigation.redirect(updatedFamilyURL);
            }
        });
    }

    // 4. Element and logic wiring.
    const toggleBtn = sidebar.querySelector('#tm-sidebar-toggle');
    const treeContainer = sidebar.querySelector('#tm-tree');
    // One global search box filters every section (admin, process, config, pinned)
    const searchInput = sidebar.querySelector('#tm-global-search');
    const adminLinksContainer = sidebar.querySelector('#tm-admin-links');
    const adminSearchInput = searchInput;
    const processLinksContainer = sidebar.querySelector('#tm-process-links');

    sidebar.querySelector('[data-section="config"]').classList.toggle('tm-empty', !CONFIG_DIR.children?.length);
    sidebar.querySelector('[data-section="process"]').classList.toggle('tm-empty', !COMMERCE_DIR.some(process => process?.id));

    const FAV_PIN_KEY = `favPins_${SITE_NAME}`;
    const DEFAULT_PIN_COLOR = '#8b95d6';
    let favPins = JSON.parse(GM_getValue(FAV_PIN_KEY, '{}'));
    // Pins can be admin links, config nodes (key cfg:<nodeKey>), or process
    // pages (key proc:<pid>:<page>); entries are { kind, color, ... }. v1
    // stored bare color strings for admin pins — normalize those.
    Object.keys(favPins).forEach(key => {
        if (typeof favPins[key] === 'string') favPins[key] = { kind: 'admin', color: favPins[key] };
    });
    function savePins() { GM_setValue(FAV_PIN_KEY, JSON.stringify(favPins)); }

    // Section and process group state persists across pages
    const SECTION_STATE_KEY = `sectionState_${SITE_NAME}`;
    const sectionState = JSON.parse(GM_getValue(SECTION_STATE_KEY, '{}'));
    const expandedProcesses = new Set(Array.isArray(sectionState.processGroups) ? sectionState.processGroups : []);
    function saveSectionState() {
        sectionState.processGroups = [...expandedProcesses];
        delete sectionState.sidebarOpen;
        GM_setValue(SECTION_STATE_KEY, JSON.stringify(sectionState));
    }

    function setSidebarOpen(open) {
        sidebar.classList.toggle('open', open);
        toggleBtn.textContent = open ? '▶' : '◀';
    }

    sidebar.querySelectorAll('.tm-section').forEach(section => {
        const key = section.dataset.section;
        section.classList.toggle('collapsed', !!sectionState[key]);
        section.querySelector('.tm-section-header').addEventListener('click', () => {
            sectionState[key] = section.classList.toggle('collapsed');
            if (key === 'process' && !sectionState[key]) refreshSuggestedProcessLinks();
            saveSectionState();
        });
    });

    sidebar.addEventListener('click', (event) => {
        const link = event.target.closest('a[href]');
        const section = link?.closest('.tm-section');
        if (!section) return;
        section.classList.remove('collapsed');
        sectionState[section.dataset.section] = false;
        const processGroup = link.closest('#tm-process-links > li[data-process-id]');
        if (processGroup) {
            processGroup.classList.remove('collapsed');
            expandedProcesses.add(processGroup.dataset.processId);
        }
        saveSectionState();
    });

    const ORDS = '/ords/r/cx-cpq/administration/';
    const PROCESS_PAGES = [
        ['About', 'quote-detail-about'],
        ['Manage Transaction', 'quote-detail-transaction'],
        ['Manage Transaction Line', 'quote-detail-transaction-line'],
        ['Views and Templates', 'quote-detail-templates'],
        ['Steps', 'steps-diagram']
//        ['Integrations', 'quote-detail-integration']
    ];

    function processHref(page, params = {}) {
        const url = new URL(page, window.location.origin);
        Object.entries(params).forEach(([key, value]) => url.searchParams.set(key, value));
        if (IN_APEX && apex?.env?.APP_SESSION && url.pathname.startsWith('/ords/')) {
            url.searchParams.set('session', apex.env.APP_SESSION);
        }
        return url.pathname + url.search;
    }

    const suggestedProcessLinks = [];

    // The process we're currently "inside" (its pages take plain links already).
    const CURRENT_PROCESS_ID = IN_APEX ? String(
        apex.item('PROCESSID')?.getValue() ||
        apex.item('P43_PROCESS_ID')?.getValue() || '') : '';

    function tmSession() {
        return (IN_APEX && apex?.env?.APP_SESSION) ? String(apex.env.APP_SESSION) : null;
    }

    // Signed quote-detail-about links are only rendered on pages that happen to
    // "suggest" them. Persist them (scoped to the APEX session) so a process
    // stays reachable after navigating away, instead of forcing a trip
    // through the Processes list.
    const SIGNED_LINKS_KEY = `tmSignedProcessLinks_${SITE_NAME}`;
    function loadSignedProcessLinks() {
        const session = tmSession();
        try {
            const data = JSON.parse(localStorage.getItem(SIGNED_LINKS_KEY) || 'null');
            if (data && data.processes && (!session || data.session === session)) return data;
        } catch { /* reset */ }
        return { session, processes: {} };
    }
    let signedLinkStore = loadSignedProcessLinks();

    function signedProcessHref(page, processId) {
        for (const suggestion of document.querySelectorAll('a.rw-AO-SuggestionItem-link[href]')) {
            const url = new URL(suggestion.href, window.location.href);
            if (url.origin !== window.location.origin || url.pathname !== `${ORDS}${page}` || !url.searchParams.get('cs')) continue;
            if (IN_APEX && apex?.env?.APP_SESSION && url.searchParams.get('session') !== String(apex.env.APP_SESSION)) continue;
            const currentId = url.searchParams.get('current_process_id');
            const processParam = url.searchParams.get('processid');
            if ((currentId || processParam) && (!currentId || currentId === String(processId)) &&
                (!processParam || processParam === String(processId))) return suggestion.href;
        }
        return null;
    }

    // Harvest any signed About links on this page into the session-scoped cache.
    (function harvestSignedAboutLinks() {
        signedLinkStore.session = tmSession();
        let changed = false;
        // Scan directly (signedProcessHref requires a known processId).
        for (const suggestion of document.querySelectorAll('a.rw-AO-SuggestionItem-link[href]')) {
            let url;
            try { url = new URL(suggestion.href, window.location.href); } catch { continue; }
            if (url.origin !== window.location.origin || url.pathname !== `${ORDS}quote-detail-about`) continue;
            if (!url.searchParams.get('cs')) continue;
            const session = tmSession();
            if (session && url.searchParams.get('session') && url.searchParams.get('session') !== session) continue;
            const pid = url.searchParams.get('current_process_id');
            if (!pid) continue;
            if (signedLinkStore.processes[pid]?.about !== suggestion.href) {
                signedLinkStore.processes[pid] = { about: suggestion.href };
                changed = true;
            }
        }
        if (changed) {
            try { localStorage.setItem(SIGNED_LINKS_KEY, JSON.stringify(signedLinkStore)); } catch { /* best effort */ }
        }
    })();

    // A signed About link, from the current DOM or the persisted cache. It both
    // navigates in and sets the current process server-side.
    function signedAboutHref(processId) {
        return signedProcessHref('quote-detail-about', processId) ||
            signedLinkStore.processes[String(processId)]?.about || null;
    }

    function makeProcessLink(text, page, processId) {
        const pid = String(processId);
        // Already inside this process: plain (session-only) links work directly.
        if (pid && pid === CURRENT_PROCESS_ID) {
            const a = document.createElement('a');
            a.textContent = text;
            a.href = processHref(`${ORDS}${page}`);
            return a;
        }
        if (page === 'quote-detail-about') {
            const href = signedAboutHref(processId);
            if (href) {
                const a = document.createElement('a');
                a.textContent = text;
                a.href = href;
                return a;
            }
        } else {
            // Rare: a signed link for this exact page is on the current page.
            const direct = signedProcessHref(page, processId);
            if (direct) {
                const a = document.createElement('a');
                a.textContent = text;
                a.href = direct;
                return a;
            }
            // Otherwise trampoline through About, which sets the process, then
            // redirect to the target (see handleProcessTrampoline at the top).
            const about = signedAboutHref(processId);
            if (about) {
                const a = document.createElement('a');
                a.textContent = text;
                a.href = about;
                a.title = `Selects the process, then opens ${text}`;
                a.addEventListener('click', () => {
                    try {
                        localStorage.setItem('tmProcessTrampoline', JSON.stringify({
                            processId: pid, page, ts: Date.now()
                        }));
                    } catch { /* best effort; falls back to landing on About */ }
                });
                return a;
            }
        }
        const span = document.createElement('span');
        span.className = 'tm-inactive';
        span.textContent = text;
        span.title = 'Visit this process once (via Commerce › Processes) to enable direct navigation';
        return span;
    }

    function refreshSuggestedProcessLinks() {
        signedLinkStore = loadSignedProcessLinks();
        suggestedProcessLinks.forEach(({ row, text, page, processId }) => {
            row.replaceChildren(
                makeProcessLink(text, page, processId),
                makePinControls(`proc:${processId}:${page}`, { kind: 'process', text, page, processId: String(processId) })
            );
        });
    }

    COMMERCE_DIR.slice().sort((left, right) => (left.name || '').localeCompare(right.name || '')).forEach(process => {
        if (!process?.id) return;
        const groupLi = document.createElement('li');
        groupLi.dataset.depth = 1;
        groupLi.dataset.processId = String(process.id);
        groupLi.classList.toggle('collapsed', !expandedProcesses.has(groupLi.dataset.processId));
        const row = document.createElement('div');
        row.className = 'tm-tree-row';
        const caret = document.createElement('button');
        caret.type = 'button';
        caret.className = 'tm-tree-caret';
        caret.textContent = '▶';
        const label = document.createElement('span');
        label.className = 'tm-group-label';
        label.textContent = process.name || process.var || String(process.id);
        row.append(caret, label);
        [caret, label].forEach(element => element.addEventListener('click', () => {
            if (groupLi.classList.toggle('collapsed')) {
                expandedProcesses.delete(groupLi.dataset.processId);
            } else {
                expandedProcesses.add(groupLi.dataset.processId);
            }
            saveSectionState();
        }));

        const links = document.createElement('ul');
        const addProcessLink = (text, page, params) => {
            const item = document.createElement('li');
            item.dataset.depth = 3;
            const linkRow = document.createElement('div');
            linkRow.className = 'tm-tree-row';
            const link = document.createElement('a');
            link.href = processHref(page, params);
            link.textContent = text;
            linkRow.append(link);
            item.append(linkRow);
            links.append(item);
        };

        PROCESS_PAGES.forEach(([text, page]) => {
            const item = document.createElement('li');
            item.dataset.depth = 3;
            const linkRow = document.createElement('div');
            linkRow.className = 'tm-tree-row';
            item.append(linkRow);
            links.append(item);
            suggestedProcessLinks.push({ row: linkRow, text, page, processId: process.id });
        });
        // Requires checksum.
        //addProcessLink('Steps', `${ORDS}steps-diagram`, { p500_process_id: process.id });
        // addProcessLink('Formulas', '/cpq/admin/formulas/formula-management.ftl', {
        //     process_id: process.id, process_name: process.name || ''
        // });
        // addProcessLink('Analytics', '/cpq/admin/commerce/analytics/list_analytics.jsp', { process_id: process.id });
        // if (process.var) {
        //     addProcessLink('Shopping Cart', '/cpq/admin/commerce/shopping-cart', { processVarName: process.var });
        // }
        addProcessLink('Quotes', `/fscmUI/redwood/cx-cpq/application/container/quotes`, { process: process.var });
        groupLi.append(row, links);
        processLinksContainer.append(groupLi);
    });
    refreshSuggestedProcessLinks();

    // Host-relative paths; session/checksum params are stripped because they are per-login.
    const DETAIL_NAV = `${ORDS}detail-navigation?clear=239&p239_target_page=`;
    const ADMIN_LINKS = {
        'Legacy Links': [
            ['Util Library', '/cpq/admin/bmllib/list_functions.jsp?_bm_trail_refresh_=true'],
            ['Doc Designer', '/cpq/admin/document-designer'],
            ['Commerce Process', '/cpq/admin/commerce/processes/list_processes.jsp?_bm_trail_refresh_=true']
        ],
        'Products': [
            ['Products', `${ORDS}product-workbench`],
            ['BOM', '/cpq/admin/configuration/admin_bom.jsp'],
            ['Eligibility Rules', '/cpq/admin/pages/productEligibilityList'],
            ['Part Custom Fields', '/cpq/admin/customattributes/list_fields.jsp?ref_type=1'],
            ['Parts', '/cpq/admin/parts/manage_parts.jsp?_bm_trail_refresh_=true'],
            ['Intelligence Portal', `${ORDS}intelligence-portal`]
        ],
        'Configurations': [
            ['Configurations', `${ORDS}config-dashboard`],
            ['Favorites List', '/cpq/admin/ui/branding/commercelist/update_commerce_list.jsp'],
            ['Home Page', '/cpq/admin/homepage/setup_home_page.jsp'],
            // Home Page Flows needs a site-specific dir_id — add it per site via Custom Links
            ['Page Templates', '/cpq/admin/ui/branding/list_templated_pages.jsp']
        ],
        'Prices': [
            ['Prices', '/cpq/admin/pricing/portal'],
            ['Price Models', '/cpq/admin/pricing/models'],
            ['Price Agreements', '/cpq/admin/pricing/agreements'],
            ['Rate Cards', '/cpq/admin/pricing/ratecards'],
            ['Pricing Preview', '/cpq/admin/pricing/preview'],
            ['Pricing Rules', '/cpq/admin/pricing/rules'],
            ['Pricing Attributes', '/cpq/admin/pricing/attributes'],
            ['Agreement Attributes', '/cpq/admin/pricing/agreementAttributes'],
            ['Pricing Matrix Templates', '/cpq/admin/pricing/matrixTemplates'],
            ['Charge Definitions', '/cpq/admin/pricing/chargeDefinitions'],
            ['Pricing Options', '/cpq/admin/pricing/options']
        ],
        'Commerce': [
            ['Processes', `${ORDS}processes`],
            ['Process Invocation', '/cpq/admin/commerce/processes/list_pages.jsp?_bm_trail_refresh_=true'],
            ['Assets', '/cpq/admin/customattributes/list_cust_attrs.jsp?ref_type=5']
        ],
        'Users': [
            ['Users', '/cpq/admin/users/list_users.jsp?_bm_trail_refresh_=true'],
            ['Host Company', '/cpq/admin/company/edit_company.jsp'],
            ['Partner Organizations', '/cpq/admin/company/list_external_companies.jsp'],
            ['Single Sign-On', '/cpq/admin/sso/edit_sso_settings.jsp'],
            ['Groups', `${ORDS}groups`],
            ['Integration Users', `${ORDS}integration-users`]
        ],
        'Integrations': [
            ['Integrations', '/cpq/admin/integration/edit'],
            ['XML Integration', '/cpq/admin/ui/branding/edit_wm_integration_settings.jsp'],
            ['Interface Catalogs', '/cpq/admin/interfaceCatalogs/list_ics_resources.jsp'],
            ['Web Services', '/cpq/admin/webservices/test_soap_api.jsp'],
            ['Accounts', '/cpq/admin/accounts/list_accounts.jsp?_bm_trail_refresh_=true']
        ],
        'Developer Tools & Utilities': [
            ['Data Tables', '/cpq/admin/data-tables'],
            ['Migration', '/fscmUI/redwood/cx-cpq/application/container/migration']
        ],
        'Logs': [
            ['Administration Logs', '/cpq/adminaudit/view_admin_logs.jsp'],
            ['BM Log File (legacy)', '/cpq/admin/log/log_file.jsp?fileName=bm.log'],
            ['Diagnostic Logs', '/fscmUI/redwood/cx-cpq/application/container/diagnostic-logs'],
            ['Diagnostic Logs (API)', '/cpq/rest/v19/errorLog?limit=50&orderby=logTime:desc'],
            ['Error Logs', '/cpq/admin/log/edit_logging_properties.jsp'],
            ['Performance Logs', '/cpq/admin/pages/performanceLogsList']
        ],
        'Development Tools': [
            ['BML Library', '/fscmUI/redwood/cx-cpq/application/container/bml'],
            ['Global Search on BML', '/cpq/admin/scripts/search_script.jsp'],
            ['Developer Toolkit CLI', '/cpq/admin/dev-toolkit/index'],
            ['Performance Reviewer', '/cpq/admin/pages/perfReviewReportsList'],
            ['Implementation Report', '/cpq/admin/pages/custReportsList'],
            ['File Manager', '/cpq/admin/filemanager/list_files.jsp']
        ],
        'Bulk Data Services': [
            ['Download', '/cpq/admin/bulkservices/list_entities.jsp?target=admin-home'],
            ['Download Status', '/cpq/admin/bulkservices/list_download_status.jsp'],
            ['Upload', '/cpq/admin/bulkservices/list_upload_files.jsp?target=admin-home'],
            ['Upload Status', '/cpq/admin/bulkservices/list_upload_status.jsp']
        ],
        'Settings & Preferences': [
            ['Countries And States', '/cpq/admin/address/edit_country.jsp'],
            ['Email Signature', '/cpq/admin/ui/branding/edit_email_signature.jsp'],
            ['Configuration Settings', '/cpq/admin/ui/branding/edit_configuration_settings.jsp'],
            ['Quotes Settings', '/cpq/admin/ui/branding/edit_commerce_settings.jsp'],
            ['Integration Settings', '/cpq/admin/ui/branding/edit_wm_integration_settings.jsp'],
            ['General Settings', '/cpq/admin/ui/branding/edit_site_settings.jsp'],
            ['Text Administration', '/cpq/admin/ui/branding/list_site_text.jsp'],
            ['Lookups', '/cpq/admin/lookups'],
            ['UI Designer', '/cpq/admin/ui-designer/list']
        ],
        'Styles And Templates': [
            ['Global Header Branding', '/cpq/admin/branding/edit'],
            ['Header And Footer', '/cpq/admin/ui/branding/edit_header_footer.jsp'],
            ['Navigation Menus', '/cpq/admin/navigation/list_navigations.jsp'],
            ['Stylesheet', '/cpq/admin/ui/branding/edit_site_branding.jsp'],
            ['Custom Fonts', '/fscmUI/redwood/cx-cpq/application/container/setup/custom-fonts-list']
        ]
    };

    function adminHref(path) {
        if (!path.startsWith('/ords/') || (IN_APEX && !apex?.env?.APP_SESSION)) return path;
        const url = new URL(path, window.location.origin);
        if (IN_APEX) url.searchParams.set('session', apex?.env.APP_SESSION);
        return url.pathname + url.search;
    }

    const FAV_KEY = `adminFavorites_${SITE_NAME}`;
    const FAV_GROUP = 'Favorites';
    // Pinned favorites ride as colored side tabs under the toggle, like the
    // error-log tab. { [linkKey]: '#rrggbb' } — presence means pinned.
    const CUSTOM_GROUP = 'Custom Links';
    const CUSTOM_KEY = `customLinks_${SITE_NAME}`;
    let customLinks = JSON.parse(GM_getValue(CUSTOM_KEY, '[]'));
    let adminFavorites = JSON.parse(GM_getValue(FAV_KEY, '[]'));
    // Display-name overrides for standard links: the link's key (and thus
    // favorites/pins) keeps the ORIGINAL name; only what's shown changes.
    const LINK_RENAME_KEY = `linkRenames_${SITE_NAME}`;
    let linkRenames = JSON.parse(GM_getValue(LINK_RENAME_KEY, '{}'));
    const displayText = (key, fallback) => linkRenames[key] || fallback;
    const expandedGroups = new Set();
    const customForm = sidebar.querySelector('#tm-custom-form');

    function customPath(value) {
        const url = new URL(value, window.location.origin);
        if (!value.startsWith('/') && !/^https?:\/\//i.test(value) || !['http:', 'https:'].includes(url.protocol)) {
            throw new Error('Enter an HTTP(S) URL or a path starting with /.');
        }
        return url.origin === window.location.origin ? url.pathname + url.search + url.hash : url.href;
    }

    const linkKey = (category, text) => `${category}|${text}`;
    const isCurrentPath = (path) => new URL(path, window.location.origin).pathname === window.location.pathname;

    const ADMIN_ITEMS = new Map();
    Object.entries(ADMIN_LINKS).forEach(([category, links]) => {
        links.forEach(([text, path]) => {
            ADMIN_ITEMS.set(linkKey(category, text), { category, text, path });
            if (isCurrentPath(path)) expandedGroups.add(category);
        });
    });
    customLinks.forEach(({ text, path }) => {
        ADMIN_ITEMS.set(linkKey(CUSTOM_GROUP, text), { category: CUSTOM_GROUP, text, path });
    });

    sidebar.querySelector('#tm-add-link').addEventListener('click', () => {
        customForm.hidden = !customForm.hidden;
        if (!customForm.hidden) customForm.elements.label.focus();
    });

    customForm.addEventListener('submit', (event) => {
        event.preventDefault();
        const text = customForm.elements.label.value.trim();
        const urlValue = customForm.elements.url.value.trim();
        const error = customForm.querySelector('.tm-custom-error');
        try {
            if (!text) {
                throw new Error('Enter a link name.');
            }
            if (!urlValue) {
                throw new Error('Enter a URL.');
            }
            if (customLinks.some(link => link.text.toLowerCase() === text.toLowerCase())) {
                throw new Error('Enter a unique link name.');
            }
            const path = customPath(urlValue);
            customLinks.push({ text, path });
            ADMIN_ITEMS.set(linkKey(CUSTOM_GROUP, text), { category: CUSTOM_GROUP, text, path });
            GM_setValue(CUSTOM_KEY, JSON.stringify(customLinks));
            expandedGroups.add(CUSTOM_GROUP);
            error.textContent = '';
            customForm.reset();
            customForm.hidden = true;
            renderAdminLinks();
        } catch (validationError) {
            error.textContent = validationError.message;
        }
    });

    function deleteCustomLink(text) {
        const key = linkKey(CUSTOM_GROUP, text);
        customLinks = customLinks.filter(link => link.text !== text);
        adminFavorites = adminFavorites.filter(favorite => favorite !== key);
        ADMIN_ITEMS.delete(key);
        GM_setValue(CUSTOM_KEY, JSON.stringify(customLinks));
        GM_setValue(FAV_KEY, JSON.stringify(adminFavorites));
        if (key in favPins) {
            delete favPins[key];
            GM_setValue(FAV_PIN_KEY, JSON.stringify(favPins));
            renderPinnedFavorites();
        }
        renderAdminLinks();
    }

    // Standard links keep their identity; only the shown name changes.
    function renameStandardLink(key, originalText) {
        const value = prompt(`Display name for "${originalText}" (leave as original to reset):`,
            linkRenames[key] || originalText);
        if (value === null) return;
        const trimmed = value.trim();
        if (!trimmed || trimmed === originalText) delete linkRenames[key];
        else linkRenames[key] = trimmed;
        GM_setValue(LINK_RENAME_KEY, JSON.stringify(linkRenames));
        renderAdminLinks();
        renderPinnedFavorites();
    }

    // Custom links are edited in place (name and/or URL); a rename changes the
    // link's key, so favorites and pins are remapped to follow it.
    function editCustomLink(text) {
        const link = customLinks.find(candidate => candidate.text === text);
        if (!link) return;
        const newName = prompt('Link name:', link.text);
        if (newName === null) return;
        const newUrl = prompt('URL on this site:', link.path);
        if (newUrl === null) return;
        const trimmedName = newName.trim() || link.text;
        let path;
        try {
            path = customPath(newUrl.trim() || link.path);
        } catch (validationError) {
            alert(validationError.message);
            return;
        }
        if (trimmedName.toLowerCase() !== link.text.toLowerCase()
            && customLinks.some(candidate => candidate !== link && candidate.text.toLowerCase() === trimmedName.toLowerCase())) {
            alert('Enter a unique link name.');
            return;
        }
        const oldKey = linkKey(CUSTOM_GROUP, link.text);
        const newKey = linkKey(CUSTOM_GROUP, trimmedName);
        link.text = trimmedName;
        link.path = path;
        GM_setValue(CUSTOM_KEY, JSON.stringify(customLinks));
        ADMIN_ITEMS.delete(oldKey);
        ADMIN_ITEMS.set(newKey, { category: CUSTOM_GROUP, text: trimmedName, path });
        if (oldKey !== newKey) {
            adminFavorites = adminFavorites.map(key => (key === oldKey ? newKey : key));
            GM_setValue(FAV_KEY, JSON.stringify(adminFavorites));
            if (favPins[oldKey]) {
                favPins[newKey] = favPins[oldKey];
                delete favPins[oldKey];
                savePins();
            }
        }
        renderAdminLinks();
        renderPinnedFavorites();
    }

    function toggleFavorite(key) {
        const removing = adminFavorites.includes(key);
        adminFavorites = removing
            ? adminFavorites.filter(k => k !== key)
            : [...adminFavorites, key];
        GM_setValue(FAV_KEY, JSON.stringify(adminFavorites));
        if (removing && key in favPins) {
            delete favPins[key];
            GM_setValue(FAV_PIN_KEY, JSON.stringify(favPins));
            renderPinnedFavorites();
        }
        renderAdminLinks();
    }

    // Auto-color for new pins: read the hues already in use, find the widest
    // gap on the hue wheel, and take its midpoint — so a new pin always lands
    // in the least-occupied part of the spectrum (inferred, not predefined).
    function hueOfHex(hex) {
        const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        if (max === min) return null; // grayscale carries no hue
        const d = max - min;
        let hue;
        if (max === r) hue = ((g - b) / d) % 6;
        else if (max === g) hue = (b - r) / d + 2;
        else hue = (r - g) / d + 4;
        return (hue * 60 + 360) % 360;
    }

    function hslToHex(h, s, l) {
        const f = n => {
            const k = (n + h / 30) % 12;
            const c = l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
            return Math.round(c * 255).toString(16).padStart(2, '0');
        };
        return `#${f(0)}${f(8)}${f(4)}`;
    }

    function nextPinColor() {
        const hues = Object.values(favPins)
            .map(entry => hueOfHex(entry.color || DEFAULT_PIN_COLOR))
            .filter(hue => hue !== null)
            .sort((a, b) => a - b);
        if (!hues.length) return DEFAULT_PIN_COLOR;
        let bestStart = hues[hues.length - 1];
        let bestGap = hues[0] + 360 - bestStart; // wrap-around gap
        for (let i = 1; i < hues.length; i++) {
            const gap = hues[i] - hues[i - 1];
            if (gap > bestGap) {
                bestGap = gap;
                bestStart = hues[i - 1];
            }
        }
        // Saturation/lightness in the same range as the existing palette
        return hslToHex((bestStart + bestGap / 2) % 360, 0.48, 0.62);
    }

    function togglePin(key, entry) {
        if (key in favPins) delete favPins[key];
        else favPins[key] = { color: nextPinColor(), kind: 'admin', ...entry };
        savePins();
        renderPinnedFavorites();
        renderAdminLinks();
        renderConfigTree();
        refreshSuggestedProcessLinks();
    }

    function setPinColor(key, color) {
        if (favPins[key]) favPins[key].color = color;
        savePins();
        renderPinnedFavorites();
    }

    // Shared pin toggle + color picker controls for any link row
    function makePinControls(key, entry) {
        const fragment = document.createDocumentFragment();
        const pinned = key in favPins;
        const pin = document.createElement('button');
        pin.type = 'button';
        pin.className = 'tm-fav-btn tm-pin-btn';
        pin.classList.toggle('active', pinned);
        pin.textContent = '📌';
        pin.title = pinned ? 'Unpin from sidebar tabs' : 'Pin as a sidebar tab';
        pin.addEventListener('click', () => togglePin(key, entry));
        fragment.append(pin);
        if (pinned) {
            const colorInput = document.createElement('input');
            colorInput.type = 'color';
            colorInput.className = 'tm-pin-color';
            colorInput.value = favPins[key].color || DEFAULT_PIN_COLOR;
            colorInput.title = 'Pin tab color';
            colorInput.addEventListener('input', () => setPinColor(key, colorInput.value));
            fragment.append(colorInput);
        }
        return fragment;
    }

    function buildAdminGroup(name, items, isFavorites) {
        const groupLi = document.createElement('li');
        groupLi.dataset.depth = 1;
        groupLi.dataset.group = name;
        if (!isFavorites && !expandedGroups.has(name)) groupLi.classList.add('collapsed');

        const row = document.createElement('div');
        row.className = 'tm-tree-row';
        const caret = document.createElement('button');
        caret.className = 'tm-tree-caret';
        caret.type = 'button';
        caret.textContent = '▶';
        const label = document.createElement('span');
        label.className = 'tm-group-label';
        label.textContent = isFavorites ? `★ ${name}` : name;
        row.append(caret, label);

        if (isFavorites) {
            caret.remove();
        } else {
            [caret, label].forEach(el => el.addEventListener('click', () => {
                const collapsed = groupLi.classList.toggle('collapsed');
                collapsed ? expandedGroups.delete(name) : expandedGroups.add(name);
            }));
        }

        const ul = document.createElement('ul');
        items.forEach(({ category, text, path }) => {
            const key = linkKey(category, text);
            const li = document.createElement('li');
            li.dataset.depth = 3;
            const shown = category === CUSTOM_GROUP ? text : displayText(key, text);
            li.dataset.search = `${text} ${shown} ${category}`.toLowerCase();

            const linkRow = document.createElement('div');
            linkRow.className = 'tm-tree-row';
            const a = document.createElement('a');
            a.href = adminHref(path);
            a.textContent = shown;
            a.title = (isFavorites ? `${category} › ${shown}` : shown)
                + (shown !== text ? ` (originally "${text}")` : '');
            if (isCurrentPath(path)) a.classList.add('tm-current');

            const fav = document.createElement('button');
            fav.type = 'button';
            fav.className = 'tm-fav-btn';
            fav.classList.toggle('active', isFavorites);
            fav.textContent = isFavorites ? '★' : '☆';
            fav.title = isFavorites ? 'Remove from favorites' : 'Add to favorites';
            fav.addEventListener('click', () => toggleFavorite(key));

            const edit = document.createElement('button');
            edit.type = 'button';
            edit.className = 'tm-fav-btn tm-edit-btn';
            edit.textContent = '✎';
            edit.title = category === CUSTOM_GROUP ? 'Edit link name / URL' : 'Rename link';
            edit.addEventListener('click', () => (category === CUSTOM_GROUP
                ? editCustomLink(text)
                : renameStandardLink(key, text)));

            linkRow.append(a, fav, edit, makePinControls(key, { kind: 'admin' }));
            if (category === CUSTOM_GROUP) {
                const remove = document.createElement('button');
                remove.type = 'button';
                remove.className = 'tm-fav-btn tm-delete-btn';
                remove.textContent = '×';
                remove.title = `Delete ${text}`;
                remove.setAttribute('aria-label', `Delete ${text}`);
                remove.addEventListener('click', () => deleteCustomLink(text));
                linkRow.append(remove);
            }
            li.appendChild(linkRow);
            ul.appendChild(li);
        });

        groupLi.append(row, ul);
        return groupLi;
    }

    function renderAdminLinks() {
        adminLinksContainer.replaceChildren();

        const favItems = adminFavorites.map(key => ADMIN_ITEMS.get(key)).filter(Boolean);
        if (favItems.length) adminLinksContainer.appendChild(buildAdminGroup(FAV_GROUP, favItems, true));

        Object.entries(ADMIN_LINKS).forEach(([category, links]) => {
            const items = links
                .filter(([text]) => !adminFavorites.includes(linkKey(category, text)))
                .map(([text]) => ADMIN_ITEMS.get(linkKey(category, text)));
            if (items.length) adminLinksContainer.appendChild(buildAdminGroup(category, items, false));
        });
        const customItems = customLinks
            .filter(({ text }) => !adminFavorites.includes(linkKey(CUSTOM_GROUP, text)))
            .map(({ text }) => ADMIN_ITEMS.get(linkKey(CUSTOM_GROUP, text)));
        if (customItems.length) adminLinksContainer.appendChild(buildAdminGroup(CUSTOM_GROUP, customItems, false));

        applyAdminFilter();
    }

    function applyAdminFilter() {
        const query = adminSearchInput.value.trim().toLowerCase();
        adminLinksContainer.querySelectorAll(':scope > li').forEach(groupLi => {
            const name = groupLi.dataset.group;
            const groupMatch = !!query && name.toLowerCase().includes(query);
            let anyVisible = false;

            groupLi.querySelectorAll(':scope > ul > li').forEach(li => {
                const selfMatch = !!query && li.dataset.search.includes(query);
                const visible = !query || groupMatch || selfMatch;
                li.classList.toggle('tm-hidden', !visible);
                li.querySelector('a').classList.toggle('tm-match', selfMatch);
                if (visible) anyVisible = true;
            });

            groupLi.classList.toggle('tm-hidden', !anyVisible);
            if (query) {
                groupLi.classList.remove('collapsed');
            } else if (name !== FAV_GROUP) {
                groupLi.classList.toggle('collapsed', !expandedGroups.has(name));
            }
        });
    }

    adminSearchInput.addEventListener('input', applyAdminFilter);
    renderAdminLinks();

    const BASE_PATH = '/ords/r/cx-cpq/administration/';
    const URL_PARAMS = new URLSearchParams(window.location.search);

    function buildUrl(page, params) {
        const query = new URLSearchParams(params);
        if (IN_APEX && apex?.env?.APP_SESSION) query.set('session', apex.env.APP_SESSION);
        const qs = query.toString();
        // query.set('debug', 'LEVEL2');
        //console.log('Building URL with params:', qs, 'for page:', page);
        return `${BASE_PATH}${page}${qs ? '?' + qs : ''}`;
    }

    // depth: 0 = root, 1 = family, 2 = line, 3 = model
    function getNodeUrl(node, depth, family, line) {
        switch (depth) {
            case 0:
                return buildUrl('config-dashboard', {});
            case 1:
                return buildUrl('config-detail-about', { product_family: node.var });
            case 2:
                return buildUrl('config-detail-about', { product_family: family.var, product_line: node.var });
            default:
                return buildUrl('config-detail-about', { product_family: family.var, product_line: line.var, model: node.var });
        }
    }

    const DETAIL_PAGES = [
        { label: 'Attrs', page: 'config-detail-attributes' },
        //{ label: 'Actions', page: 'config-detail-actions' },
        { label: 'Rules', page: 'config-detail-rules' },
        { label: 'Flows', page: 'config-detail-flows' }
    ];

    // Returns null when a required variable name hasn't been captured yet
    function getDetailParams(node, depth, family, line) {
        switch (depth) {
            case 0:
                return node.var ? { product_family: node.var } : null;
            case 1:
                return node.var ? { product_family: node.var } : null;
            case 2:
                return family?.var && node.var ? { product_family: family.var, product_line: node.var } : null;
            default:
                return family?.var && line?.var && node.var
                    ? { product_family: family.var, product_line: line.var, model: node.var }
                    : null;
        }
    }

    function isCurrentParams(params) {
        return ['product_family', 'product_line', 'model'].every(key => (params[key] || null) === URL_PARAMS.get(key));
    }

    function isCurrentNode(node, depth) {
        if (DETAIL_ABOUT) return depth === 3 && !!node.var && node.var === URL_PARAMS.get('model');
        const pId = URL_PARAMS.get('p215_id');
        if (!pId) return false;
        if (depth === 1) return String(node.segId) === pId;
        return depth > 1 && String(node.id) === pId;
    }

    // Config favorites are per-site, since CONFIG_DIR is per-site
    const CONFIG_FAV_KEY = `ConfigFavorites_${SITE_NAME}`;
    let configFavorites = JSON.parse(GM_getValue(CONFIG_FAV_KEY, '[]'));

    const nodeKey = (node, depth) => `${depth}:${node.segId ?? node.id ?? node.var}`;

    const CONFIG_INDEX = new Map();
    (function indexNode(node, depth, family, line, trail) {
        const path = depth > 0 ? [...trail, node.name || node.var] : [];
        CONFIG_INDEX.set(nodeKey(node, depth), { node, depth, family, line, path });
        (node.children || []).forEach(child => indexNode(
            child, depth + 1,
            depth === 1 ? node : family,
            depth === 2 ? node : line,
            path
        ));
    })(CONFIG_DIR, 0, null, null, []);

    function toggleConfigFavorite(key) {
        configFavorites = configFavorites.includes(key)
            ? configFavorites.filter(k => k !== key)
            : [...configFavorites, key];
        GM_setValue(CONFIG_FAV_KEY, JSON.stringify(configFavorites));
        renderConfigTree();
    }

    function renderConfigTree() {
        const expanded = new Set(
            [...treeContainer.querySelectorAll('li[data-key]:not(.collapsed)')].map(li => li.dataset.key)
        );
        treeContainer.replaceChildren();

        const favEntries = configFavorites.map(key => CONFIG_INDEX.get(key)).filter(Boolean);
        if (favEntries.length) {
            const favLi = document.createElement('li');
            favLi.dataset.depth = 0;
            favLi.dataset.favorites = 'true';
            favLi.dataset.search = '';
            favLi.dataset.defaultCollapsed = 'false';
            const row = document.createElement('div');
            row.className = 'tm-tree-row';
            const label = document.createElement('span');
            label.className = 'tm-group-label';
            label.textContent = '★ Favorites';
            row.append(label);
            const favUl = document.createElement('ul');
            favLi.append(row, favUl);
            treeContainer.appendChild(favLi);

            favEntries.forEach(({ node, depth, family, line, path }) => {
                renderNode(node, depth, favUl, family, line, depth === 3);
                const favLink = favUl.lastElementChild.querySelector(':scope > .tm-tree-row > a, :scope > .tm-tree-row > .tm-inactive');
                favLink.title = path.join(' › ');
            });
        }

        renderNode(CONFIG_DIR, 0, treeContainer, null, null);

        treeContainer.querySelectorAll('li[data-key]').forEach(li => {
            if (expanded.has(li.dataset.key)) li.classList.remove('collapsed');
        });
        if (searchInput.value.trim()) applyConfigFilter();
    }

    // Returns true if this node or a descendant is the current page, so that path stays expanded
    // pinned: always expanded with no caret (favorited models)
    function renderNode(node, depth, parentUl, family, line, pinned = false) {
        const li = document.createElement('li');
        const row = document.createElement('div');
        row.className = 'tm-tree-row';

        const caret = document.createElement('button');
        caret.className = 'tm-tree-caret';
        caret.type = 'button';
        caret.textContent = '▶';

        const label = node.name || node.var || String(node.id ?? node.segId ?? '');
        const detailParams = getDetailParams(node, depth, family, line);
        // Root always links to the dashboard; other levels need the full var chain
        const isActive = depth === 0 || !!detailParams;

        let link;
        if (isActive) {
            link = document.createElement('a');
            link.href = getNodeUrl(node, depth, family, line);
            link.textContent = label;
            link.title = label;
        } else {
            link = document.createElement('span');
            link.className = 'tm-inactive';
            link.title = `${label} — variable name not captured yet; visit its About page to enable`;
            const icon = document.createElement('span');
            icon.className = 'tm-inactive-icon';
            icon.textContent = '⊘';
            link.append(icon, document.createTextNode(label));
        }

        li.dataset.search = `${node.name || ''} ${node.var || ''}`.toLowerCase();
        li.dataset.depth = depth;
        li.dataset.key = nodeKey(node, depth);
        if (depth > 0 && !pinned) row.append(caret);
        row.append(link);
        if (depth === 1 && IN_APEX) {
            const deploy = document.createElement('button');
            deploy.type = 'button';
            deploy.className = 'tm-deploy-btn';
            deploy.textContent = 'Deploy';
            deploy.title = `Deploy ${label}`;
            deploy.addEventListener('click', () => deployProductFamily(node.var));
            row.append(deploy);
        }
        if (depth > 0) {
            const isFav = configFavorites.includes(li.dataset.key);
            const fav = document.createElement('button');
            fav.type = 'button';
            fav.className = 'tm-fav-btn';
            fav.classList.toggle('active', isFav);
            fav.textContent = isFav ? '★' : '☆';
            fav.title = isFav ? 'Remove from favorites' : 'Add to favorites';
            fav.addEventListener('click', () => toggleConfigFavorite(li.dataset.key));
            row.append(fav);
            if (isActive) row.append(makePinControls(`cfg:${li.dataset.key}`, { kind: 'config' }));
        }
        li.appendChild(row);
        parentUl.appendChild(li);

        const isCurrent = isCurrentNode(node, depth);
        if (isCurrent) link.classList.add('tm-current');

        let onDetailPage = false;
        if (detailParams) {
            const detailRow = document.createElement('div');
            detailRow.className = 'tm-detail-links';
            const paramsMatch = isCurrentParams(detailParams);
            DETAIL_PAGES.forEach(({ label, page }) => {
                const a = document.createElement('a');
                a.href = buildUrl(page, detailParams);
                a.textContent = label;
                if (paramsMatch && window.location.pathname.endsWith(page)) {
                    a.classList.add('tm-current');
                    onDetailPage = true;
                }
                detailRow.appendChild(a);
            });
            li.appendChild(detailRow);
        }

        const children = node.children || [];
        let containsCurrent = onDetailPage;
        if (children.length) {
            const childUl = document.createElement('ul');
            li.appendChild(childUl);
            const nextFamily = depth === 1 ? node : family;
            const nextLine = depth === 2 ? node : line;
            children
                .filter(child => !configFavorites.includes(nodeKey(child, depth + 1)))
                .sort((a, b) => (a.name || '').localeCompare(b.name || ''))
                .forEach(child => {
                    if (renderNode(child, depth + 1, childUl, nextFamily, nextLine)) containsCurrent = true;
                });
        }

        if (depth > 0 && (children.length || detailParams)) {
            caret.addEventListener('click', () => li.classList.toggle('collapsed'));
        } else {
            caret.disabled = true;
        }

        if (pinned) li.dataset.pinned = 'true';
        if (depth > 0 && !pinned && !containsCurrent) li.classList.add('collapsed');
        li.dataset.defaultCollapsed = li.classList.contains('collapsed');
        return isCurrent || containsCurrent;
    }

    renderConfigTree();

    // Returns whether this li or a descendant matches; ancestors of matches are expanded
    function filterNode(li, query, ancestorMatched) {
        const selfMatch = !!query && li.dataset.search.includes(query);
        let descendantMatch = false;
        li.querySelectorAll(':scope > ul > li').forEach(child => {
            if (filterNode(child, query, ancestorMatched || selfMatch)) descendantMatch = true;
        });

        const label = li.querySelector(':scope > .tm-tree-row > a, :scope > .tm-tree-row > .tm-inactive, :scope > .tm-tree-row > .tm-group-label');
        label.classList.toggle('tm-match', selfMatch);

        if (!query) {
            li.classList.remove('tm-hidden');
            li.classList.toggle('collapsed', li.dataset.defaultCollapsed === 'true');
            return false;
        }

        const isRoot = li.parentElement === treeContainer;
        const alwaysShown = isRoot && !li.dataset.favorites;
        li.classList.toggle('tm-hidden', !(alwaysShown || selfMatch || descendantMatch || ancestorMatched));
        li.classList.toggle('collapsed', !isRoot && !li.dataset.pinned && !descendantMatch);
        return selfMatch || descendantMatch;
    }

    function applyConfigFilter() {
        const query = searchInput.value.trim().toLowerCase();
        treeContainer.querySelectorAll(':scope > li').forEach(li => filterNode(li, query, false));
    }

    searchInput.addEventListener('input', applyConfigFilter);

    // The global box also filters the process and pinned sections, and pops
    // sections open while a query is active (restoring saved state on clear).
    function applyPinnedFilter() {
        const query = searchInput.value.trim().toLowerCase();
        sidebar.querySelectorAll('#tm-pinned-list > li').forEach(li =>
            li.classList.toggle('tm-hidden', !!query && !(li.dataset.search || '').includes(query)));
    }

    function applyProcessFilter() {
        const query = searchInput.value.trim().toLowerCase();
        processLinksContainer.querySelectorAll(':scope > li[data-process-id]').forEach(groupLi => {
            const name = (groupLi.querySelector('.tm-group-label')?.textContent || '').toLowerCase();
            const groupMatch = !!query && name.includes(query);
            let anyVisible = false;
            groupLi.querySelectorAll(':scope > ul > li').forEach(li => {
                const selfMatch = !!query && li.textContent.toLowerCase().includes(query);
                const visible = !query || groupMatch || selfMatch;
                li.classList.toggle('tm-hidden', !visible);
                if (visible) anyVisible = true;
            });
            groupLi.classList.toggle('tm-hidden', !!query && !(anyVisible || groupMatch));
            if (query) groupLi.classList.remove('collapsed');
            else groupLi.classList.toggle('collapsed', !expandedProcesses.has(groupLi.dataset.processId));
        });
    }

    searchInput.addEventListener('input', () => {
        applyProcessFilter();
        applyPinnedFilter();
        const query = searchInput.value.trim();
        sidebar.querySelectorAll('.tm-section').forEach(section => {
            if (query) section.classList.remove('collapsed');
            else section.classList.toggle('collapsed', !!sectionState[section.dataset.section]);
        });
    });

    sidebar.querySelector('#tm-expand-all').addEventListener('click', () => {
        treeContainer.querySelectorAll('li').forEach(li => li.classList.remove('collapsed'));
    });

    sidebar.querySelector('#tm-collapse-all').addEventListener('click', () => {
        treeContainer.querySelectorAll('li:not([data-depth="0"]):not([data-pinned])').forEach(li => li.classList.add('collapsed'));
    });

    // Toggle button: vertical drag to reposition, click to open/close
    const TOGGLE_POS_KEY = `toggleTop_${SITE_NAME}`;
    const DRAG_THRESHOLD = 4;

    function clampTop(top) {
        return Math.max(0, Math.min(window.innerHeight - toggleBtn.offsetHeight, top));
    }

    // Log tab rides along under the (draggable) sidebar toggle.
    const errorLogBtn = document.createElement('button');
    errorLogBtn.type = 'button';
    errorLogBtn.id = 'tm-error-log-btn';
    errorLogBtn.textContent = '📜';
    // Opens the Diagnostic Logs (API) viewer — it superseded the legacy
    // log_file.jsp viewer (which is now a default-off feature toggle; its
    // page only renders via the viewer's POST, so linking it raw is useless).
    errorLogBtn.title = 'Open Diagnostic Logs (API) in a new tab';
    errorLogBtn.setAttribute('aria-label', errorLogBtn.title);
    errorLogBtn.addEventListener('click', () => {
        window.open('/cpq/rest/v19/errorLog?limit=50&orderby=logTime:desc', '_blank');
    });
    sidebar.appendChild(errorLogBtn);

    // Session re-establish tab: the APEX session (URL `session` param) dies
    // independently of the /cpq REST session — a page can throw session
    // errors while REST probes report healthy. Opening the same page WITHOUT
    // the stale session/cs params routes through auth and mints a fresh APEX
    // session in a new tab (this tab's unsaved state stays untouched). On
    // non-APEX pages it opens a /cpq page to refresh the JSP/SSO side.
    const sessionRefreshBtn = document.createElement('button');
    sessionRefreshBtn.type = 'button';
    sessionRefreshBtn.id = 'tm-session-refresh-btn';
    sessionRefreshBtn.textContent = '⟳';
    sessionRefreshBtn.title = 'Re-establish session (opens this page with a fresh session in a new tab)';
    sessionRefreshBtn.setAttribute('aria-label', sessionRefreshBtn.title);
    sessionRefreshBtn.addEventListener('click', () => {
        let target;
        const url = new URL(window.location.href);
        const processScoped = /\/quote-detail-|steps-diagram/.test(url.pathname)
            || url.searchParams.has('processid') || url.searchParams.has('current_process_id');
        if (processScoped) {
            // First choice: the page lost its process but the session may be
            // fine — re-enter via the quick-links trampoline: navigate (same
            // tab; the trampoline rides sessionStorage) to the harvested
            // signed About link, which re-sets the process, then bounce back
            // to this page alias with its deep-link params restored.
            const processId = CURRENT_PROCESS_ID
                || url.searchParams.get('processid')
                || url.searchParams.get('current_process_id');
            const signedAbout = processId && signedAboutHref(processId);
            if (signedAbout) {
                const params = {};
                url.searchParams.forEach((value, key) => {
                    if (key !== 'session' && key !== 'cs') params[key] = value;
                });
                localStorage.setItem('tmProcessTrampoline', JSON.stringify({
                    processId: String(processId),
                    page: url.pathname.split('/').pop(),
                    params,
                    ts: Date.now()
                }));
                window.location.href = signedAbout;
                return;
            }
            // No signed link for this process (or unknown process): a fresh
            // APEX session has NO current process — reopening a process-scoped
            // page in it yields ORA-01403, and signed (cs) links can't cross
            // sessions. Land on the Redwood processes page instead: one
            // drill-in re-sets the process and re-arms the quick links.
            target = `${window.location.origin}${ORDS}processes`;
        } else if (window.location.pathname.includes('/ords/')) {
            url.searchParams.delete('session');
            url.searchParams.delete('cs');
            target = url.toString();
        } else {
            target = `${window.location.origin}/cpq/commerce/display_company_profile.jsp?_bm_trail_refresh_=true`;
        }
        window.open(target, '_blank');
    });
    sidebar.appendChild(sessionRefreshBtn);

    function sideTabEnabled(id) {
        try { return JSON.parse(localStorage.getItem('tmFeatureToggles') || '{}')[id] !== false; } catch { return true; }
    }

    // CPQ documentation tab
    const helpBtn = document.createElement('a');
    helpBtn.id = 'tm-help-btn';
    helpBtn.textContent = '?';
    helpBtn.href = 'https://help-cxsales.oraclecloud.com/cpq/';
    helpBtn.target = '_blank';
    helpBtn.rel = 'noopener';
    helpBtn.title = 'Open CPQ documentation in a new tab';
    helpBtn.setAttribute('aria-label', helpBtn.title);
    helpBtn.style.cssText = 'text-decoration:none;font-weight:700;';
    if (sideTabEnabled('help-tab')) sidebar.appendChild(helpBtn);

    // Oracle CPQ reference docs tab (the Oracle red "O")
    const oracleDocsBtn = document.createElement('a');
    oracleDocsBtn.id = 'tm-oracle-docs-btn';
    oracleDocsBtn.href = 'https://docs.oracle.com/en/cloud/saas/configure-price-quote/index.html';
    oracleDocsBtn.target = '_blank';
    oracleDocsBtn.rel = 'noopener';
    oracleDocsBtn.title = 'Open Oracle CPQ reference docs in a new tab';
    oracleDocsBtn.setAttribute('aria-label', oracleDocsBtn.title);
    oracleDocsBtn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="16" height="16" aria-hidden="true">'
        + '<path fill="#C74634" fill-rule="evenodd" d="M31.722 11C39.056 11 45 16.818 45 23.995 45 31.182 39.056 37 31.722 37l-15.44-.006C8.948 36.994 3 31.179 3 23.995 3 16.818 8.948 11 16.282 11h15.44zm-.35 4.585H16.628c-4.749 0-8.6 3.765-8.6 8.41 0 4.652 3.851 8.42 8.6 8.42h14.746c4.749 0 8.603-3.768 8.603-8.42 0-4.645-3.854-8.41-8.603-8.41z"/></svg>';
    if (sideTabEnabled('oracle-docs-tab')) sidebar.appendChild(oracleDocsBtn);

    // Pinned favorites render as colored tabs stacked below the error-log tab.
    // The glyph is the link's first letter; the full path is in the tooltip.
    function pinTextColor(hex) {
        const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
        return (0.299 * r + 0.587 * g + 0.114 * b) > 150 ? '#1d2130' : '#fffefe';
    }

    // Resolve a pin to something renderable, per kind. Returns null when the
    // underlying link no longer exists; `element` means reuse a prebuilt
    // anchor (process links carry signed-href / trampoline behavior).
    function pinDescriptor(key, entry) {
        if (entry.kind === 'config') {
            const configEntry = CONFIG_INDEX.get(key.slice(4));
            if (!configEntry) return null;
            const { node, depth, family, line, path } = configEntry;
            return {
                href: getNodeUrl(node, depth, family, line),
                text: node.name || node.var,
                title: `Config › ${path || node.name || node.var}`,
                newTab: true
            };
        }
        if (entry.kind === 'process') {
            const link = makeProcessLink(entry.text, entry.page, entry.processId);
            if (link.tagName !== 'A') {
                return { inactive: true, text: entry.text, title: `${entry.text} — visit the process once this session to activate` };
            }
            // New tab is fine: the trampoline pending-state rides localStorage
            // (shared across tabs), so the About hop completes in the new tab.
            return { element: link, text: entry.text, title: `Process › ${entry.text}`, newTab: true };
        }
        const item = ADMIN_ITEMS.get(key);
        if (!item) return null;
        const shown = item.category === CUSTOM_GROUP ? item.text : displayText(key, item.text);
        return { href: adminHref(item.path), text: shown, title: `${item.category} › ${shown}`, newTab: true };
    }

    // Optional per-pin display name: drives the tab glyph/tooltip (and the
    // Pinned section) without touching the underlying link.
    function setPinLabel(key, label) {
        if (!favPins[key]) return;
        if (label) favPins[key].label = label;
        else delete favPins[key].label;
        savePins();
        renderPinnedFavorites();
    }

    // Multi-word names use the first two words' initials (Data Tables → DT);
    // single-word names use their first letter.
    function pinGlyphFor(text) {
        const words = String(text || '').trim().split(/\s+/).filter(Boolean);
        return words.length > 1
            ? (words[0][0] + words[1][0]).toUpperCase()
            : (words[0]?.[0] || '•').toUpperCase();
    }

    function renderPinnedFavorites() {
        sidebar.querySelectorAll('.tm-fav-pin').forEach(el => el.remove());
        const resolved = Object.entries(favPins)
            .map(([key, entry]) => ({ key, entry, descriptor: pinDescriptor(key, entry) }))
            .filter(({ descriptor }) => descriptor);
        resolved.forEach(({ entry, descriptor }) => {
            const shownText = entry.label || descriptor.text;
            const tab = descriptor.element || document.createElement('a');
            tab.className = 'tm-fav-pin';
            if (descriptor.href) tab.href = descriptor.href;
            if (descriptor.newTab) {
                tab.target = '_blank';
                tab.rel = 'noopener';
            }
            const glyph = pinGlyphFor(shownText);
            tab.textContent = glyph;
            tab.dataset.glyphLen = String(glyph.length);
            tab.title = descriptor.title + (entry.label ? ` — shown as "${entry.label}"` : '');
            tab.style.background = entry.color || DEFAULT_PIN_COLOR;
            tab.style.color = pinTextColor(entry.color || DEFAULT_PIN_COLOR);
            if (descriptor.inactive) tab.style.opacity = '0.45';
            sidebar.appendChild(tab);
        });
        renderPinnedList(resolved);
        positionErrorLogBtn();
    }

    // The Pinned section: one row per pin (any kind) with rename / recolor /
    // open / unpin — the management view for everything pinned.
    function renderPinnedList(resolved) {
        const list = sidebar.querySelector('#tm-pinned-list');
        const section = sidebar.querySelector('[data-section="pins"]');
        if (!list || !section) return;
        section.classList.toggle('tm-empty', !resolved.length);
        list.replaceChildren();
        resolved.forEach(({ key, entry, descriptor }) => {
            const shownText = entry.label || descriptor.text;
            const li = document.createElement('li');
            li.dataset.depth = 3;
            li.dataset.search = `${shownText} ${descriptor.text} ${entry.kind || 'admin'}`.toLowerCase();
            const row = document.createElement('div');
            row.className = 'tm-tree-row';

            const colorInput = document.createElement('input');
            colorInput.type = 'color';
            colorInput.className = 'tm-pin-color';
            colorInput.value = entry.color || DEFAULT_PIN_COLOR;
            colorInput.title = 'Pin tab color';
            colorInput.addEventListener('input', () => setPinColor(key, colorInput.value));

            // Process descriptors carry a prebuilt element whose click handler
            // (trampoline) doesn't survive cloneNode — the tab consumed the
            // first one, so build a fresh descriptor for the list row.
            const rowDescriptor = descriptor.element ? (pinDescriptor(key, entry) || descriptor) : descriptor;
            let link;
            if (rowDescriptor.element || rowDescriptor.href) {
                link = rowDescriptor.element || document.createElement('a');
                if (rowDescriptor.href) link.href = rowDescriptor.href;
                link.textContent = shownText;
                if (rowDescriptor.newTab) {
                    link.target = '_blank';
                    link.rel = 'noopener';
                }
            } else {
                link = document.createElement('span');
                link.className = 'tm-inactive';
                link.textContent = shownText;
            }
            link.title = descriptor.title;

            const kindBadge = document.createElement('span');
            kindBadge.textContent = ` ${entry.kind === 'config' ? '⚙' : entry.kind === 'process' ? '⛁' : '☰'}`;
            kindBadge.title = entry.kind === 'config' ? 'Config link' : entry.kind === 'process' ? 'Process link' : 'Admin link';
            kindBadge.style.cssText = 'opacity:0.6;flex:none;';

            const rename = document.createElement('button');
            rename.type = 'button';
            rename.className = 'tm-fav-btn tm-edit-btn';
            rename.textContent = '✎';
            rename.title = 'Edit pin display name (drives the tab initials)';
            rename.addEventListener('click', () => {
                const value = prompt(`Pin display name for "${descriptor.text}" (leave as original to reset):`,
                    entry.label || descriptor.text);
                if (value === null) return;
                const trimmed = value.trim();
                setPinLabel(key, trimmed && trimmed !== descriptor.text ? trimmed : '');
            });

            const unpin = document.createElement('button');
            unpin.type = 'button';
            unpin.className = 'tm-fav-btn tm-delete-btn';
            unpin.textContent = '×';
            unpin.title = `Unpin ${shownText}`;
            unpin.addEventListener('click', () => togglePin(key));

            row.append(colorInput, link, kindBadge, rename, unpin);
            li.appendChild(row);
            list.appendChild(li);
        });
    }

    function positionErrorLogBtn() {
        let top = toggleBtn.offsetTop + toggleBtn.offsetHeight + 6;
        errorLogBtn.style.top = `${top}px`;
        top += (errorLogBtn.offsetHeight || 26) + 4;
        sessionRefreshBtn.style.top = `${top}px`;
        top += (sessionRefreshBtn.offsetHeight || 26) + 4;
        if (helpBtn.isConnected) {
            helpBtn.style.top = `${top}px`;
            top += (helpBtn.offsetHeight || 26) + 4;
        }
        if (oracleDocsBtn.isConnected) {
            oracleDocsBtn.style.top = `${top}px`;
            top += (oracleDocsBtn.offsetHeight || 26) + 4;
        }
        // Auto-scale: shrink pin tabs so the whole
        // stack fits the viewport as the pin count grows (base 26px, floor 16px).
        const pins = [...sidebar.querySelectorAll('.tm-fav-pin')];
        if (!pins.length) return;
        const available = window.innerHeight - top - 10;
        const size = Math.max(16, Math.min(26, Math.floor(available / pins.length) - 4));
        pins.forEach(tab => {
            tab.style.width = `${size}px`;
            tab.style.height = `${size}px`;
            tab.style.left = `-${size}px`;
            const glyphLen = Number(tab.dataset.glyphLen || 1);
            tab.style.fontSize = `${Math.round(size * (glyphLen > 1 ? 0.38 : 0.47))}px`;
            tab.style.top = `${top}px`;
            top += size + 4;
        });
    }
    window.addEventListener('resize', positionErrorLogBtn);
    renderPinnedFavorites();

    const savedTop = parseInt(GM_getValue(TOGGLE_POS_KEY, ''), 10);
    if (!Number.isNaN(savedTop)) toggleBtn.style.top = `${clampTop(savedTop)}px`;
    positionErrorLogBtn();

    let dragStartY = 0;
    let dragStartTop = 0;
    let dragged = false;

    toggleBtn.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        dragStartY = e.clientY;
        dragStartTop = toggleBtn.offsetTop;
        dragged = false;
        toggleBtn.setPointerCapture(e.pointerId);
    });

    toggleBtn.addEventListener('pointermove', (e) => {
        if (!toggleBtn.hasPointerCapture(e.pointerId)) return;
        const delta = e.clientY - dragStartY;
        if (!dragged && Math.abs(delta) < DRAG_THRESHOLD) return;
        dragged = true;
        toggleBtn.classList.add('dragging');
        toggleBtn.style.top = `${clampTop(dragStartTop + delta)}px`;
        positionErrorLogBtn();
    });

    toggleBtn.addEventListener('pointerup', (e) => {
        if (!toggleBtn.hasPointerCapture(e.pointerId)) return;
        toggleBtn.releasePointerCapture(e.pointerId);
        toggleBtn.classList.remove('dragging');
        if (dragged) {
            GM_setValue(TOGGLE_POS_KEY, String(toggleBtn.offsetTop));
        }
    });

    toggleBtn.addEventListener('click', () => {
        // Suppress the click that follows a drag
        if (dragged) {
            dragged = false;
            return;
        }
        if (!sidebar.classList.contains('open')) refreshSuggestedProcessLinks();
        setSidebarOpen(!sidebar.classList.contains('open'));
    });

    window.addEventListener('resize', () => {
        toggleBtn.style.top = `${clampTop(toggleBtn.offsetTop)}px`;
        positionErrorLogBtn();
    });

})();
}

/* ========== bml-editor.user.js (v1.4) ========== */
if (window.self === window.top && tmSuiteMatches(["https://*.oraclegovcloud2.com/*/bml/bml-edit?*", "https://*.bigmachines.com/*/bml/bml-edit?*", "https://*.oraclegovcloud2.com/*/application/container/bml*", "https://*.bigmachines.com/*/application/container/bml*", "https://*.oraclegovcloud2.com/*/configuration/pipeline_viewer_config.jsp*", "https://*.bigmachines.com/*/configuration/pipeline_viewer_config.jsp*", "https://*.oraclegovcloud2.com/*/spring/bmllibrary*", "https://*.bigmachines.com/*/spring/bmllibrary*", "https://*.oraclegovcloud2.com/cpq/admin/*", "https://*.bigmachines.com/cpq/admin/*"])) {
(function () {
    'use strict';

    // Feature toggle (managed from general.user.js "CPQ feature toggles"
    // dialog; shared localStorage store, per site; checked at init only).
    try {
        if (JSON.parse(localStorage.getItem('tmFeatureToggles') || '{}')['bml-editor-tools'] === false) return;
    } catch { /* unreadable store = enabled */ }

    // These identify the function editor section for the tester Attributes tables.
    const TABLE_ID = 'cx-cpq-bml-validator-function-inputs-table';
    const EDITOR_SELECTOR = 'oj-c-input-text, oj-c-select-single, oj-c-select-multiple';
    const PROPERTIES_BUTTON = 'button[aria-label="Function Editor Properties"]';
    const ARRAY_POPUP_ID = 'cx-cpq-bml-config-array-value-popup';
    const ARRAY_TABLE_ID = 'cx-cpq-bml-config-array-value-inputs-table';
    const ARRAY_SEPARATOR = '$,$';
    const MULTI_SELECT_SEPARATOR = '~';
    const LEGACY_MULTI_SELECT_SEPARATOR = '$_tilda_$';
    const TESTER_DOM = {
        tabBar: 'oj-c-tab-bar',
        testerTabData: 'scriptTesterTabs',
        parametersTab: '[data-oj-key="testerParameters"][role="tab"]',
        switcher: 'oj-switcher',
        commerceSystemAttributesTab: '[data-oj-key="testerCommerceSystemAttributes"][role="tab"]',
        commerceTransactionAttributesTab: '[data-oj-key="testerCommerceMainDocAttributes"][role="tab"]',
        attributesTab: '[data-oj-key="testerConfigAttributes"][role="tab"]',
        utilityAttributesTab: '[data-oj-key="testerUtilAttributes"][role="tab"]',
        systemAttributesTab: '[data-oj-key="testerSystemConfigurationAttributes"][role="tab"]',
        configAttributesTable: 'cx-cpq-bml-validator-function-inputs-table',
        commerceSystemAttributesTable: 'cx-cpq-bml-tester-commerce-system-attributes-table',
        commerceTransactionAttributesTable: 'cx-cpq-bml-tester-commerce-main-doc-attributes-table',
        utilityAttributesTable: 'cx-cpq-bml-tester-util-attributes-table',
        systemAttributesTable: 'cx-cpq-bml-validator-system-configuration-attributes-table',
        runButton: 'button[aria-label="Run"]',
        importButton: 'button[aria-label="Import"]',
        flexItem: 'oj-flex-item, [class*="oj-flex-item"]',
        printDataId: 'cx-cpq-bml-print-data-output',
        printDataClass: '.oj-fa-cx-cpq-bml-print-data-output',
        printDataSection: 'div.oj-sm-padding-2x-vertical'
    };
    // JET component properties (columns, data, editRow, value) live on page-world elements
    const doc = unsafeWindow.document;

    const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

    async function waitFor(check, timeout = 5000, interval = 50) {
        const end = Date.now() + timeout;
        while (Date.now() < end) {
            const result = check();
            if (result) return result;
            await sleep(interval);
        }
        return null;
    }

    function isElementVisible(element) {
        if (!element?.isConnected || !element.getClientRects().length) return false;
        const style = unsafeWindow.getComputedStyle(element);
        return style.display !== 'none' && style.visibility !== 'hidden';
    }

    function isCustomElementUpgraded(element) {
        const registry = unsafeWindow.customElements;
        const constructor = registry.get(element.localName);
        return Boolean(constructor && element instanceof constructor);
    }

    function findTesterTabBar() {
        return [...doc.querySelectorAll(TESTER_DOM.tabBar)].find(element =>
            element.getAttribute('data')?.includes(TESTER_DOM.testerTabData)
        ) || doc.querySelector(TESTER_DOM.parametersTab)?.closest(TESTER_DOM.tabBar);
    }

    async function openPropertiesDrawer() {
        const findOpenTabBar = () => {
            const tabBar = findTesterTabBar();
            return isElementVisible(tabBar) ? tabBar : null;
        };
        const existingTabBar = findOpenTabBar();
        if (existingTabBar) return existingTabBar;
        const button = doc.querySelector(PROPERTIES_BUTTON);
        if (!button) return null;
        button.click();
        return await waitFor(findOpenTabBar, 10000);
    }

    async function openAttributesTab() {
        return openAttributeTable({ tabSelector: TESTER_DOM.attributesTab, tableId: TABLE_ID });
    }

    async function openAttributeTable({ tabSelector, tableId }) {
        const tabBar = await openPropertiesDrawer();
        if (!tabBar) return null;
        const tab = tabBar.querySelector(tabSelector);
        if (!tab) return null;
        const getVisibleTable = () => {
            const tables = [...doc.querySelectorAll('oj-table')];
            return tables.find(el => {
                const panel = el.closest('[role="tabpanel"]');
                return el.id === tableId && isElementVisible(panel) && isElementVisible(el) && el.columns;
            }) || null;
        };
        tab.click();
        return await waitFor(getVisibleTable, 10000);
    }

    async function readRows(table) {
        const rows = [];
        const iterator = table.data.fetchFirst({ size: -1 })[Symbol.asyncIterator]();
        for (let next = await iterator.next(); !next.done; next = await iterator.next()) {
            next.value.data.forEach((data, index) => rows.push({ key: next.value.metadata[index].key, data }));
        }
        return rows;
    }

    function editorValue(editor, value) {
        if (editor.localName === 'oj-c-select-multiple') return Array.isArray(value) ? value : [value];
        if (value !== null && typeof value === 'object') return JSON.stringify(value);
        return value === null || value === undefined ? '' : String(value);
    }

    // Copied menu values look like "Display Label [value_var_name]"
    function parseMenuValue(raw) {
        const match = /^([\s\S]*?)\s*\[([\s\S]*)\]$/.exec(raw);
        if (match) return { label: match[1].trim(), key: match[2].trim() };
        const separator = raw.lastIndexOf(':');
        if (separator > 0 && separator < raw.length - 1) {
            return { label: raw.slice(0, separator).trim(), key: raw.slice(separator + 1).trim() };
        }
        return { label: raw.trim(), key: raw.trim() };
    }

    async function readOptions(dataProvider) {
        const options = [];
        if (!dataProvider) return options;
        const iterator = dataProvider.fetchFirst({ size: -1 })[Symbol.asyncIterator]();
        for (let next = await iterator.next(); !next.done; next = await iterator.next()) {
            next.value.data.forEach((data, index) => options.push({
                key: next.value.metadata[index].key,
                value: data.itemValue ?? data.variableName ?? data.value,
                text: data.itemText ?? data.displayName ?? data.label
            }));
        }
        return options;
    }

    function normalizeMenuToken(value) {
        const text = String(value ?? '').trim();
        try {
            return decodeURIComponent(text);
        } catch {
            return text;
        }
    }

    async function resolveOption(options, raw, metadataOptions = []) {
        const { label, key } = parseMenuValue(String(raw ?? ''));
        if (!key && !label) return null;
        const optionList = Array.isArray(options) ? options : [options];
        const metadataList = Array.isArray(metadataOptions) ? metadataOptions : [metadataOptions];
        const normalizedKey = normalizeMenuToken(key);
        const normalizedRaw = normalizeMenuToken(raw);
        const normalizedLabel = normalizeMenuToken(label);
        const metadataOption = metadataList.find(item =>
            normalizeMenuToken(item.variableName) === normalizedKey ||
            normalizeMenuToken(item.variableName) === normalizedRaw ||
            normalizeMenuToken(item.displayName) === normalizedLabel ||
            normalizeMenuToken(item.displayName) === normalizedRaw
        );
        const metadataValue = metadataOption && normalizeMenuToken(metadataOption.variableName);
        const option = (metadataOption && optionList.find(o =>
            (o.value != null && normalizeMenuToken(o.value) === metadataValue) ||
            normalizeMenuToken(o.key) === metadataValue ||
            normalizeMenuToken(o.text) === normalizeMenuToken(metadataOption.displayName)
        )) ||
            optionList.find(o => o.value != null && normalizeMenuToken(o.value) === normalizedKey) ||
            optionList.find(o => normalizeMenuToken(o.key) === normalizedKey) ||
            optionList.find(o => normalizeMenuToken(o.key) === normalizedRaw) ||
            optionList.find(o => normalizeMenuToken(o.text) === normalizedLabel);
        if (!option) throw new Error(`"${raw}" is not a valid menu option`);
        return option.value ?? option.key;
    }

    // Core Pack list items react to pointer/mouse events rather than a bare click()
    function pressElement(el) {
        const opts = { bubbles: true, cancelable: true, composed: true };
        el.dispatchEvent(new PointerEvent('pointerdown', opts));
        el.dispatchEvent(new MouseEvent('mousedown', opts));
        el.dispatchEvent(new PointerEvent('pointerup', opts));
        el.dispatchEvent(new MouseEvent('mouseup', opts));
        el.dispatchEvent(new MouseEvent('click', opts));
    }

    // Programmatic value changes don't reach the edit row, so toggle the dropdown checkboxes instead
    async function selectMultipleViaDropdown(editor, value, metadataOptions = []) {
        const input = editor.querySelector('input[role="combobox"]');
        const dropdownId = input?.getAttribute('aria-controls');
        if (!dropdownId) throw new Error('multi-select input not found');
        const listbox = () => doc.getElementById(dropdownId)?.querySelector('[role="listbox"]');

        input.focus();
        pressElement(input);
        if (!await waitFor(listbox, 1000)) {
            input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', code: 'ArrowDown', bubbles: true }));
        }
        if (!await waitFor(listbox)) throw new Error('multi-select dropdown did not open');

        const renderedOptions = () => [...listbox().querySelectorAll('[data-oj-key]')].map(item => ({
            key: item.getAttribute('data-oj-key'),
            value: item.getAttribute('data-oj-key'),
            text: item.textContent.trim(),
            item,
            option: item.querySelector('[role="option"]') || item
        }));

        const options = await waitFor(() => {
            const rendered = renderedOptions();
            return rendered.length ? rendered : null;
        });
        if (!options) throw new Error('multi-select options did not render');
        const rawValues = Array.isArray(value) ? value : [value];
        const raws = rawValues.flatMap(raw => {
            const rawValue = String(raw ?? '');
            const separator = rawValue.includes(MULTI_SELECT_SEPARATOR)
                ? MULTI_SELECT_SEPARATOR
                : LEGACY_MULTI_SELECT_SEPARATOR;
            return splitMenuValues(rawValue, separator);
        });
        const wanted = new Set((await Promise.all(raws.map(raw => resolveOption(options, raw, metadataOptions)))).filter(key => key !== null));

        for (const { key, item, option } of options) {
            const isSelected = () => option.getAttribute('aria-selected') === 'true' ||
                item.querySelector('input[type="checkbox"]')?.getAttribute('aria-checked') === 'true';
            if (isSelected() === wanted.has(key)) continue;
            pressElement(option);
            if (!await waitFor(() => isSelected() === wanted.has(key), 2000)) {
                throw new Error(`could not ${wanted.has(key) ? 'select' : 'deselect'} "${key}"`);
            }
        }

        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
        if (!await waitFor(() => !listbox(), 1000)) {
            throw new Error('multi-select dropdown remained open after Escape');
        }
    }

    async function setEditorValue(editor, value, metadataOptions = []) {
        if (editor.localName === 'oj-c-select-single') {
            editor.value = await resolveOption(await readOptions(editor.data), value, metadataOptions);
        } else if (editor.localName === 'oj-c-select-multiple') {
            await selectMultipleViaDropdown(editor, value, metadataOptions);
        } else {
            editor.value = editorValue(editor, value);
        }
    }

    // Values may be copied as "A<sep>B [a<sep>b]" or as "A [a]<sep>B [b]"
    function splitMenuValues(raw, separator) {
        if (!raw) return [];
        const separatedValues = raw.split(separator);
        if (separatedValues.length > 1 && separatedValues.every(value => /\[[\s\S]*\]\s*$/.test(value))) {
            return separatedValues;
        }
        const match = /^([\s\S]*?)\s*\[([\s\S]*)\]$/.exec(raw);
        if (match && match[2].includes(separator)) {
            const labels = match[1].split(separator);
            return match[2].split(separator).map((key, i) => `${labels[i] ?? ''} [${key}]`);
        }
        return raw.split(separator);
    }

    // Clicks the native control rendered inside a JET button/link so its oj-action fires
    const activate = (component) => (component.querySelector('button, a') || component).click();

    function parseArrayInput(value) {
        const explicitClear = value === '' || value === null || value === undefined ||
            (Array.isArray(value) && value.length === 0);
        const items = Array.isArray(value)
            ? value.map(item => String(item ?? ''))
            : explicitClear
                ? []
                : String(value).split(ARRAY_SEPARATOR);
        if (!explicitClear && items.some(item => !item.trim())) {
            throw new Error(`Leading, trailing, or interior empty array entries are not supported by Script Tester since the array input screen requires a value for an entry to be added; skipped this attribute (example: A${ARRAY_SEPARATOR}${ARRAY_SEPARATOR}B)`);
        }
        return items;
    }

    async function closeArrayValuePopup() {
        const popup = doc.getElementById(ARRAY_POPUP_ID);
        if (!popup?.isOpen?.()) return;
        const beforeCloseEvents = [];
        const onBeforeClose = event => beforeCloseEvents.push(event);
        popup.addEventListener('ojBeforeClose', onBeforeClose);
        try {
            doc.activeElement?.dispatchEvent(new KeyboardEvent('keydown', {
                key: 'Escape',
                code: 'Escape',
                bubbles: true,
                composed: true
            }));
            if (await waitFor(() => !popup.isOpen(), 300)) return;
            popup.close();
            if (await waitFor(() => !popup.isOpen(), 2000)) return;
            popup.focus();
            popup.dispatchEvent(new KeyboardEvent('keydown', {
                key: 'Escape',
                code: 'Escape',
                bubbles: true,
                composed: true
            }));
            if (!await waitFor(() => !popup.isOpen(), 500)) {
                const closeWasCanceled = beforeCloseEvents.some(event => event.defaultPrevented);
                const message = closeWasCanceled
                    ? 'array popup close was canceled by ojBeforeClose'
                    : 'array value popup remained open after close() and popup-targeted Escape';
                const error = new Error(message);
                error.arrayPopupCloseAttempted = true;
                throw error;
            }
        } finally {
            popup.removeEventListener('ojBeforeClose', onBeforeClose);
        }
    }

    async function fillArrayValues(link, value, metadataOptions = []) {
        const items = parseArrayInput(value)
            .filter(item => { const { label, key } = parseMenuValue(item); return label || key; });

        const readyLink = await waitFor(() =>
            link.isConnected && isCustomElementUpgraded(link) &&
                link.classList.contains('oj-complete') && link.querySelector('button, a')
                ? link
                : null,
            3000,
            50
        );
        if (!readyLink) throw new Error('array value link did not finish rendering');

        activate(readyLink);
        const popup = await waitFor(() => {
            const el = doc.getElementById(ARRAY_POPUP_ID);
            return el?.isOpen?.() ? el : null;
        });
        if (!popup) throw new Error('array value popup did not open');

        try {
            const arrayTable = await waitFor(() => doc.getElementById(ARRAY_TABLE_ID));
            if (!arrayTable) throw new Error('array value table did not render in the open popup');
            const rowCount = () => arrayTable.querySelectorAll('tbody tr.oj-table-body-row').length;

            for (let trash = arrayTable.querySelector('.oj-ux-ico-trash'); trash; trash = arrayTable.querySelector('.oj-ux-ico-trash')) {
                const before = rowCount();
                activate(trash.closest('oj-c-button'));
                if (!await waitFor(() => rowCount() < before)) throw new Error('could not clear existing array values');
            }

            for (const item of items) {
                const input = await waitFor(() => arrayTable.querySelector('.oj-fa-cx-cpq-bml-table-add-row-cell'));
                const submit = arrayTable.querySelector('.oj-table-add-row-placeholder oj-c-button');
                if (!input || !submit) throw new Error('array add row not available');
                const before = rowCount();
                await setEditorValue(input, item, metadataOptions);
                await sleep(50);
                activate(submit);
                if (!await waitFor(() => rowCount() > before)) throw new Error(`could not add array value "${item}"`);
            }
        } finally {
            await closeArrayValuePopup();
        }
    }

    const CONFIG_ATTRIBUTE_TABLES = [
        { tabSelector: TESTER_DOM.attributesTab, tableId: TESTER_DOM.configAttributesTable, nameFilter: name => !name.startsWith('_') },
        { tabSelector: TESTER_DOM.utilityAttributesTab, tableId: TESTER_DOM.utilityAttributesTable, nameFilter: name => name.startsWith('_') },
        { tabSelector: TESTER_DOM.systemAttributesTab, tableId: TESTER_DOM.systemAttributesTable }
    ];

    const COMMERCE_ATTRIBUTE_TABLES = [
        { tabSelector: TESTER_DOM.commerceSystemAttributesTab, tableId: TESTER_DOM.commerceSystemAttributesTable },
        { tabSelector: TESTER_DOM.commerceTransactionAttributesTab, tableId: TESTER_DOM.commerceTransactionAttributesTable }
    ];

    function getAttributeTables() {
        return new URLSearchParams(unsafeWindow.location.search).get('type') === 'commerce'
            ? COMMERCE_ATTRIBUTE_TABLES
            : CONFIG_ATTRIBUTE_TABLES;
    }

    function rowHasAttributeName(data, name, nameColumn) {
        if (typeof data === 'string') return data === name;
        if (!data || typeof data !== 'object') return false;
        const fieldValue = nameColumn?.field ? data[nameColumn.field] : undefined;
        if (fieldValue === name) return true;
        return Object.values(data).some(value => value === name);
    }

    async function readRowsUntilMatch(table, names, nameColumn, timeout = 3500) {
        let rows = await readRows(table);
        const foundNames = () => new Set(rows
            .filter(({ data }) => names.some(name => rowHasAttributeName(data, name, nameColumn)))
            .flatMap(({ data }) => names.filter(name => rowHasAttributeName(data, name, nameColumn))));
        if (foundNames().size === names.length || !names.length) return rows;
        const end = Date.now() + timeout;
        const stableFor = 900;
        let stableSince = Date.now();
        const getSignature = () => JSON.stringify({
            keys: rows.map(({ key }) => key),
            matches: [...foundNames()]
        });
        let lastSignature = getSignature();
        while (Date.now() < end) {
            await sleep(150);
            rows = await readRows(table);
            const found = foundNames();
            if (found.size === names.length) break;
            const signature = getSignature();
            if (signature !== lastSignature) {
                lastSignature = signature;
                stableSince = Date.now();
            } else if (Date.now() - stableSince >= stableFor) {
                break;
            }
        }
        return rows;
    }

    async function findAttributeTargets(values) {
        const remaining = new Map(Object.entries(values));
        const targets = [];
        let hasRows = false;
        const attributeTables = getAttributeTables();
        const hasSystemKeys = [...remaining.keys()].some(name => name.startsWith('_'));
        const descriptors = attributeTables === CONFIG_ATTRIBUTE_TABLES && hasSystemKeys
            ? [attributeTables[1], attributeTables[0], attributeTables[2]]
            : attributeTables;

        for (const descriptor of descriptors) {
            if (!remaining.size) break;
            const candidateNames = [...remaining.keys()].filter(name => descriptor.nameFilter?.(name) ?? true);
            if (!candidateNames.length) continue;
            const table = await openAttributeTable(descriptor);
            if (!table) continue;
            const valueColumn = table.columns.find(column => column.template === 'ValueTemplate');
            const nameColumn = table.columns.find(column => column.template === 'cellTemplate') || table.columns[0];
            if (!valueColumn || !nameColumn) continue;
            const rows = await readRowsUntilMatch(table, candidateNames, nameColumn);
            hasRows ||= rows.length > 0;
            const matches = [...remaining.entries()].filter(([name]) => candidateNames.includes(name)).flatMap(([name, value]) => {
                const row = rows.find(({ data }) => rowHasAttributeName(data, name, nameColumn));
                return row ? [{ name, value, row }] : [];
            });
            if (matches.length) {
                targets.push({ descriptor, table, valueColumn, matches });
                matches.forEach(({ name }) => remaining.delete(name));
            }
        }

        return { targets, notFound: [...remaining.keys()], hasRows };
    }

    function getEditorSelector(metadata) {
        if (metadata?.isArray) return 'oj-c-labelled-link';
        const typeCode = metadata?.typeCode ?? metadata?.inputTypeCode;
        if (typeCode === 'SingleSelectMenu' || typeCode === 'SSM') return 'oj-c-select-single';
        if (typeCode === 'MultiSelectMenu' || typeCode === 'MSM') return 'oj-c-select-multiple';
        return `${EDITOR_SELECTOR}, oj-c-labelled-link`;
    }

    async function waitForTesterEditorToClose(table, timeout = 3000) {
        return Boolean(await waitFor(() =>
            !table.querySelector(`tr.oj-table-body-row-edit ${EDITOR_SELECTOR}, tr.oj-table-body-row-edit oj-c-labelled-link`),
            timeout,
            50
        ));
    }

    async function fillBmlTesterAttributes(values, onProgress = () => {}, preparedTargets = null, preparedNotFound = [], menuMetadata = new Map()) {
        if (!values || typeof values !== 'object' || Array.isArray(values)) {
            throw new TypeError('Pass an object of { attributeName: value } pairs.');
        }

        const plan = preparedTargets ? { targets: preparedTargets, notFound: preparedNotFound } : await findAttributeTargets(values);
        const summary = { updated: [], skipped: [], notFound: plan.notFound };
        const total = plan.targets.reduce((count, target) => count + target.matches.length, 0);
        let index = 0;

        for (const { descriptor, valueColumn: plannedValueColumn, matches } of plan.targets) {
            const table = await openAttributeTable(descriptor);
            if (!table) {
                matches.forEach(({ name }) => summary.skipped.push({ name, reason: 'attribute tab did not reopen' }));
                continue;
            }
            const valueColumn = table.columns.find(column => column.template === 'ValueTemplate') || plannedValueColumn;
            for (const { name, value, row } of matches) {
                const attributeMetadata = menuMetadata.get(name);
                const metadataOptions = attributeMetadata?.options || [];
                const editorSelector = getEditorSelector(attributeMetadata);
                index++;
                onProgress(`Applying ${index} of ${total}: ${name}`);
                table.editRow = { rowKey: row.key, columnKey: valueColumn.id ?? valueColumn.field };
                const editor = await waitFor(() => {
                    const candidate = table.querySelector(`tr.oj-table-body-row-edit ${editorSelector}`);
                    if (!candidate) return null;
                    if (candidate.localName.startsWith('oj-c-') &&
                        (!isCustomElementUpgraded(candidate) || !candidate.classList.contains('oj-complete'))) return null;
                    return candidate;
                }, 3000, 50);
                if (!editor) {
                    table.editRow = { rowKey: null, columnKey: null };
                    const skipped = { name, reason: 'value editor did not open' };
                    summary.skipped.push(skipped);
                    if (!await waitForTesterEditorToClose(table)) {
                        skipped.reason += '; value editor remained open after reset';
                        return summary;
                    }
                    continue;
                }

                try {
                    if (editor.localName === 'oj-c-labelled-link') {
                        await fillArrayValues(editor, value, metadataOptions);
                    } else {
                        await setEditorValue(editor, value, metadataOptions);
                        await sleep(50);
                    }
                } catch (error) {
                    let cleanupError = error.arrayPopupCloseAttempted ? error : null;
                    try {
                        if (!error.arrayPopupCloseAttempted) {
                            await closeArrayValuePopup();
                        }
                    } catch (closeError) {
                        cleanupError = closeError;
                    } finally {
                        table.editRow = { rowKey: null, columnKey: null };
                    }
                    const skipped = {
                        name,
                        reason: cleanupError && cleanupError !== error
                            ? `${error.message}; ${cleanupError.message}`
                            : error.message
                    };
                    summary.skipped.push(skipped);
                    if (cleanupError) return summary;
                    if (!await waitForTesterEditorToClose(table)) {
                        skipped.reason += '; value editor remained open after reset';
                        return summary;
                    }
                    continue;
                }
                table.editRow = { rowKey: null, columnKey: null };
                if (!await waitForTesterEditorToClose(table)) {
                    summary.skipped.push({ name, reason: 'value editor did not close after update; remaining attributes were not attempted' });
                    return summary;
                }
                summary.updated.push(name);
            }
        }

        return summary;
    }

    async function readClipboardText() {
        try {
            return await navigator.clipboard.readText();
        } catch {
            // Reads can still be denied by browser permission settings
            return prompt('Clipboard could not be read. Paste the attribute JSON:') ?? '';
        }
    }

    function parseAttributeJson(text) {
        //console.log('Parsing attribute JSON:', text);
        let parsed;
        try {
            parsed = JSON.parse(text);
        } catch (error) {
            throw new Error(`Clipboard does not contain valid JSON: ${error.message}`);
        }
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            throw new Error('Clipboard JSON must be an object of { attributeName: value } pairs.');
        }
        return parsed;
    }

    function hasClipboardValues(values) {
        return Object.values(values).some(value => {
            if (value === null || value === undefined) return false;
            if (typeof value === 'string') return value.trim().length > 0;
            if (Array.isArray(value)) return value.length > 0;
            if (typeof value === 'object') return Object.keys(value).length > 0;
            return true;
        });
    }

    function showProcessingMask() {
        const overlay = doc.createElement('div');
        const message = doc.createElement('div');
        overlay.setAttribute('role', 'status');
        overlay.setAttribute('aria-live', 'polite');
        overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;background:rgba(12,16,28,.72);cursor:progress;';
        message.textContent = 'Preparing to apply clipboard values…';
        message.style.cssText = 'padding:18px 24px;border:1px solid #8a93ab;border-radius:8px;background:#282e3c;color:#fff;font:600 16px/1.5 sans-serif;box-shadow:0 8px 32px rgba(0,0,0,.4);';
        overlay.append(message);
        const blockKeys = event => {
            if (!event.isTrusted) return;
            event.preventDefault();
            event.stopImmediatePropagation();
        };
        doc.addEventListener('keydown', blockKeys, true);
        doc.body.append(overlay);
        return {
            update(text) { message.textContent = text; },
            remove() {
                doc.removeEventListener('keydown', blockKeys, true);
                overlay.remove();
            }
        };
    }

    function flashStatus(button, ok) {
        button.querySelector('.tm-copy-status')?.remove();
        const icon = document.createElement('span');
        icon.className = 'tm-copy-status';
        icon.textContent = ok ? '✓' : '✗';
        icon.style.cssText = `display: inline-block; margin-left: 6px; font-weight: 700; color: ${ok ? '#b6f5b6' : '#ff6b6b'};`;
        button.append(icon);
        icon.animate([
            { transform: 'scale(0.3)', opacity: 0 },
            { transform: 'scale(1.3)', opacity: 1, offset: 0.6 },
            { transform: 'scale(1)', opacity: 1 }
        ], { duration: 300, easing: 'ease-out' });
        setTimeout(() => {
            icon.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300 }).onfinish = () => icon.remove();
        }, 1500);
    }

    function showActionNotice(button, message, isError = true, isWarning = false) {
        let notice = doc.getElementById('tm-bml-action-notice');
        if (!notice) {
            notice = doc.createElement('div');
            notice.id = 'tm-bml-action-notice';
            notice.style.cssText = 'position:fixed;right:20px;bottom:20px;z-index:2147483646;max-width:420px;padding:12px 16px;border:1px solid #505c7c;border-radius:6px;background:#282e3c;color:#e2e4ee;font:14px/1.45 sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.35);';
            doc.body.append(notice);
        }
        notice.textContent = message;
        notice.setAttribute('role', isError ? 'alert' : 'status');
        notice.style.borderColor = isWarning ? '#f2a93b' : isError ? '#ff6b6b' : '#8fc9a3';
        notice.style.background = isWarning ? '#382b16' : '#282e3c';
        notice.style.color = isWarning ? '#ffe0a3' : '#e2e4ee';
        clearTimeout(notice._hideTimer);
        notice._hideTimer = setTimeout(() => notice.remove(), 7000);
        if (button && !isWarning) flashStatus(button, !isError);
    }

    function findScriptTesterCollapsible() {
        const tabBar = findTesterTabBar();
        return tabBar?.closest('oj-c-collapsible') || null;
    }

    function isCollapsibleExpanded(collapsible) {
        if (!collapsible) return null;
        if (typeof collapsible.expanded === 'boolean') return collapsible.expanded;
        const header = collapsible.querySelector('[slot="header"] [aria-expanded], .oj-collapsible-header [aria-expanded]');
        if (header) return header.getAttribute('aria-expanded') === 'true';
        const content = collapsible.querySelector('[id^="oj-collapsible-content-"]');
        return content ? isElementVisible(content) : null;
    }

    function setCollapsibleExpanded(collapsible, expanded) {
        if (!collapsible) return;
        const current = isCollapsibleExpanded(collapsible);
        if (current === expanded) return;
        if (typeof collapsible.expanded === 'boolean') {
            collapsible.expanded = expanded;
            return;
        }
        const header = collapsible.querySelector('[slot="header"] [aria-expanded], .oj-collapsible-header [aria-expanded]');
        header?.click();
    }

    async function withTesterPanelsOpen(action) {
        const collapsible = findScriptTesterCollapsible();
        const wasScriptExpanded = isCollapsibleExpanded(collapsible);
        const wasInputsCollapsed = testerInputsCollapsed;
        try {
            if (wasScriptExpanded === false) setCollapsibleExpanded(collapsible, true);
            if (testerInputsCollapsed) {
                testerInputsCollapsed = false;
                applyTesterInputState();
            }
            return await action();
        } finally {
            if (wasInputsCollapsed) {
                testerInputsCollapsed = true;
                applyTesterInputState();
            }
            if (wasScriptExpanded === false) setCollapsibleExpanded(collapsible, false);
        }
    }

    async function copyDebug(event) {
        const button = event.currentTarget;
        const configXML = new DOMParser().parseFromString(document.querySelector("textarea[name='configXML']").textContent, 'text/xml');
        const dataMap = {};
        configXML.querySelectorAll('attribute').forEach(attr => {
            let value = attr.querySelector('value')?.textContent ?? '';
            if (attr.getAttribute('menuType') === 'true') {
                const variableValue = attr.getAttribute('value_var_name')?.trim();
                value = variableValue || value;
                value = value.replaceAll(LEGACY_MULTI_SELECT_SEPARATOR, MULTI_SELECT_SEPARATOR);
            }
            dataMap[attr.getAttribute('_variableName')] = value;
        });
        if (!Object.keys(dataMap).length) {
            const warning = 'Configuration data found in XML.  This could be because the configuration is incomplete or has an error';
            showActionNotice(button, warning);
            return;
        }
        try {
            await navigator.clipboard.writeText(JSON.stringify(dataMap));
            flashStatus(button, true);
        } catch (error) {
            console.error('Copy failed:', error);
            showActionNotice(button, `Copy failed: ${error.message}`);
        }
    }
    const BUTTON_STYLE = 'margin: 0 6px; padding: 6px 12px; border: 1px solid #8a93ab; border-radius: 6px; ' +
        'background: #fff; color: #1d2130; font: inherit; font-size: 0.875rem; cursor: pointer;background:green;color:white;height:44px;';

    function createButton(id, label, onClick) {
        const button = document.createElement('button');
        button.type = 'button';
        button.id = id;
        button.textContent = label;
        button.style.cssText = BUTTON_STYLE;
        button.addEventListener('click', onClick);
        return button;
    }

    async function loadTesterAttributes() {
        const button = doc.getElementById('tm-load-tester-attributes');
        let mask;
        let completionNotice = '';
        let completionIsError = false;
        let completionIsWarning = false;
        try {
            const values = parseAttributeJson((await readClipboardText()).trim());
            if (!hasClipboardValues(values)) return;
            mask = showProcessingMask();
            if (button) button.disabled = true;
            let menuMetadata = new Map();
            try {
                menuMetadata = await fetchMenuMetadata();
            } catch (error) {
                completionNotice = `Menu metadata unavailable; using visible menu options. ${error.message}`;
                console.warn(completionNotice, error);
            }
            const plan = await findAttributeTargets(values);
            if (!plan.targets.length) {
                if (plan.hasRows) mask.update(`No matching tester attributes found for: ${plan.notFound.join(', ')}`);
                await openAttributeTable(getAttributeTables()[0]);
                await sleep(900);
                return;
            }
            const summary = await fillBmlTesterAttributes(values, text => mask.update(text), plan.targets, plan.notFound, menuMetadata);
            await openAttributeTable(getAttributeTables()[0]);
            if (summary.skipped.length) {
                const emptyArraySkips = summary.skipped.filter(({ reason }) => reason?.includes('empty array entries'));
                const otherSkips = summary.skipped.filter(({ reason }) => !reason?.includes('empty array entries'));
                const skippedDetails = [
                    emptyArraySkips.length
                        ? `Script Tester cannot import empty array values; skipped array attributes: ${emptyArraySkips.map(({ name }) => name).join(', ')}`
                        : '',
                    ...otherSkips.map(({ name, reason }) => `${name} (${reason})`)
                ].filter(Boolean).join('; ');
                const skipNotice = emptyArraySkips.length && !otherSkips.length
                    ? `Caught Exception: ${skippedDetails}`
                    : `Skipped ${summary.skipped.length} attribute${summary.skipped.length === 1 ? '' : 's'}: ${skippedDetails}`;
                completionNotice = [completionNotice, skipNotice].filter(Boolean).join(' ');
                completionIsWarning = emptyArraySkips.length > 0 && otherSkips.length === 0;
                completionIsError = otherSkips.length > 0;
            }
            mask.update(`Finished: ${summary.updated.length} updated, ${summary.skipped.length} skipped, ${summary.notFound.length} not found`);
            await sleep(900);
        } catch (error) {
            alert(error.message);
        } finally {
            mask?.remove();
            if (button) button.disabled = false;
            if (completionNotice) showActionNotice(button, completionNotice, completionIsError, completionIsWarning);
        }
    }

    async function copyTesterAttributes(event) {
        const button = event.currentTarget;
        try {
            await withTesterPanelsOpen(async () => {
                const attributeTables = getAttributeTables();
                const tablesToCopy = new URLSearchParams(unsafeWindow.location.search).get('type') === 'commerce'
                    ? attributeTables
                    : attributeTables.slice(0, 1);
                const data = {};
                for (const descriptor of tablesToCopy) {
                    const table = await openAttributeTable(descriptor);
                    if (!table) throw new Error(`Tester attributes table ${descriptor.tableId} could not be opened.`);
                    const valueColumn = table.columns.find(column => column.template === 'ValueTemplate');
                    const nameColumn = table.columns.find(column => column.template === 'cellTemplate') || table.columns[0];
                    if (!valueColumn || !nameColumn) throw new Error(`Could not identify columns in ${descriptor.tableId}.`);

                    const rows = await readRows(table);
                    rows.forEach(({ data: row }) => {
                        const name = typeof row === 'string' ? row : row?.[nameColumn.field];
                        if (typeof name === 'string' && name) data[name] = row?.[valueColumn.field] ?? '';
                    });
                }
                if (!Object.keys(data).length) throw new Error('No tester attributes are available to copy.');

                let metadataWarning = '';
                try {
                    enrichMenuAttributes(data, await fetchMenuMetadata());
                } catch (error) {
                    metadataWarning = `Menu metadata unavailable; copied raw values. ${error.message}`;
                    console.warn(metadataWarning, error);
                }
                await navigator.clipboard.writeText(JSON.stringify(data));
                if (metadataWarning) showActionNotice(button, metadataWarning, false);
                else flashStatus(button, true);
            });
        } catch (error) {
            console.error('Copy Tester Attributes failed:', error);
            showActionNotice(button, `Copy Tester Attributes failed: ${error.message}`);
        }
    }

    function getCurrentModelPath() {
        const params = new URLSearchParams(unsafeWindow.location.search);
        const productFamily = params.get('productFamily');
        const productLine = params.get('productLine');
        const model = params.get('model');
        if (!productFamily || !productLine || !model) return null;
        return `/cpq/rest/v19/allProductFamilySetups/_allProductFamilies/productFamilies/${encodeURIComponent(productFamily)}/productLines/${encodeURIComponent(productLine)}/models/${encodeURIComponent(model)}/attributes?expand=menuItems&limit=1000&offset=0`;
    }

    function getCommerceMetadataPath(params) {
        const process = params.get('process');
        const document = params.get('document');
        if (!process || !document) return null;
        return `/cpq/rest/v19/commerceProcessSetups/${encodeURIComponent(process)}/bml/attributeLookups/${encodeURIComponent(document)}/lookupValues?excludeLinks=self%2Cparent%2Ccanonical`;
    }

    function getMetadataPath() {
        const params = new URLSearchParams(unsafeWindow.location.search);
        const commercePath = params.get('type') === 'commerce' ? getCommerceMetadataPath(params) : null;
        return commercePath || getCurrentModelPath();
    }

    let menuMetadataPromise;

    function fetchMenuMetadata() {
        if (!menuMetadataPromise) {
            menuMetadataPromise = (async () => {
                const path = getMetadataPath();
                if (!path) return new Map();
                const response = await unsafeWindow.fetch(path, { credentials: 'same-origin' });
                if (!response.ok) throw new Error(`Attribute metadata request failed (${response.status}).`);
                const payload = await response.json();
                const byAttribute = new Map();
                const visited = new Set();

                function visit(value) {
                    if (!value || typeof value !== 'object' || visited.has(value)) return;
                    visited.add(value);
                    if (Array.isArray(value)) {
                        value.forEach(visit);
                        return;
                    }

                    const attributeName = value.variableName || value.attributeName;
                    const menuItems = value.menuItems?.items || value.menuItems || value.menuItemList?.items || value.menuItemList;
                    if (typeof attributeName === 'string') {
                        const options = Array.isArray(menuItems) ? menuItems.map(item => ({
                            displayName: item.itemText ?? item.displayName ?? item.label ?? item.name,
                            variableName: item.itemValue ?? item.variableName ?? item.valueVariableName ?? item.value
                        })).filter(item => item.displayName != null && item.variableName != null) : [];
                        const attributeType = value.attributeType?.displayValue ?? value.attributeType;
                        const arrayFlag = value.array;
                        const isArray = typeof arrayFlag === 'boolean'
                            ? arrayFlag
                            : typeof arrayFlag === 'string'
                                ? arrayFlag.toLowerCase() === 'true'
                                : String(attributeType ?? '').trim().toLowerCase() === 'array type';
                        byAttribute.set(attributeName, {
                            isArray,
                            inputTypeCode: value.inputTypeCode,
                            typeCode: value.inputTypeCode ?? value.displayTypeLookupValue,
                            options
                        });
                    }
                    Object.values(value).forEach(visit);
                }

                visit(payload);
                return byAttribute;
            })();
        }
        return menuMetadataPromise;
    }

    function enrichMenuAttributes(data, metadata) {
        const decodeValue = value => {
            try {
                return decodeURIComponent(value);
            } catch {
                return value;
            }
        };
        const enrichOne = (attributeName, rawValue) => {
            const metadataEntry = metadata.get(attributeName);
            const options = Array.isArray(metadataEntry) ? metadataEntry : metadataEntry?.options;
            const isArray = Array.isArray(rawValue) || metadataEntry?.isArray;
            if (rawValue == null || rawValue === '') return rawValue;
            const raw = Array.isArray(rawValue) ? rawValue.map(String).join(ARRAY_SEPARATOR) : String(rawValue);
            const separator = raw.includes(MULTI_SELECT_SEPARATOR) ? MULTI_SELECT_SEPARATOR
                : raw.includes(LEGACY_MULTI_SELECT_SEPARATOR) ? LEGACY_MULTI_SELECT_SEPARATOR
                    : raw.includes(ARRAY_SEPARATOR) ? ARRAY_SEPARATOR
                        : isArray && raw.includes('&') ? '&' : null;
            const values = separator ? raw.split(separator) : [raw];
            const outputSeparator = isArray ? ARRAY_SEPARATOR
                : separator === LEGACY_MULTI_SELECT_SEPARATOR ? MULTI_SELECT_SEPARATOR : separator;
            const mapped = values.map(value => {
                const token = decodeValue(value.trim());
                const existing = parseMenuValue(token);
                const option = options?.find(item => String(item.variableName) === decodeValue(existing.key) ||
                    String(item.variableName) === token || String(item.displayName) === existing.label ||
                    String(item.displayName) === token);
                if (!option) return token;
                const variableName = option.variableName == null ? '' : String(option.variableName).trim();
                return variableName || String(option.displayName);
            });
            return outputSeparator ? mapped.join(outputSeparator) : mapped[0];
        };

        Object.keys(data).forEach(name => {
            data[name] = enrichOne(name, data[name]);
        });
    }

    const findReturnDataArea = () => [...doc.querySelectorAll('oj-c-text-area')]
        .find(area => area.querySelector('label')?.textContent.trim() === 'Return Data');

    let testerInputsCollapsed = false;
    let printDataVisible = true;

    function setTextIfChanged(element, text) {
        if (element && element.textContent !== text) element.textContent = text;
    }

    function setHiddenIfChanged(element, hidden) {
        if (element && element.hidden !== hidden) element.hidden = hidden;
    }

    function setExpandedIfChanged(element, expanded) {
        const value = String(expanded);
        if (element && element.getAttribute('aria-expanded') !== value) element.setAttribute('aria-expanded', value);
    }

    function getTesterInputElements() {
        const tabBar = [...doc.querySelectorAll(TESTER_DOM.tabBar)].find(element =>
            element.getAttribute('data')?.includes(TESTER_DOM.testerTabData)
        ) || doc.querySelector(TESTER_DOM.parametersTab)?.closest(TESTER_DOM.tabBar);
        const switcher = tabBar?.nextElementSibling?.matches(TESTER_DOM.switcher)
            ? tabBar.nextElementSibling
            : [...doc.querySelectorAll(TESTER_DOM.switcher)].find(element =>
                element.getAttribute('value')?.includes('testerTabSelectedItem')
            );
        const fields = [...doc.querySelectorAll('oj-c-input-text, oj-c-text-area')];
        const findField = label => fields.find(element =>
            element.labelHint === label || element.querySelector('label')?.textContent.trim() === label
        );
        const dataImport = findField('Data Import');
        const contextParameters = findField('Context Parameters');
        const importButton = doc.querySelector(TESTER_DOM.importButton);
        const dataImportRow = findCommonAncestor(dataImport, importButton) || dataImport?.closest(TESTER_DOM.flexItem) || dataImport;
        return {
            tabBar,
            switcher,
            dataImport,
            dataImportRow,
            contextParameters,
            importButton: importButton?.closest('oj-c-button') || importButton
        };
    }

    function getTesterInputToggleAnchor(elements) {
        const collapsible = elements.dataImport?.closest('oj-c-collapsible');
        const content = collapsible?.querySelector('[id^="oj-collapsible-content-"]');
        return content || elements.dataImportRow || elements.tabBar;
    }

    function findCommonAncestor(first, second) {
        if (!first || !second) return null;
        const ancestors = new Set();
        for (let node = first; node; node = node.parentElement) ancestors.add(node);
        for (let node = second; node; node = node.parentElement) {
            if (ancestors.has(node)) return node;
        }
        return null;
    }

    function ensureTesterInputPanel() {
        const elements = getTesterInputElements();
        const anchor = getTesterInputToggleAnchor(elements);
        if (!anchor) return;
        const collapsible = elements.dataImport?.closest('oj-c-collapsible');
        const content = collapsible?.querySelector('[id^="oj-collapsible-content-"]');

        let toggle = doc.getElementById('tm-toggle-tester-inputs');
        if (!toggle) {
            toggle = createButton('tm-toggle-tester-inputs', '', () => {
                testerInputsCollapsed = !testerInputsCollapsed;
                applyTesterInputState();
            });
            toggle.style.cssText = 'display:block;width:100%;margin:8px 0;padding:8px 12px;border:1px solid #505c7c;border-radius:6px;background:#282e3c;color:#e2e4ee;font:inherit;text-align:left;cursor:pointer;';
        }
        if (content) {
            if (toggle.parentElement !== content || content.firstElementChild !== toggle) {
                content.prepend(toggle);
            }
        } else if (toggle.parentElement !== anchor.parentElement || toggle.nextElementSibling !== anchor) {
            anchor.before(toggle);
        }
        setTextIfChanged(toggle, testerInputsCollapsed ? 'Show Tester Inputs' : 'Hide Tester Inputs');
        setExpandedIfChanged(toggle, !testerInputsCollapsed);
        applyTesterInputVisibility(elements);
    }

    function applyTesterInputVisibility(elements) {
        const toggle = doc.getElementById('tm-toggle-tester-inputs');
        const hideWithoutToggle = element => {
            if (!element) return;
            if (toggle && element.contains(toggle)) {
                [...element.children]
                    .filter(child => !child.contains(toggle))
                    .forEach(child => setHiddenIfChanged(child, testerInputsCollapsed));
                return;
            }
            setHiddenIfChanged(element, testerInputsCollapsed);
        };
        hideWithoutToggle(elements.dataImportRow);
        if (toggle && elements.dataImportRow?.contains(toggle)) {
            [elements.dataImport, elements.importButton].forEach(hideWithoutToggle);
        }
        [elements.contextParameters, elements.tabBar, elements.switcher].forEach(hideWithoutToggle);
    }

    function applyTesterInputState() {
        const toggle = doc.getElementById('tm-toggle-tester-inputs');
        const elements = getTesterInputElements();
        if (toggle) {
            setTextIfChanged(toggle, testerInputsCollapsed ? 'Show Tester Inputs' : 'Hide Tester Inputs');
            setExpandedIfChanged(toggle, !testerInputsCollapsed);
        }
        applyTesterInputVisibility(elements);
    }

    function ensurePrintDataControl() {
        const runButton = doc.querySelector(TESTER_DOM.runButton);
        if (!runButton) return;

        let toggle = doc.getElementById('tm-toggle-print-data');
        if (!toggle) {
            toggle = createButton('tm-toggle-print-data', '', () => {
                printDataVisible = !printDataVisible;
                applyPrintDataState();
            });
            toggle.style.cssText = 'margin-left:8px;padding:6px 10px;border:1px solid #505c7c;border-radius:6px;background:#282e3c;color:#e2e4ee;font:inherit;cursor:pointer;';
            (runButton.closest('oj-c-button') || runButton).after(toggle);
        }
        applyPrintDataState();
        ensureConsoleMetrics(runButton);
    }

    function findPrintDataContainer() {
        return doc.getElementById(TESTER_DOM.printDataId) ||
            doc.querySelector(TESTER_DOM.printDataClass);
    }

    function findPrintDataSection(container) {
        if (!container) return null;
        const label = doc.querySelector(`oj-label[for="${TESTER_DOM.printDataId}"]`);
        return label?.closest(TESTER_DOM.printDataSection) ||
            container.closest(TESTER_DOM.printDataSection) ||
            container.parentElement;
    }

    function getPrintDataLineCount(container) {
        if (!container) return 0;
        return [...container.children].filter(child => child.tagName === 'DIV' && child.querySelector('span')).length;
    }

    function applyPrintDataState() {
        const toggle = doc.getElementById('tm-toggle-print-data');
        const printData = findPrintDataContainer();
        const printSection = findPrintDataSection(printData);
        const lineCount = getPrintDataLineCount(printData);
        if (toggle) {
            const label = lineCount
                ? `${printDataVisible ? 'Hide' : 'Show'} ${lineCount} printed ${lineCount === 1 ? 'line' : 'lines'}`
                : 'No printed lines';
            setTextIfChanged(toggle, label);
            setExpandedIfChanged(toggle, printDataVisible);
            toggle.disabled = !lineCount;
        }
        setHiddenIfChanged(printSection || printData, !lineCount || !printDataVisible);
    }

    function ensureConsoleMetrics(runButton) {
        const consoleLabel = runButton.closest('oj-label-value')?.querySelector('[slot="label"]');
        if (!consoleLabel) return;
        let summary = doc.getElementById('tm-console-metrics');
        if (!summary) {
            summary = doc.createElement('span');
            summary.id = 'tm-console-metrics';
            summary.style.cssText = 'margin-left:8px;color:#8a93ab;font-size:.85em;font-weight:400;';
        }
        const runControl = runButton.closest('oj-c-button') || runButton;
        if (summary.nextElementSibling !== runControl) consoleLabel.insertBefore(summary, runControl);

        const metrics = [...doc.querySelectorAll('oj-c-input-text[label-hint]')];
        const matchesMetric = (input, token, label) =>
            input.getAttribute('label-hint')?.includes(token) ||
            input.labelHint === label ||
            input.querySelector('label')?.textContent.trim() === label;
        const elapsed = metrics.find(input => matchesMetric(input, 'CX_CPQ_BML_ELAPSED_TIME', 'Elapsed Time'));
        const scriptSize = metrics.find(input => matchesMetric(input, 'CX_CPQ_BML_SCRIPT_SIZE', 'Script Size'));
        const elapsedValue = elapsed?.value;
        const sizeValue = scriptSize?.value;
        const parts = [];

        if (elapsedValue !== undefined && elapsedValue !== null && elapsedValue !== '') {
            const elapsedText = String(elapsedValue).replace(/\s*(ms|milliseconds?)$/i, '');
            parts.push(`${elapsedText}ms`);
        }
        if (sizeValue !== undefined && sizeValue !== null && sizeValue !== '') {
            const sizeText = String(sizeValue).replace(/\s*bytes?$/i, '');
            parts.push(`${sizeText} bytes`);
        }

        setTextIfChanged(summary, parts.length ? `(${parts.join(', ')})` : '');
        [elapsed, scriptSize].forEach(input => setHiddenIfChanged(input, parts.length > 0));
    }

    async function copyReturnData(event) {
        const button = event.currentTarget;
        try {
            const text = findReturnDataArea()?.querySelector('textarea')?.value;
            if (text === undefined) throw new Error('Return Data field not found.');
            await navigator.clipboard.writeText(text);
            flashStatus(button, true);
        } catch (error) {
            console.error('Copy failed:', error);
            showActionNotice(button, `Copy failed: ${error.message}`);
        }
    }

    // ---------------------------------------------------------------------------
    // Copy for VSCode
    //
    // Copies the current BML script plus metadata to the clipboard as a JSON
    // envelope. A VS Code user task (tools/open-bml-from-clipboard.sh, setup in
    // tools/vscode-task-setup.md) reads it, creates the folder structure and
    // file under the project root, and opens it. Clipboard transport is immune
    // to page CSP and needs no extensions or credentials.
    // ---------------------------------------------------------------------------

    const VSCODE_SETTING_DEFAULTS = {
        projectRoot: '' // local folder that holds one project folder per CPQ host
    };

    function getVsCodeSettings() {
        const stored = GM_getValue('vscodeSettings', {});
        return { ...VSCODE_SETTING_DEFAULTS, ...stored };
    }

    function configureVsCodeSettings() {
        const settings = getVsCodeSettings();
        const value = prompt('Local project root folder (e.g. /Users/you/bml-projects):', settings.projectRoot ?? '');
        if (value === null) return; // cancelled; keep previously saved value
        settings.projectRoot = value.trim();
        GM_setValue('vscodeSettings', settings);
        showActionNotice(null, 'VS Code integration settings saved.', false);
    }

    if (typeof GM_registerMenuCommand === 'function') {
        GM_registerMenuCommand('Configure "Copy for VSCode"…', configureVsCodeSettings);
    }

    // --- Message field extraction (best-effort; log diagnostics when unsure) ---

    // The CPQ site host; BigTools uses this as the per-site project folder name.
    function getVsHostName() {
        return unsafeWindow.location.hostname;
    }

    // Subfolder inside the project the file belongs to, following the BigTools
    // project convention: utils/, config/<family>/<RuleCategory>/, and
    // commerce/<process>/<Category>/ (Document scripts split transaction vs
    // transactionLine). attributeName scripts on the bml-edit page carry the
    // context in plain URL params.
    const CONFIG_RULE_FOLDERS = {
        // ruleTypeCode → folder name; extend as more codes are confirmed
        1: 'Recommendations',
        2: 'Constraints',
        3: 'Hiding',
        4: 'Pricing'
    };

    // Legacy pages identify process/document/action only by numeric id (URL
    // params and hidden inputs). general.user.js and admin-quick-links.user.js
    // harvest id → variable-name pairs from admin list pages into shared
    // localStorage; resolve through that map to mirror the modern layout.
    function getLegacyCommerceVar(kind, id) {
        if (!id) return '';
        try {
            const stored = JSON.parse(localStorage.getItem('tmCommerceVars') || '{}');
            return stored?.[`${kind}:${id}`]?.v || '';
        } catch {
            return '';
        }
    }

    function getLegacyPageId(name) {
        return new URLSearchParams(unsafeWindow.location.search).get(name)
            || doc.querySelector(`input[name="${name}"]`)?.value
            || '';
    }

    function getVsFileGroup() {
        const params = new URLSearchParams(unsafeWindow.location.search);
        // Legacy JSP editors: resolve the page's numeric ids to variable names
        // where the harvest map knows them; bucket under _legacy otherwise.
        if (isLegacyBmlRoute()) {
            const path = currentRoute();
            if (path.includes('/commerce/')) {
                const processVar = getLegacyCommerceVar('p', getLegacyPageId('process_id'))
                    || legacyPendingContext?.processVar;
                const documentVar = getLegacyCommerceVar('d', getLegacyPageId('document_id'))
                    || legacyPendingContext?.documentVar;
                if (processVar) {
                    // Commerce rule scripts nest under Rules/<Hiding|Constraint|
                    // Validation> (rule type from the View Function stash).
                    const ruleFolder = legacyPendingContext?.ruleType
                        ? `Rules/${legacyPendingContext.ruleType.replace(/\W+/g, '')}` : '';
                    return ['commerce', processVar, documentVar && `Document/${documentVar}`, ruleFolder]
                        .filter(Boolean).join('/');
                }
                console.warn('[tm-vscode] process_id not in tmCommerceVars yet — open the commerce process admin pages once to harvest variable names; filing under commerce/_legacy.');
                return 'commerce/_legacy';
            }
            if (path.includes('/configuration/')) return 'config/_legacy';
            return 'utils';
        }
        const type = params.get('type');
        const functionType = params.get('functionType') || '';
        if (type === 'commerce') {
            const process = params.get('process') || 'process';
            // Library functions live at the process level, not under Document.
            // They are addressed by `name` (+ isStandardFunction), with no
            // functionType — document scripts carry a functionType instead.
            if (/LIB/i.test(functionType) || (params.get('name') && !functionType)) {
                return `commerce/${process}/LibFuncs`;
            }
            const documentVar = params.get('document') || '';
            return ['commerce', process, documentVar && `Document/${documentVar}`]
                .filter(Boolean).join('/');
        }
        if (type === 'config') {
            const family = params.get('productFamily') || 'config';
            const folder = CONFIG_RULE_FOLDERS[params.get('ruleTypeCode')] || 'Rules';
            // tmRuleVar (added by the quick-edit links in general.user.js) nests
            // the rule's own folder, matching the BigTools layout exactly.
            const ruleVar = params.get('tmRuleVar');
            return ['config', family, folder, ruleVar].filter(Boolean).join('/');
        }
        return 'utils';
    }

    // The script's variable name; becomes the file name (<varName>.bml).
    // Config rule action scripts get the BigTools-style suffix.
    // Context stashed by general.user.js at "View Function" click time (the
    // APEX button navigates via dynamic actions, so no URL could carry it).
    // Consumed once on legacy editor load; also taught to tmCommerceVars so
    // later direct visits resolve without the click-through.
    const legacyPendingContext = (() => {
        if (!unsafeWindow.location.pathname.includes('/cpq/admin/')) return null;
        try {
            const pending = JSON.parse(localStorage.getItem('tmLegacyBmlPending') || 'null');
            if (!pending?.varName || Date.now() - (pending.ts || 0) > 2 * 60 * 1000) return null;
            localStorage.removeItem('tmLegacyBmlPending');
            const actionId = new URLSearchParams(unsafeWindow.location.search).get('action_id');
            if (actionId) {
                try {
                    const stored = JSON.parse(localStorage.getItem('tmCommerceVars') || '{}') || {};
                    stored[`a:${actionId}`] = { v: pending.varName, t: Date.now() };
                    localStorage.setItem('tmCommerceVars', JSON.stringify(stored));
                } catch { /* best effort */ }
            }
            return pending;
        } catch {
            return null;
        }
    })();

    // Legacy script names, best source first: the View Function click stash,
    // then the harvested id → var map. Attribute formula editors name as the
    // attribute; action scripts as the action var plus which formulas hook
    // (the title only names the hook — identical for every action, so it
    // can't be the name).
    function getLegacyVarName() {
        const attrVar = getLegacyCommerceVar('attr', getLegacyPageId('attribute_id'));
        if (attrVar) return attrVar;
        const actionVar = legacyPendingContext?.varName
            || getLegacyCommerceVar('a', getLegacyPageId('action_id'));
        if (!actionVar) return '';
        const title = doc.title;
        const hook = /before\s+formulas/i.test(title) ? '_beforeFormulas'
            : /after\s+formulas/i.test(title) ? '_afterFormulas'
                : /validat/i.test(title) ? '_validation'
                    : /condition/i.test(title) ? '_condition'
                        : /action/i.test(title) ? '_action'
                            : legacyPendingContext?.hook ? `_${legacyPendingContext.hook}` : '';
        return actionVar + hook;
    }

    function getVsVarName() {
        if (isLegacyBmlRoute()) {
            const legacyName = getLegacyVarName();
            if (legacyName) return legacyName;
            // otherwise fall through: attribute formula and library editors
            // carry the name in URL params or form inputs like modern pages
        }
        const params = new URLSearchParams(unsafeWindow.location.search);
        const functionType = params.get('functionType') || '';
        const attributeName = params.get('attributeName');
        const ruleVar = params.get('tmRuleVar');
        const rulePrefix = ruleVar ? `${ruleVar}_` : '';
        if (attributeName && functionType === 'CONFIG_RULE_ACTION') return `${rulePrefix}${attributeName}_ConfigRuleAction`;
        if (attributeName && functionType === 'CONFIG_RULE_COND') return `${ruleVar || attributeName}_ConfigRuleCondition`;
        for (const key of ['attributeName', 'varName', 'variable_name', 'variableName', 'function_name', 'functionName', 'name']) {
            const value = params.get(key);
            if (value) return value.trim();
        }
        for (const selector of [
            'input[name="variableName"]', 'input[name="varName"]', 'input[name="variable_name"]',
            '[id*="variableName" i]', '[id*="varName" i]'
        ]) {
            const el = doc.querySelector(selector);
            const value = el?.value ?? el?.textContent;
            if (value?.trim()) return value.trim();
        }
        // Legacy last resort: the sanitized title. Collides across actions
        // (every before-formulas script shares the area name) — the debug dump
        // in openInVsCode shows what was missing when this happens.
        if (isLegacyBmlRoute()) {
            const title = doc.title.replace(/^.*?:\s*/, '').trim();
            if (title) {
                console.warn('[tm-vscode] falling back to title-derived name — action/attribute variable name was not resolvable.');
                return title.replace(/\W+/g, '_').replace(/^_+|_+$/g, '');
            }
        }
        console.warn('[tm-vscode] varName not found. URL params:', unsafeWindow.location.search,
            'candidate inputs:', [...doc.querySelectorAll('input[name], input[id]')].slice(0, 40)
                .map(i => `${i.name || i.id}=${(i.value || '').slice(0, 40)}`));
        return '';
    }

    // The BML source code to send. Probes the editors CPQ pages are known to use.
    function getVsFileContent() {
        // EditArea (legacy JSPs): the hidden bm_script textarea only syncs on
        // submit, so read the live value through editAreaLoader when present.
        const legacyScript = unsafeWindow.document.querySelector('textarea[name="bm_script"]');
        if (legacyScript) {
            const text = unsafeWindow.editAreaLoader?.getValue?.(legacyScript.id) ?? legacyScript.value;
            if (text?.trim()) return text;
        }
        // CodeMirror (legacy pages attach the instance to the wrapper element)
        for (const wrapper of unsafeWindow.document.querySelectorAll('.CodeMirror')) {
            const text = wrapper.CodeMirror?.getValue?.();
            if (text?.trim()) return text;
        }
        // ACE editor
        const aceEl = unsafeWindow.document.querySelector('.ace_editor');
        if (aceEl && unsafeWindow.ace) {
            const text = unsafeWindow.ace.edit(aceEl)?.getValue?.();
            if (text?.trim()) return text;
        }
        // Monaco (Redwood pages)
        const monacoEditors = unsafeWindow.monaco?.editor?.getEditors?.() || [];
        for (const editor of monacoEditors) {
            const text = editor.getValue?.();
            if (text?.trim()) return text;
        }
        // Plain textareas: pick the largest with content
        const textareas = [...doc.querySelectorAll('textarea')]
            .map(t => ({ t, value: t.value || '' }))
            .filter(({ value }) => value.trim())
            .sort((a, b) => b.value.length - a.value.length);
        if (textareas.length) return textareas[0].value;

        console.warn('[tm-vscode] fileContent not found.',
            'CodeMirror:', unsafeWindow.document.querySelectorAll('.CodeMirror').length,
            'ace:', Boolean(aceEl), 'monaco editors:', monacoEditors.length,
            'textareas:', doc.querySelectorAll('textarea').length);
        return '';
    }

    function buildVsCodeEnvelope(settings) {
        return {
            tm: 'bigtools-open',
            projectRoot: settings.projectRoot,
            hostName: getVsHostName(),
            fileGroup: getVsFileGroup(),
            varName: getVsVarName(),
            fileExtension: '.bml',
            content: getVsFileContent()
        };
    }

    // Diagnostics for legacy pages: dump everything the copy decision was
    // based on, so misfiled copies show exactly which lookup came up empty.
    function logLegacyDebug(envelope) {
        const ids = Object.fromEntries(['area', 'process_id', 'document_id', 'action_id', 'attribute_id']
            .map(name => [name, getLegacyPageId(name)]));
        console.info('[tm-vscode] legacy page details', {
            url: unsafeWindow.location.href,
            title: doc.title,
            ids,
            pendingContext: legacyPendingContext || '(none)',
            resolved: {
                processVar: getLegacyCommerceVar('p', ids.process_id) || '(not harvested)',
                documentVar: getLegacyCommerceVar('d', ids.document_id) || '(not harvested)',
                actionVar: getLegacyCommerceVar('a', ids.action_id) || '(not harvested)',
                attributeVar: getLegacyCommerceVar('attr', ids.attribute_id) || '(not harvested)'
            },
            tmCommerceVarsEntries: (() => {
                try { return Object.keys(JSON.parse(localStorage.getItem('tmCommerceVars') || '{}')).length; } catch { return 'unreadable'; }
            })(),
            hiddenInputs: [...doc.querySelectorAll('input[type="hidden"][name]')].slice(0, 40)
                .map(input => `${input.name}=${String(input.value).slice(0, 60)}`),
            chosen: { fileGroup: envelope.fileGroup, varName: envelope.varName }
        });
    }

    function openInVsCode(event) {
        const button = event.currentTarget;
        try {
            // projectRoot is optional: the VS Code task runs workspace-relative and
            // only falls back to the envelope's projectRoot when run elsewhere.
            const settings = getVsCodeSettings();
            const envelope = buildVsCodeEnvelope(settings);
            if (isLegacyBmlRoute()) logLegacyDebug(envelope);
            if (!envelope.varName) throw new Error('Could not determine the script name — see the browser console for what was probed.');
            if (!envelope.content) throw new Error('Could not read the script contents — see the browser console for what was probed.');
            GM_setClipboard(JSON.stringify(envelope), 'text');
            showActionNotice(button,
                `Copied ${envelope.varName}.bml for VS Code — run the "Open BML from clipboard" task there (⌘⇧B or your keybinding).`,
                false, true);
        } catch (error) {
            console.error('Copy for VSCode failed:', error);
            showActionNotice(button, `Copy for VSCode failed: ${error.message}`);
        }
    }

    const currentRoute = () => unsafeWindow.location.pathname;
    const isBmlEditorRoute = () => currentRoute().includes('/bml/bml-edit');
    const isPipelineViewerRoute = () => currentRoute().includes('pipeline_viewer_config.jsp');
    const isBmlLibraryRoute = () => currentRoute().includes('/spring/bmllibrary');
    // Legacy JSP BML editors (e.g. commerce rule actions via edit_rule_inputs.jsp)
    // render an EditArea over a hidden bm_script textarea; detect by content,
    // not path, since many admin JSPs embed the same editor.
    const isLegacyBmlRoute = () => currentRoute().includes('/cpq/admin/') && Boolean(doc.querySelector('textarea[name="bm_script"]'));

    function ensureBmlEditorButtons() {
        ensureTesterInputPanel();
        ensurePrintDataControl();
        if (!doc.getElementById('tm-load-tester-attributes')) {
            const anchor = doc.querySelector(PROPERTIES_BUTTON)?.closest('oj-c-button');
            anchor?.after(createButton('tm-load-tester-attributes', '📋 Load Tester Attributes', loadTesterAttributes));
        }
            if (!doc.getElementById('tm-copy-tester-attributes')) {
                const loadButton = doc.getElementById('tm-load-tester-attributes');
                loadButton?.after(createButton('tm-copy-tester-attributes', '⎘ Copy Tester Attributes', copyTesterAttributes));
            }
        if (!doc.getElementById('tm-open-in-vscode')) {
            const copyButton = doc.getElementById('tm-copy-tester-attributes');
            copyButton?.after(createButton('tm-open-in-vscode', '⧉ Copy for VSCode', openInVsCode));
        }
        const returnData = findReturnDataArea();
        if (returnData && returnData.previousElementSibling?.id !== 'tm-copy-return-data') {
            doc.getElementById('tm-copy-return-data')?.remove();
            const copyButton = createButton('tm-copy-return-data', '⎘ Copy Results', copyReturnData);
            copyButton.style.cssText += 'height: 28px; margin: 4px 0;';
            returnData.before(copyButton);
        }
    }

    function ensurePipelineCopyButton() {
        if (doc.getElementById('tm-copy-tester-attributes')) return;
        const configXml = doc.querySelector("textarea[name='configXML']");
        const pageTabs = doc.querySelector('ul.page-tabs[role="tablist"]');
        if (!configXml || !pageTabs) return;
        const copyButton = createButton('tm-copy-tester-attributes', '⎘ Copy Test Attr Values', copyDebug);
        copyButton.style.cssText += 'height: 25px;';
        pageTabs.appendChild(copyButton);
    }

    // The Spring BML Library page gets no other enhancements — just the
    // "Copy for VSCode" button, slotted into the ExtJS footer button row
    // (Validate / Apply / Update / Back), falling back to a floating button.
    function ensureBmlLibraryButton() {
        if (doc.getElementById('tm-open-in-vscode')) return;
        if (!doc.body) return;
        const button = createButton('tm-open-in-vscode', '⧉ Copy for VSCode', openInVsCode);
        const validateBtn = [...doc.querySelectorAll('.x-panel-btns button.x-btn-text')]
            .find(candidate => candidate.textContent.trim() === 'Validate');
        const buttonRow = validateBtn?.closest('td.x-panel-btn-td');
        if (buttonRow) {
            const cell = doc.createElement('td');
            cell.className = 'x-panel-btn-td';
            button.style.cssText += 'white-space:nowrap;margin-right:6px;';
            cell.append(button);
            buttonRow.before(cell);
        } else {
            button.style.cssText += 'position:fixed;right:20px;top:14px;z-index:2147483646;';
            doc.body.append(button);
        }
    }

    // Legacy JSP editors: slot the button into the Check / Save link row,
    // falling back to a floating button.
    function ensureLegacyBmlButton() {
        if (doc.getElementById('tm-open-in-vscode')) return;
        if (!doc.body) return;
        const button = createButton('tm-open-in-vscode', '⧉ Copy for VSCode', openInVsCode);
        // Each legacy action is its own table.plain-button[role=button] widget
        // inside a <td> of a shared button row — anything inserted inside the
        // Check widget gets hit by its click handling. Give our button its own
        // sibling cell at the end of that row, and stop clicks from bubbling
        // into the page's delegated handlers.
        button.addEventListener('click', event => {
            event.preventDefault();
            event.stopPropagation();
        });
        const checkLink = [...doc.querySelectorAll('a.button-text')]
            .find(candidate => /^check/i.test(candidate.textContent.trim()));
        const widgetCell = checkLink?.closest('table.plain-button')?.closest('td');
        if (widgetCell) {
            const cell = doc.createElement('td');
            cell.style.cssText = 'padding-left:16px;vertical-align:middle;';
            cell.addEventListener('click', event => event.stopPropagation());
            cell.append(button);
            widgetCell.parentElement.append(cell);
        } else {
            button.style.cssText += 'position:fixed;right:20px;top:14px;z-index:2147483646;';
            doc.body.append(button);
        }
    }

    function initializeCurrentRoute() {
        if (isBmlEditorRoute()) ensureBmlEditorButtons();
        if (isPipelineViewerRoute()) ensurePipelineCopyButton();
        if (isBmlLibraryRoute()) ensureBmlLibraryButton();
        if (isLegacyBmlRoute()) ensureLegacyBmlButton();
    }

    const pageObserver = new MutationObserver(initializeCurrentRoute);
    if (doc.body) pageObserver.observe(doc.body, { childList: true, subtree: true });
    initializeCurrentRoute();

    const history = unsafeWindow.history;
    ['pushState', 'replaceState'].forEach(method => {
        const original = history[method];
        history[method] = function (...args) {
            const result = original.apply(this, args);
            initializeCurrentRoute();
            return result;
        };
    });
    unsafeWindow.addEventListener('popstate', initializeCurrentRoute);
    unsafeWindow.addEventListener('hashchange', initializeCurrentRoute);

})();
}

/* ========== log-viewer.user.js (v1.1) ========== */
if (tmSuiteMatches(["https://*.oraclegovcloud2.com/admin/log/log_file.jsp*", "https://*.bigmachines.com/admin/log/log_file.jsp*", "https://*.oraclegovcloud2.com/*/admin/log/log_file.jsp*", "https://*.bigmachines.com/*/admin/log/log_file.jsp*"])) {
(function () {
    'use strict';

    // Feature toggle (managed from general.user.js "CPQ feature toggles"
    // dialog; shared localStorage store, per site; checked at init only).
    try {
        if (JSON.parse(localStorage.getItem('tmFeatureToggles') || '{}')['log-viewer'] === false) return;
    } catch { /* unreadable store = enabled */ }

    // e.g. "02 Nov 2026 15:57:57,372 [ERROR]  - message"
    const ENTRY_RE = /^(\d{2} \w{3} \d{4} \d{2}:\d{2}:\d{2},\d{3}) \[(\w+)\]\s*-?\s*(.*)$/;

    const LEVEL_COLORS = {
        ERROR: '#ff6b6b',
        WARN: '#f2a93b',
        INFO: '#7fb4f5',
        DEBUG: '#8fc9a3',
        TRACE: '#a08fd0'
    };

    const KNOWN_NODES_KEY = `knownNodes_${window.location.host}`; // legacy per-script GM storage
    // Shared with other qol scripts (admin-quick-links records nodes on every page)
    const NODE_STORE_KEY = 'tmKnownNodes';
    const NODE_CHIP_COLORS = ['#7fb4f5', '#8fc9a3', '#f2a93b', '#a08fd0', '#ff8fa3', '#6fd3d3'];

    function getKnownNodes() {
        let nodes = [];
        try { nodes = JSON.parse(localStorage.getItem(NODE_STORE_KEY) || '[]'); } catch { /* reset below */ }
        if (!Array.isArray(nodes)) nodes = [];
        // merge nodes recorded before the move from GM storage to localStorage
        GM_getValue(KNOWN_NODES_KEY, []).forEach(name => { if (!nodes.includes(name)) nodes.push(name); });
        return nodes;
    }

    function saveKnownNodes(nodes) {
        localStorage.setItem(NODE_STORE_KEY, JSON.stringify(nodes));
    }

    // Log file names seen on this site, shared via localStorage like the nodes
    const LOG_FILES_KEY = 'tmKnownLogFiles';
    const LAST_LOG_FILE_KEY = 'tmLastLogFile';

    function getKnownLogFiles() {
        let files = [];
        try { files = JSON.parse(localStorage.getItem(LOG_FILES_KEY) || '[]'); } catch { /* reset */ }
        return Array.isArray(files) ? files : [];
    }

    function recordLogFile(fileName) {
        const files = getKnownLogFiles();
        if (!files.includes(fileName)) {
            files.push(fileName);
            localStorage.setItem(LOG_FILES_KEY, JSON.stringify(files));
        }
        localStorage.setItem(LAST_LOG_FILE_KEY, fileName);
    }

    function getCurrentNode() {
        const value = document.cookie.split('; ').find(c => c.startsWith('APACHE_LB_NODE='))?.split('=')[1];
        return value ? decodeURIComponent(value) : null;
    }

    function setNodeCookie(nodeName) {
        // Only the stickiness cookie is touched; session cookies are left alone.
        document.cookie = `APACHE_LB_NODE=${nodeName}; path=/`;
    }

    function nodeChipColor(nodeName) {
        const hash = [...String(nodeName)].reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
        return NODE_CHIP_COLORS[hash % NODE_CHIP_COLORS.length];
    }

    // "02 Nov 2026 15:57:57,372" -> epoch ms (NaN if unparseable)
    const MONTHS = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
    function parseTimestamp(ts) {
        const m = /^(\d{2}) (\w{3}) (\d{4}) (\d{2}):(\d{2}):(\d{2}),(\d{3})$/.exec(ts);
        if (!m) return NaN;
        return new Date(+m[3], MONTHS[m[2]] ?? 0, +m[1], +m[4], +m[5], +m[6], +m[7]).getTime();
    }

    // Find the element holding the raw log text. The log page markup varies, so
    // probe the likely containers and keep whichever holds timestamped entries.
    function findLogSource(doc = document) {
        const candidates = [
            ...doc.querySelectorAll('pre'),
            ...doc.querySelectorAll('textarea'),
            doc.body
        ];
        for (const el of candidates) {
            const text = el.tagName === 'TEXTAREA' ? el.value : el.innerText ?? el.textContent;
            if (text && ENTRY_RE.test(text.split('\n', 50).find(line => ENTRY_RE.test(line)) || '')) {
                return { element: el, text };
            }
        }
        return null;
    }

    function parseEntries(text) {
        const entries = [];
        let current = null;
        for (const line of text.split('\n')) {
            const match = ENTRY_RE.exec(line);
            if (match) {
                if (current) entries.push(current);
                current = { ts: match[1], lvl: match[2], msg: match[3], body: [] };
            } else if (current) {
                current.body.push(line);
            }
        }
        if (current) entries.push(current);
        return entries;
    }

    function buildViewer(entries) {
        const root = document.createElement('div');
        root.id = 'tm-log-viewer';

        const header = document.createElement('div');
        header.className = 'tm-lv-header';

        // Which log file is being viewed; options come from files seen before
        const fileSelect = document.createElement('select');
        fileSelect.className = 'tm-lv-node-select';
        fileSelect.title = 'Switch log file';
        header.append(fileSelect);

        function refreshFiles(current) {
            fileSelect.textContent = '';
            const files = getKnownLogFiles();
            if (current && !files.includes(current)) files.push(current);
            files.forEach(name => {
                const option = document.createElement('option');
                option.value = name;
                option.textContent = name;
                fileSelect.append(option);
            });
            const other = document.createElement('option');
            other.value = '__other__';
            other.textContent = 'Other…';
            fileSelect.append(other);
            fileSelect.value = current || files[0] || '__other__';
        }

        // Logs are node-specific; surface which LB node served this page and let the
        // user re-pin the APACHE_LB_NODE stickiness cookie to a previously seen node.
        const node = document.createElement('span');
        node.className = 'tm-lv-node';
        node.title = 'From the APACHE_LB_NODE cookie';
        header.append(node);

        const nodeSelect = document.createElement('select');
        nodeSelect.className = 'tm-lv-node-select';
        nodeSelect.title = 'Switch to a known node (sets APACHE_LB_NODE and reloads)';
        header.append(nodeSelect);

        const mergeButton = document.createElement('button');
        mergeButton.type = 'button';
        mergeButton.textContent = '⇄ Merge nodes';
        mergeButton.title = 'Fetch this log from every known node and show the combined output in chronological order';
        header.append(mergeButton);

        function renderNodeOptions(current, knownNodes) {
            nodeSelect.textContent = '';
            const placeholder = document.createElement('option');
            placeholder.value = '';
            placeholder.textContent = 'Switch node…';
            nodeSelect.append(placeholder);
            knownNodes.forEach(name => {
                const option = document.createElement('option');
                option.value = name;
                option.textContent = name === current ? `${name} (current)` : name;
                option.disabled = name === current;
                nodeSelect.append(option);
            });
            nodeSelect.value = '';
            nodeSelect.hidden = knownNodes.length < 2;
            mergeButton.hidden = knownNodes.length < 2;
        }

        function refreshNode(requestedNode = null) {
            const current = getCurrentNode();
            const knownNodes = getKnownNodes();
            if (current && !knownNodes.includes(current)) {
                knownNodes.push(current);
                saveKnownNodes(knownNodes);
            }
            if (requestedNode && current !== requestedNode) {
                node.textContent = `Node: ${current || 'unknown'} (pin to ${requestedNode} failed — LB overrode it)`;
                node.classList.add('tm-lv-node-warn');
            } else {
                node.textContent = `Node: ${current || 'unknown'}`;
                node.classList.remove('tm-lv-node-warn');
            }
            renderNodeOptions(current, knownNodes);
            return current;
        }
        refreshNode();

        const filter = document.createElement('input');
        filter.type = 'search';
        filter.placeholder = 'Filter entries…';
        header.append(filter);

        const levelWrap = document.createElement('span');
        levelWrap.className = 'tm-lv-levels';
        header.append(levelWrap);

        const reloadButton = document.createElement('button');
        reloadButton.type = 'button';
        reloadButton.textContent = '↻ Reload';
        header.append(reloadButton);

        const rawToggle = document.createElement('button');
        rawToggle.type = 'button';
        rawToggle.textContent = 'Show raw log';
        header.append(rawToggle);

        const count = document.createElement('span');
        count.className = 'tm-lv-count';
        header.append(count);

        const list = document.createElement('div');
        let rows = [];
        let boxes = [];

        function renderLevels(levels) {
            const previous = new Map(boxes.map(box => [box.value, box.checked]));
            levelWrap.textContent = '';
            boxes = levels.map(lvl => {
                const label = document.createElement('label');
                const box = document.createElement('input');
                box.type = 'checkbox';
                box.checked = previous.get(lvl) ?? true;
                box.value = lvl;
                box.addEventListener('change', apply);
                const name = document.createElement('span');
                name.textContent = lvl;
                name.style.color = LEVEL_COLORS[lvl] || '#d6d9e0';
                label.append(box, name);
                levelWrap.append(label);
                return box;
            });
        }

        function renderRows(entries) {
            list.textContent = '';
            rows = entries.map(entry => {
                const details = document.createElement('details');
                details.dataset.lvl = entry.lvl;
                const summary = document.createElement('summary');
                const ts = document.createElement('span');
                ts.className = 'tm-lv-ts';
                ts.textContent = entry.ts;
                const lvl = document.createElement('span');
                lvl.className = 'tm-lv-lvl';
                lvl.textContent = entry.lvl;
                lvl.style.color = LEVEL_COLORS[entry.lvl] || '#d6d9e0';
                summary.append(ts, lvl);
                if (entry.node) {
                    const chip = document.createElement('span');
                    chip.className = 'tm-lv-node-chip';
                    chip.textContent = entry.node;
                    chip.title = `Served by node ${entry.node}`;
                    chip.style.color = nodeChipColor(entry.node);
                    chip.style.borderColor = nodeChipColor(entry.node);
                    summary.append(chip);
                }
                const msg = document.createElement('span');
                msg.className = 'tm-lv-msg';
                msg.textContent = entry.msg.trim() || entry.body.find(line => line.trim()) || '';
                summary.append(msg);
                details.append(summary);
                const body = entry.body.join('\n').replace(/^\n+|\n+$/g, '');
                if (body) {
                    const pre = document.createElement('pre');
                    pre.textContent = body;
                    details.append(pre);
                }
                list.append(details);
                return details;
            });
        }

        function apply() {
            const query = filter.value.toLowerCase();
            const wanted = new Set(boxes.filter(box => box.checked).map(box => box.value));
            let shown = 0;
            for (const row of rows) {
                const visible = wanted.has(row.dataset.lvl) &&
                    (!query || row.textContent.toLowerCase().includes(query));
                row.classList.toggle('tm-lv-hidden', !visible);
                if (visible) shown++;
            }
            count.textContent = `${shown} / ${rows.length} entries`;
        }
        filter.addEventListener('input', apply);

        function setEntries(entries) {
            renderLevels([...new Set(entries.map(entry => entry.lvl))]);
            renderRows(entries);
            apply();
        }
        setEntries(entries);

        function setNodeLabel(text, warn = false) {
            node.textContent = text;
            node.classList.toggle('tm-lv-node-warn', warn);
        }

        root.append(header, list);
        return { root, rawToggle, reloadButton, setEntries, refreshNode, nodeSelect, mergeButton, setNodeLabel, fileSelect, refreshFiles, count };
    }

    GM_addStyle(`
        #tm-log-viewer { font: 13px/1.45 ui-monospace, Menlo, Consolas, monospace; background: #14161c; color: #d6d9e0; text-align: left; }
        #tm-log-viewer .tm-lv-header { position: sticky; top: 0; z-index: 10; background: #1c1f28; padding: 10px 16px; border-bottom: 1px solid #333a4d; display: flex; gap: 12px; align-items: center; flex-wrap: wrap; }
        #tm-log-viewer .tm-lv-header input[type=search] { background: #262b38; color: #d6d9e0; border: 1px solid #3c4458; border-radius: 6px; padding: 6px 10px; width: 320px; }
        #tm-log-viewer .tm-lv-node { font-weight: 700; color: #ffd479; background: #2b2615; border: 1px solid #5a4a22; border-radius: 6px; padding: 5px 10px; }
        #tm-log-viewer .tm-lv-node-warn { color: #ff6b6b; border-color: #ff6b6b; }
        #tm-log-viewer .tm-lv-node-select { background: #262b38; color: #d6d9e0; border: 1px solid #3c4458; border-radius: 6px; padding: 5px 8px; font: inherit; cursor: pointer; }
        #tm-log-viewer .tm-lv-node-chip { flex: none; border: 1px solid; border-radius: 999px; padding: 0 8px; font-size: 11px; line-height: 1.6; }
        #tm-log-viewer .tm-lv-levels { display: inline-flex; gap: 12px; align-items: center; }
        #tm-log-viewer .tm-lv-header label { display: inline-flex; gap: 4px; align-items: center; cursor: pointer; font-size: 12px; font-weight: 700; }
        #tm-log-viewer .tm-lv-header button { background: #262b38; color: #d6d9e0; border: 1px solid #3c4458; border-radius: 6px; padding: 6px 10px; cursor: pointer; }
        #tm-log-viewer .tm-lv-count { color: #8a93ab; font-size: 12px; margin-left: auto; }
        #tm-log-viewer details { border-bottom: 1px solid #242938; }
        #tm-log-viewer details[open] { background: #1a1e29; }
        #tm-log-viewer summary { display: flex; gap: 10px; padding: 4px 16px; cursor: pointer; white-space: nowrap; overflow: hidden; list-style: none; }
        #tm-log-viewer summary::-webkit-details-marker { display: none; }
        #tm-log-viewer summary:hover { background: #222736; }
        #tm-log-viewer .tm-lv-ts { color: #8a93ab; flex: none; }
        #tm-log-viewer .tm-lv-lvl { flex: none; width: 52px; font-weight: 700; }
        #tm-log-viewer .tm-lv-msg { overflow: hidden; text-overflow: ellipsis; }
        #tm-log-viewer pre { margin: 0; padding: 8px 16px 12px 90px; white-space: pre-wrap; word-break: break-word; color: #b9bfcf; }
        #tm-log-viewer .tm-lv-hidden { display: none; }
        .tm-lv-raw-hidden { display: none !important; }
    `);

    function init() {
        if (document.getElementById('tm-log-viewer')) return;
        const pageWindow = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
        const getToken = () => pageWindow._BM_CSRF_TOKEN ||
            document.querySelector('input[name="token"]')?.value || '';

        // File name rendered into the page; empty on the "{{fileName}}" template
        // that a plain GET (e.g. the quick-links tab) produces.
        function getPageFileName() {
            const name = document.querySelector('input[name="fileName"]')?.value ||
                /Log File\s+(\S+)/.exec(document.body?.querySelector('table:first-of-type td.top-bar')?.textContent || '')?.[1] || '';
            return name.includes('{{') ? '' : name;
        }

        let source = findLogSource();
        let entries = source ? parseEntries(source.text) : [];
        let currentFileName = getPageFileName() ||
            localStorage.getItem(LAST_LOG_FILE_KEY) || 'bm.log';
        let needsAutoLoad = false;

        if (!source || !entries.length) {
            // Empty template (GET) — drive the POST ourselves if the token is available
            if (!getToken()) return;
            needsAutoLoad = true;
            if (!source) {
                const raw = document.createElement('pre');
                raw.className = 'tm-lv-raw-hidden';
                document.body.append(raw);
                source = { element: raw, text: '' };
                entries = [];
            }
        } else {
            recordLogFile(currentFileName);
        }

        const { root, rawToggle, reloadButton, setEntries, refreshNode, nodeSelect, mergeButton, setNodeLabel, fileSelect, refreshFiles } = buildViewer(entries);
        refreshFiles(currentFileName);

        // POST the log request (the page is served by fileName + CSRF token; a plain
        // GET only returns the empty "{{fileName}}" template) and parse the result.
        async function fetchLogEntries() {
            const { fileName, token } = getReloadParams();
            if (!token) throw new Error('CSRF token (_BM_CSRF_TOKEN) not found on this page.');
            const response = await fetch(window.location.href, {
                method: 'POST',
                credentials: 'same-origin',
                cache: 'no-store',
                headers: { 'content-type': 'application/x-www-form-urlencoded' },
                body: `fileName=${encodeURIComponent(fileName)}&token=${encodeURIComponent(token)}`
            });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const freshDoc = new DOMParser().parseFromString(await response.text(), 'text/html');
            const fresh = findLogSource(freshDoc);
            if (!fresh) throw new Error('No log entries found in the reloaded page.');
            return { entries: parseEntries(fresh.text), text: fresh.text };
        }

        function updateRawView(text) {
            if (source.element.tagName === 'TEXTAREA') source.element.value = text;
            else source.element.textContent = text;
        }

        async function withBusyButton(button, busyText, action) {
            const buttons = [reloadButton, mergeButton, nodeSelect, fileSelect];
            buttons.forEach(el => { el.disabled = true; });
            const originalText = button.textContent;
            button.textContent = busyText;
            try {
                await action();
                button.textContent = originalText;
            } catch (error) {
                console.error(`${originalText} failed:`, error);
                button.textContent = `${originalText} failed: ${error.message}`;
                setTimeout(() => { button.textContent = originalText; }, 5000);
            } finally {
                buttons.forEach(el => { el.disabled = false; });
            }
        }

        // Reload from the current node. If requestedNode is set, the APACHE_LB_NODE
        // cookie was just pinned to it; afterwards verify the LB honored the pin.
        function reloadLog(requestedNode = null) {
            return withBusyButton(reloadButton, '↻ Reloading…', async () => {
                const { entries, text } = await fetchLogEntries();
                setEntries(entries);
                refreshNode(requestedNode); // re-read the cookie; flags the pin if the LB overrode it
                updateRawView(text);
                recordLogFile(currentFileName);
                refreshFiles(currentFileName);
            });
        }
        reloadButton.addEventListener('click', () => reloadLog());

        fileSelect.addEventListener('change', () => {
            let target = fileSelect.value;
            if (target === '__other__') {
                target = (prompt('Log file name:', currentFileName) || '').trim();
                if (!target) {
                    refreshFiles(currentFileName);
                    return;
                }
            }
            if (!target || target === currentFileName) return;
            currentFileName = target;
            refreshFiles(currentFileName);
            reloadLog();
        });

        nodeSelect.addEventListener('change', () => {
            const target = nodeSelect.value;
            if (!target) return;
            setNodeCookie(target);
            reloadLog(target);
        });

        // Fetch the log from every known node by re-pinning the stickiness cookie per
        // request, tag entries with their node, and present them in timestamp order.
        mergeButton.addEventListener('click', () => withBusyButton(mergeButton, '⇄ Merging…', async () => {
            const knownNodes = getKnownNodes();
            const originalNode = getCurrentNode();
            const merged = [];
            const failed = [];
            try {
                for (const nodeName of knownNodes) {
                    setNodeCookie(nodeName);
                    mergeButton.textContent = `⇄ Fetching ${nodeName}…`;
                    const { entries } = await fetchLogEntries();
                    if (getCurrentNode() !== nodeName) {
                        failed.push(nodeName);
                        continue; // LB overrode the pin; these entries belong to another node
                    }
                    entries.forEach(entry => { entry.node = nodeName; });
                    merged.push(...entries);
                }
            } finally {
                if (originalNode) setNodeCookie(originalNode);
            }
            if (!merged.length) throw new Error(`No node could be fetched (pin failed for: ${failed.join(', ')}).`);
            // Stable sort keeps each node's internal order for identical timestamps
            merged.sort((a, b) => (parseTimestamp(a.ts) || 0) - (parseTimestamp(b.ts) || 0));
            setEntries(merged);
            const okCount = knownNodes.length - failed.length;
            setNodeLabel(
                `Merged ${okCount}/${knownNodes.length} nodes${failed.length ? ` (failed: ${failed.join(', ')})` : ''}`,
                failed.length > 0
            );
            if (failed.length) throw new Error(`pin failed for ${failed.join(', ')}`);
        }));

        // The page is served by a POST of fileName + CSRF token; a plain GET only
        // returns the empty "{{fileName}}" template, so replay that POST to reload.
        function getReloadParams() {
            return { fileName: currentFileName, token: getToken() };
        }

        if (source.element === document.body) {
            // Wrap existing body content so it can be toggled back as the raw view
            const raw = document.createElement('div');
            raw.className = 'tm-lv-raw-hidden';
            raw.append(...document.body.childNodes);
            document.body.append(raw, root);
            source.element = raw;
        } else {
            source.element.classList.add('tm-lv-raw-hidden');
            source.element.before(root);
        }

        rawToggle.addEventListener('click', () => {
            const showRaw = !root.classList.contains('tm-lv-collapsed');
            root.classList.toggle('tm-lv-collapsed', showRaw);
            [...root.children].slice(1).forEach(child => child.classList.toggle('tm-lv-hidden', showRaw));
            source.element.classList.toggle('tm-lv-raw-hidden', !showRaw);
            rawToggle.textContent = showRaw ? 'Show formatted log' : 'Show raw log';
        });

        // Landed on the empty GET template (e.g. via the quick-links tab):
        // fetch the last-used log file immediately.
        if (needsAutoLoad) reloadLog();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
}

/* ========== diagnostic-logs-api.user.js (v1.1) ========== */
if (window.self === window.top && tmSuiteMatches(["https://*.oraclegovcloud2.com/cpq/rest/v19/errorLog*", "https://*.bigmachines.com/cpq/rest/v19/errorLog*", "https://*.oraclegovcloud2.com/cpq/rest/v19/perfLog*", "https://*.bigmachines.com/cpq/rest/v19/perfLog*", "https://*.oraclegovcloud2.com/cpq/rest/v19/printServerLog*", "https://*.bigmachines.com/cpq/rest/v19/printServerLog*"])) {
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
}
})();
