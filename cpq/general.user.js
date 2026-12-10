// ==UserScript==
// @name         CPQ General Improvements
// @namespace    http://tampermonkey.net
// @version      1.10
// @description  General CPQ quality of life tweaks
// @author       Sven Hansen (PW)
// @match        https://*.oraclegovcloud2.com/ords/r/cx-cpq/administration/*
// @match        https://*.oraclegovcloud2.com/*
// @match        https://*.bigmachines.com/ords/r/cx-cpq/administration/*
// @match        https://*.bigmachines.com/*
// @updateURL    https://github.com/Pierce-Washington/cpq-qol-scripts-dist/raw/main/cpq/general.user.js
// @downloadURL  https://github.com/Pierce-Washington/cpq-qol-scripts-dist/raw/main/cpq/general.user.js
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
