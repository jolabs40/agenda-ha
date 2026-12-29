// The styles of the panel.

export const PANEL_STYLES = `
  :host {
    /* the element holding a custom panel grows with it: the screen sets the height */
    display: flex; flex-direction: column; height: 100vh; height: 100dvh; box-sizing: border-box;
    background: var(--primary-background-color); color: var(--primary-text-color);
    font-family: var(--ha-font-family-body, var(--paper-font-body1_-_font-family, Roboto, sans-serif));
    --agenda-line: color-mix(in srgb, var(--divider-color) 75%, transparent);
    --agenda-today: color-mix(in srgb, var(--primary-color) 5%, transparent);
    --agenda-now: var(--error-color, #db4437);
    --agenda-hover: color-mix(in srgb, var(--primary-text-color) 7%, transparent);
    --agenda-track: color-mix(in srgb, var(--primary-text-color) 5%, transparent);
    --agenda-input: color-mix(in srgb, var(--primary-text-color) 3%, var(--card-background-color));
    --agenda-holiday: var(--error-color, #db4437);
    --agenda-vacation: #43a047;
  }
  [hidden] { display: none !important; }
  ha-icon { --mdc-icon-size: 20px; }
  .top { display: flex; align-items: center; gap: 10px; min-height: var(--header-height, 56px); padding: 0 12px 0 16px; box-sizing: border-box;
    background: var(--app-header-background-color, var(--primary-background-color)); color: var(--app-header-text-color, var(--primary-text-color));
    border-bottom: var(--app-header-border-bottom, 1px solid var(--divider-color)); }
  .top .logo { color: var(--primary-color); }
  .title { font-size: 20px; font-weight: 400; margin-right: auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .top > :not(.title) { flex-shrink: 0; }
  .tabs { display: flex; gap: 4px; background: var(--agenda-hover); padding: 4px; border-radius: 99px; }
  .tab { font: inherit; font-size: 14px; display: inline-flex; align-items: center; gap: 6px; border: none; background: transparent; color: inherit;
    padding: 6px 14px; border-radius: 99px; cursor: pointer; }
  .tab ha-icon { --mdc-icon-size: 18px; }
  .tab.on { background: var(--card-background-color); color: var(--primary-color); font-weight: 500; box-shadow: 0 1px 3px rgba(0,0,0,.15); }
  .main { flex: 1; min-height: 0; display: flex; }
  .scroller, .sheet { display: contents; }
  .pane { flex: 1; min-width: 0; display: flex; flex-direction: column; container: pane / inline-size; position: relative; isolation: isolate; }
  .fab { position: absolute; right: 24px; bottom: calc(24px + env(safe-area-inset-bottom, 0px)); z-index: 3; display: inline-flex; align-items: center; gap: 10px;
    height: 52px; padding: 0 24px 0 18px; border: none; border-radius: 99px; font: inherit; font-size: 15px; font-weight: 500; cursor: pointer;
    background: var(--primary-color); color: var(--text-primary-color, #fff);
    box-shadow: 0 3px 5px -1px rgba(0,0,0,.2), 0 6px 10px rgba(0,0,0,.14), 0 1px 18px rgba(0,0,0,.12); }
  .fab:hover { filter: brightness(1.08); }
  .fab:focus-visible { outline: 2px solid var(--primary-text-color); outline-offset: 3px; }
  .fab ha-icon { --mdc-icon-size: 24px; }
  .fab-on .card:not(.hs-card)::after { content: ""; display: block; height: 92px; }
  .side { flex: none; width: min(var(--side-w, 288px), calc(100% - 640px)); box-sizing: border-box; display: flex; flex-direction: column; gap: 2px; padding: 12px 8px;
    overflow-y: auto; border-right: 1px solid var(--divider-color); }
  .side-grip { flex: none; position: relative; z-index: 2; width: 10px; margin: 0 -7px 0 -3px; cursor: col-resize; touch-action: none; }
  .side-grip::after { content: ""; position: absolute; inset: 0 auto 0 2px; width: 2px; background: var(--primary-color); opacity: 0; transition: opacity .15s; }
  .side-grip:hover::after, .side-grip.on::after { opacity: 1; }
  @media (pointer: coarse) { .side-grip { width: 22px; margin: 0 -13px 0 -9px; } .side-grip::after { left: 8px; } }
  .sa { display: flex; align-items: center; gap: 2px; padding: 2px 4px 2px 0; border-radius: 10px; }
  .sa:hover { background: var(--agenda-hover); }
  .sa.all { margin-bottom: 4px; }
  .cb-btn { flex: none; width: 36px; height: 36px; display: grid; place-items: center; border: none; background: none; padding: 0; cursor: pointer; }
  .cb { width: 18px; height: 18px; box-sizing: border-box; border-radius: 4px; border: 2px solid var(--c); display: grid; place-items: center; color: var(--t); }
  .cb.on { background: var(--c); }
  .cb.some::after { content: ""; width: 8px; height: 2px; border-radius: 1px; background: var(--c); }
  .cb ha-icon { --mdc-icon-size: 14px; }
  .sa-kind { flex: none; width: 18px; display: flex; margin-right: 6px; --mdc-icon-size: 18px; color: var(--secondary-text-color); }
  .sa.off .sa-kind { opacity: .5; }
  .sa-name { flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: flex-start; gap: 1px; font: inherit; text-align: left;
    border: none; background: none; color: inherit; padding: 4px 0; cursor: pointer; }
  .sa-name b { font-weight: 500; font-size: 14.5px; max-width: 100%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .sa-name small { font-size: 12px; line-height: 1.35; color: var(--secondary-text-color); max-width: 100%; font-variant-numeric: tabular-nums; }
  .sa-name small:empty { display: none; }
  .sa.off .sa-name { opacity: .5; }
  .sa.paused small { color: var(--warning-color, #f57c00); }
  .sa-name small ha-icon { --mdc-icon-size: 13px; vertical-align: -2px; margin-right: 2px; }
  .sa .tgl { flex: none; }
  .sa .ic.sm { flex: none; width: 30px; height: 30px; opacity: 0; transition: opacity .15s; }
  .sa:hover .ic.sm, .sa .ic.sm:focus-visible, .sa .ic.sm.keep { opacity: .75; }
  /* hidden until hovered, the settings of an agenda went unnoticed */
  .sa .ic.sm.cog { opacity: .6; }
  .sa:hover .ic.sm.cog, .sa .ic.sm.cog:focus-visible { opacity: .75; }
  .sa .ic.sm ha-icon { --mdc-icon-size: 18px; }
  @media (hover: none) { .sa .ic.sm { opacity: .6; } }
  .tgl.sm span { width: 28px; height: 16px; }
  .tgl.sm span::after { width: 12px; height: 12px; }
  .tgl.sm input:checked + span::after { transform: translateX(12px); }
  .side-add { margin-top: 6px; display: flex; align-items: center; gap: 12px; font: inherit; font-size: 14px; font-weight: 500; padding: 9px 10px;
    border: none; border-radius: 10px; background: none; color: var(--primary-color); cursor: pointer; text-align: left; }
  .side-add:hover { background: var(--agenda-hover); }
  .side-h { display: flex; flex-direction: column; gap: 1px; margin: 16px 10px 4px; font-size: 12px; font-weight: 600; letter-spacing: .04em;
    text-transform: uppercase; color: var(--secondary-text-color); }
  .side-h small { font-size: 11.5px; font-weight: 400; letter-spacing: 0; text-transform: none; }
  .ag.xpick { --c: var(--primary-color); padding: 6px 11px; gap: 4px; }
  .ag.xpick ha-icon { --mdc-icon-size: 17px; opacity: .85; }
  .bar { display: flex; align-items: center; gap: 8px 6px; flex-wrap: wrap; padding: 12px 16px 6px; }
  /* chips, buttons and the agenda's switch share the lines; the navigation gets its own */
  .ags { display: contents; }
  .ag { font: inherit; font-size: 14px; display: inline-flex; align-items: center; gap: 7px; padding: 6px 13px; border-radius: 99px; cursor: pointer;
    border: 1px solid var(--divider-color); background: var(--card-background-color); color: var(--primary-text-color); transition: background .15s, border-color .15s; }
  .ag .dot { width: 10px; height: 10px; border-radius: 50%; background: var(--c); }
  .ag ha-icon { --mdc-icon-size: 15px; opacity: .7; }
  .ag:hover { border-color: var(--c, var(--primary-color)); }
  .ag.on { background: color-mix(in srgb, var(--c, var(--primary-color)) 18%, var(--card-background-color)); border-color: var(--c, var(--primary-color)); font-weight: 600; }
  .ag.paused { opacity: .6; }
  .adds { display: inline-flex; gap: 6px; margin-left: 6px; }
  .adds .btn { padding: 5px 14px; }
  .adds ha-icon { --mdc-icon-size: 18px; }
  .nav { display: flex; align-items: center; justify-content: center; gap: 4px; flex-basis: 100%; margin-top: 2px; }
  .nav-l { display: flex; align-items: center; gap: 4px; }
  .nav.wide { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 12px; margin: 0; }
  .nav.wide .range { font-size: 20px; font-weight: 400; margin: 0; text-align: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  @container pane (max-width: 900px) {
    .nav.wide .tab span { display: none; }
    .nav.wide .tab { padding: 6px 9px; }
    .nav.wide .range { font-size: 17px; }
  }
  .nav-r { display: flex; align-items: center; justify-content: flex-end; gap: 12px; }
  .range { margin-left: 8px; font-size: 16px; font-weight: 500; }
  .range::first-letter { text-transform: uppercase; }
  .acts { display: flex; align-items: center; gap: 8px; margin-left: auto; padding-left: 12px; }
  .status { display: flex; align-items: center; gap: 8px 18px; flex-wrap: wrap; padding: 2px 18px 10px; font-size: 13.5px; color: var(--secondary-text-color); }
  .status b { color: var(--primary-text-color); }
  .st-now, .st-next, .st-live, .st-off, .st-pre, .st-act { display: inline-flex; align-items: center; gap: 6px; }
  .st-pre ha-icon { --mdc-icon-size: 16px; }
  .st-off { color: var(--warning-color, #f57c00); }
  .st-off ha-icon, .st-act ha-icon { --mdc-icon-size: 16px; }
  .st-act { flex-wrap: wrap; }
  .st-act .btn { display: inline-flex; align-items: center; gap: 4px; font-size: 12.5px; }
  .st-chip { display: inline-block; padding: 1px 9px; border-radius: 99px; font-weight: 700; color: #1f1f1f;
    background: color-mix(in srgb, var(--c) 80%, transparent); }
  .st-live { font-variant-numeric: tabular-nums; }
  .st-live ha-icon { --mdc-icon-size: 16px; }
  .st-paused { display: inline-flex; align-items: center; gap: 4px; color: var(--warning-color, #f57c00); font-weight: 500; }
  .st-paused ha-icon { --mdc-icon-size: 16px; }
  .content { flex: 1; min-height: 0; display: flex; flex-direction: column; padding: 0 16px 16px; position: relative; z-index: 0; isolation: isolate; }
  .card { flex: 1; min-height: 0; overflow: auto; background: var(--card-background-color); border-radius: var(--ha-card-border-radius, 12px);
    border: var(--ha-card-border-width, 1px) solid var(--ha-card-border-color, var(--divider-color)); box-shadow: var(--ha-card-box-shadow, none); }
  .hs-card { flex: none; padding: 12px 16px 16px; }
  .ls-card { padding: 4px 12px; }
  .loading, .empty { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; padding: 48px 16px; text-align: center; color: var(--secondary-text-color); }
  .empty ha-icon { --mdc-icon-size: 56px; color: var(--primary-color); opacity: .8; }
  .empty h3 { margin: 8px 0 0; color: var(--primary-text-color); font-weight: 500; }
  .empty p { margin: 0 0 12px; }
  .loading ha-icon { animation: spin 1s linear infinite; --mdc-icon-size: 32px; }
  @keyframes spin { to { transform: rotate(360deg); } }
  .btn { font: inherit; font-weight: 500; font-size: 14px; display: inline-flex; align-items: center; gap: 6px; border-radius: 99px; padding: 7px 16px; cursor: pointer;
    border: 1px solid var(--divider-color); background: var(--card-background-color); color: var(--primary-text-color); }
  .btn.sm { padding: 5px 12px; }
  .btn.primary { background: var(--primary-color); border-color: var(--primary-color); color: var(--text-primary-color, #fff); }
  .btn.primary ha-icon { --mdc-icon-size: 18px; }
  .btn.tonal { color: var(--primary-color); border-color: color-mix(in srgb, var(--primary-color) 55%, transparent);
    background: color-mix(in srgb, var(--primary-color) 12%, var(--card-background-color)); }
  .btn:hover { filter: brightness(1.05); }
  .ic { border: none; background: none; color: inherit; cursor: pointer; border-radius: 50%; width: 36px; height: 36px; display: inline-grid; place-items: center; }
  .ic:hover { background: var(--agenda-hover); }
  [data-absence].on { color: var(--warning-color, #f57c00); }
  .away { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin: 4px 16px 8px; padding: 8px 14px; border-radius: 12px;
    background: color-mix(in srgb, var(--warning-color, #f57c00) 14%, var(--card-background-color));
    border: 1px solid color-mix(in srgb, var(--warning-color, #f57c00) 45%, transparent); font-size: 14px; font-weight: 500; }
  .away ha-icon { color: var(--warning-color, #f57c00); }
  .away span { margin-right: auto; }
  .tgl { display: inline-flex; align-items: center; gap: 8px; cursor: pointer; font-size: 14px; }
  .tgl input { display: none; }
  .tgl span { width: 36px; height: 20px; border-radius: 99px; background: var(--divider-color); position: relative; transition: background .15s; }
  .tgl span::after { content: ""; position: absolute; top: 2px; left: 2px; width: 16px; height: 16px; border-radius: 50%; background: #fff; transition: transform .15s; box-shadow: 0 1px 2px rgba(0,0,0,.3); }
  .tgl input:checked + span { background: var(--primary-color); }
  .tgl input:checked + span::after { transform: translateX(16px); }
  .tgl:has(input:disabled) { cursor: default; opacity: .5; }
  @media (max-width: 700px) {
    .tab span { display: none; }
    .tab { padding: 6px 8px; }
    .top { gap: 6px; padding: 0 6px 0 8px; }
    .top .ic { width: 32px; height: 32px; }
    .title { font-size: 18px; }
    .bar { padding: 10px 12px 4px; }
    .content { padding: 0 8px 8px; }
    .hs { --name-w: 78px; }
    .hs-name small { display: none; }
    .hs-name b { font-size: 14px; }
    .hs-ticks span:nth-child(even) { display: none; }
  }
  @media (max-width: 700px) {
    .fab { right: 16px; bottom: calc(16px + env(safe-area-inset-bottom, 0px)); width: 56px; height: 56px; padding: 0; justify-content: center; }
    .fab span { display: none; }
    .ags { display: flex; align-items: center; gap: 6px; flex: none; box-sizing: border-box; width: calc(100% + 24px); margin: 0 -12px; padding: 0 12px;
      overflow-x: auto; scrollbar-width: none; }
    .ags::-webkit-scrollbar { display: none; }
    .ags .ag { flex: none; white-space: nowrap; }
    .adds { margin-left: 0; }
  }
  /* no room for a grid scrolling under a fixed bar: one scroller for it all, both ways, so that the
     days and the hours can stick to its edges */
  @media (max-width: 700px), (max-height: 500px) {
    .scroller { display: block; flex: 1; min-height: 0; overflow: auto; container-type: inline-size; }
    .sheet { display: flex; flex-direction: column; min-height: 100%; }
    .sheet:has(.wk-card) { min-width: 610px; }
    .sheet:has(.mo-card) { min-width: 578px; }
    .bar, .status { position: sticky; left: 0; width: 100cqw; box-sizing: border-box; }
    .away { position: sticky; left: 16px; width: calc(100cqw - 32px); box-sizing: border-box; }
    .content, .card { flex: 1 0 auto; }
    .hs-card { flex: none; }
    .card { overflow: visible; overflow: clip; }
  }
  @media (max-width: 400px) {
    .top .logo { display: none; }
    .range { font-size: 14.5px; margin-left: 4px; }
  }
`;
