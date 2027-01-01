// The styles of the dialogs, for the panel and the card.

const V = new URL(import.meta.url).search;
const { PREHEAT_STYLES } = await import(`./agenda-preheat.js${V}`);

export const DIALOG_STYLES = `
  .dlg-back { position: fixed; inset: 0; z-index: 4; background: rgba(0,0,0,0); display: flex; align-items: center; justify-content: center;
    transition: background .18s; padding: 16px; box-sizing: border-box; }
  .dlg-back.in { background: rgba(0,0,0,.45); }
  .dlg { background: var(--card-background-color); color: var(--primary-text-color); border-radius: 18px; width: min(460px, 100%);
    max-height: calc(100vh - 32px); display: flex; flex-direction: column; box-shadow: 0 18px 50px rgba(0,0,0,.35);
    transform: translateY(12px) scale(.98); opacity: 0; transition: transform .18s, opacity .18s; }
  .dlg.wide { width: min(640px, 100%); }
  .dlg-back.in .dlg { transform: none; opacity: 1; }
  .dlg-head { display: flex; align-items: center; gap: 12px; padding: 18px 16px 8px 24px; }
  .dlg-head h2 { margin: 0; font-size: 20px; font-weight: 500; flex: 1; }
  .dlg-agenda { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 99px; background: var(--agenda-hover); font-size: 13px; }
  .dlg-body { padding: 8px 24px 16px; overflow-y: auto; display: flex; flex-direction: column; gap: 16px; }
  .dlg-foot { display: flex; align-items: center; gap: 8px; padding: 12px 16px 16px 24px; border-top: 1px solid var(--divider-color); flex-wrap: wrap; }
  .dlg-error { margin: 0 24px 16px; padding: 10px 12px; border-radius: 10px; background: color-mix(in srgb, var(--error-color, #db4437) 14%, transparent); color: var(--error-color, #db4437); font-size: 13px; }
  .dlg-text { margin: 0; line-height: 1.5; white-space: pre-line; overflow-wrap: anywhere; }
  .xcal-list { display: flex; flex-direction: column; gap: 14px; margin-top: 14px; }
  .xcal-row .dot { margin-left: 4px; }
  .grow { flex: 1; }
  .foot-end { display: flex; gap: 8px; margin-left: auto; }
  .shared-f, [data-sec="absence"] { display: flex; flex-direction: column; gap: 12px; }
  .fld { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
  .fld > span { font-size: 12px; font-weight: 600; letter-spacing: .03em; text-transform: uppercase; color: var(--secondary-text-color); }
  .fld > span em { text-transform: none; font-weight: 400; font-style: normal; color: var(--primary-color); }
  .fld.sm { flex: 1; min-width: 120px; }
  .row { display: flex; gap: 10px; flex-wrap: wrap; align-items: flex-end; }
  .inp { font: inherit; color: var(--primary-text-color); background: var(--agenda-input); border: 1px solid var(--divider-color);
    border-radius: 10px; padding: 9px 11px; box-sizing: border-box; width: 100%; outline: none; color-scheme: light dark; }
  .inp:focus { border-color: var(--primary-color); box-shadow: 0 0 0 3px color-mix(in srgb, var(--primary-color) 20%, transparent); }
  .inp.num { width: 64px; display: inline-block; text-align: center; }
  .inp.code { font-family: var(--code-font-family, monospace); font-size: 12px; }
  .inp.bad { border-color: var(--error-color, #db4437); }
  select.inp { width: auto; min-width: 160px; }
  .inline { display: inline-flex; align-items: center; gap: 8px; color: var(--secondary-text-color); }
  .hint { margin: 0; font-size: 12.5px; color: var(--secondary-text-color); }
  .row.tight { gap: 6px; flex-wrap: nowrap; align-items: center; }
  .row.bounds { align-items: flex-start; }
  .row.pairs > .fld.sm { min-width: 200px; }
  .row.pairs select.inp { width: 100%; min-width: 0; }
  .clearable { display: flex; align-items: center; gap: 2px; }
  .clearable .inp { flex: 1; min-width: 0; }
  .clearable .ic { flex: none; }
  .fld.date { flex: 0 1 220px; }
  .fld.bound { min-width: 230px; }
  .pill .pill-text { width: 92px; padding: 2px 8px; font-size: 12.5px; margin: 0 2px 0 6px; height: auto; }
  .sunlim { display: flex; flex-wrap: wrap; gap: 6px 10px; margin-top: 4px; }
  .sunlim label { display: flex; flex-direction: column; gap: 2px; font-size: 12px; color: var(--secondary-text-color); }
  .sunlim .inp { width: 112px; }
  .fld.bound select.inp { flex: 1 1 auto; min-width: 0; }
  .fld.bound input.inp { flex: 0 0 auto; width: auto; }
  .fld.bound input.time-text { width: 6.5em; text-align: center; font-variant-numeric: tabular-nums; }
  .fld.bound .inp.num { width: 72px; }
  .cond { margin: 8px 0; }
  .cond .grow { flex: 1; min-width: 0; }
  .cond select.inp, .cond input.inp:not(.grow) { width: auto; max-width: 150px; }
  h4 { margin: 10px 0 4px; font-size: 13px; font-weight: 600; }
  .chips { display: flex; flex-wrap: wrap; gap: 8px; }
  .chip { font: inherit; display: inline-flex; align-items: center; gap: 4px; border: 2px solid transparent; border-radius: 99px; padding: 6px 14px;
    cursor: pointer; font-weight: 600; font-size: 13.5px; background: color-mix(in srgb, var(--c) 16%, var(--card-background-color));
    color: color-mix(in srgb, var(--primary-text-color) 72%, transparent); transition: transform .1s, background .15s; }
  .chip:hover { transform: translateY(-1px); background: color-mix(in srgb, var(--c) 30%, var(--card-background-color)); }
  .chip.on { background: var(--c); color: var(--t); border-color: var(--primary-text-color); padding-left: 10px;
    box-shadow: 0 0 0 2px var(--card-background-color), 0 2px 10px color-mix(in srgb, var(--c) 55%, transparent); }
  .chip ha-icon { --mdc-icon-size: 16px; }
  .chip:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 3px; }
  .temp { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 10px 14px; margin-top: 12px; }
  .temp-val { text-align: center; font-size: 44px; font-weight: 300; font-variant-numeric: tabular-nums; color: color-mix(in srgb, var(--c) 70%, var(--primary-text-color)); }
  .temp-val small { font-size: 18px; margin-left: 2px; }
  .temp-range { grid-column: 1 / -1; width: 100%; accent-color: var(--primary-color); }
  .srow { display: flex; flex-direction: column; gap: 6px; margin-top: 12px; }
  .srow > span { font-size: 12.5px; color: var(--secondary-text-color); }
  .srow .chips { gap: 6px; }
  .srow .chip { padding: 4px 11px; font-size: 12.5px; }
  .srow .chip.on { padding-left: 8px; }
  .ic { border: none; background: none; color: inherit; cursor: pointer; border-radius: 50%; width: 36px; height: 36px; display: inline-grid; place-items: center; }
  .ic:hover { background: var(--agenda-hover); }
  .ic.big { width: 48px; height: 48px; background: var(--agenda-hover); }
  .btn { font: inherit; font-weight: 500; border-radius: 99px; padding: 8px 18px; cursor: pointer; border: 1px solid var(--divider-color);
    background: transparent; color: var(--primary-text-color); }
  .btn:hover { background: var(--agenda-hover); }
  .btn.primary { background: var(--primary-color); border-color: var(--primary-color); color: var(--text-primary-color, #fff); }
  .btn.primary:hover { filter: brightness(1.08); }
  .btn.danger { color: var(--error-color, #db4437); }
  .btn.danger:not(.flat) { background: var(--error-color, #db4437); border-color: var(--error-color, #db4437); color: #fff; }
  .btn.flat { border-color: transparent; }
  .btn:disabled { opacity: .5; cursor: default; }
  .scope { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; padding: 10px 12px; border-radius: 12px; background: var(--agenda-hover); font-size: 13.5px; }
  .seg-btn { display: inline-flex; border: 1px solid var(--divider-color); border-radius: 99px; overflow: hidden; }
  .seg-btn button { font: inherit; font-size: 13px; border: none; background: transparent; color: var(--primary-text-color); padding: 6px 12px; cursor: pointer; }
  .seg-btn button.on { background: var(--primary-color); color: var(--text-primary-color, #fff); }
  .days { display: flex; gap: 6px; margin-top: 4px; }
  .day { font: inherit; font-weight: 600; width: 38px; height: 38px; border-radius: 50%; border: 1px solid var(--divider-color); background: transparent; color: var(--primary-text-color); cursor: pointer; }
  .day.on { background: var(--primary-color); border-color: var(--primary-color); color: var(--text-primary-color, #fff); }
  details.more { border: 1px solid var(--divider-color); border-radius: 12px; padding: 0 14px; }
  details.more[open] { padding-bottom: 14px; }
  details.more summary { cursor: pointer; padding: 12px 0; font-weight: 500; }
  details.more summary span { color: var(--secondary-text-color); font-weight: 400; }
  details.more > div, details.more > p { margin-bottom: 8px; }
  .pills { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
  .calside { display: flex; flex-direction: column; gap: 6px; align-items: flex-start; margin-top: 4px; }
  .calside .sub { font-size: 13px; }
  .pill { display: inline-flex; align-items: center; gap: 4px; padding: 4px 4px 4px 10px; border-radius: 99px; background: var(--agenda-hover); font-size: 13px; }
  .pill button { border: none; background: none; color: inherit; cursor: pointer; font-size: 15px; padding: 0 6px; }
  .add { display: inline-flex; gap: 4px; align-items: center; }
  .add .inp { width: auto; padding: 5px 8px; }
  .look { display: flex; flex-direction: column; gap: 12px; }
  .swatches { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  .swatch { width: 28px; height: 28px; border-radius: 50%; border: 2px solid transparent; background: var(--c); cursor: pointer; padding: 0; }
  .swatch.on { border-color: var(--primary-text-color); box-shadow: 0 0 0 2px var(--card-background-color) inset; }
  .swatch.auto { width: auto; padding: 0 10px; background: var(--agenda-hover); color: var(--primary-text-color); font: inherit; font-size: 12px; border-radius: 99px; }
  .swatch-input { width: 32px; height: 32px; border: none; background: none; padding: 0; cursor: pointer; }
  .swatches input.inp { flex: 1 1 0; width: auto; min-width: 0; }
  .icon-preview { flex: none; --mdc-icon-size: 22px; color: var(--secondary-text-color); }
  .tgl { display: inline-flex; align-items: center; gap: 10px; cursor: pointer; font-size: 14px; }
  .tgl input { display: none; }
  .tgl span { width: 36px; height: 20px; border-radius: 99px; background: var(--divider-color); position: relative; transition: background .15s; flex: none; }
  .tgl span::after { content: ""; position: absolute; top: 2px; left: 2px; width: 16px; height: 16px; border-radius: 50%; background: #fff; transition: transform .15s; box-shadow: 0 1px 2px rgba(0,0,0,.3); }
  .tgl input:checked + span { background: var(--primary-color); }
  .tgl input:checked + span::after { transform: translateX(16px); }
  .clim { display: flex; flex-direction: column; max-height: 240px; overflow-y: auto; border: 1px solid var(--divider-color); border-radius: 10px; }
  .clim-row { display: grid; grid-template-columns: auto 1fr auto; gap: 10px; align-items: center; padding: 8px 12px; cursor: pointer; border-bottom: 1px solid var(--divider-color); }
  .clim-row:last-child { border-bottom: none; }
  .clim-row span { display: flex; flex-direction: column; min-width: 0; }
  .clim-row small { color: var(--secondary-text-color); font-size: 11.5px; }
  .clim-row em { font-style: normal; color: var(--secondary-text-color); font-variant-numeric: tabular-nums; }
  .clim-row input { accent-color: var(--primary-color); width: 18px; height: 18px; }
  .clim-row em { white-space: nowrap; }
  .clim-row em.missing { color: var(--error-color); }
  .clim-empty { padding: 12px; color: var(--secondary-text-color); font-size: 13px; }
  .kinds { display: flex; flex-wrap: wrap; gap: 8px; }
  .kind { font: inherit; font-size: 13.5px; display: inline-flex; align-items: center; gap: 6px; padding: 7px 12px; border-radius: 10px; cursor: pointer;
    border: 1px solid var(--divider-color); background: transparent; color: var(--primary-text-color); }
  .kind ha-icon { --mdc-icon-size: 18px; color: var(--secondary-text-color); }
  .kind.on { border-color: var(--primary-color); background: color-mix(in srgb, var(--primary-color) 14%, transparent); font-weight: 600; }
  .kind.on ha-icon { color: var(--primary-color); }
  .hint b { font-weight: 600; color: var(--warning-color, #f57c00); }
  ${PREHEAT_STYLES}
  .dlg-body > section:empty { display: none; }
  [hidden] { display: none !important; }
  @media (max-width: 600px) {
    .dlg-back { padding: 0; align-items: flex-end; }
    .dlg, .dlg.wide { width: 100%; border-radius: 18px 18px 0 0; max-height: 92vh; }
    /* a condition on two lines: the entity, then how it compares */
    .row.tight.cond { flex-wrap: wrap; }
    .cond .grow { flex: 1 1 100%; }
    .cond select.inp { min-width: 0; }
    .cond input.inp:not(.grow) { flex: 1; min-width: 0; max-width: none; }
  }
`;
