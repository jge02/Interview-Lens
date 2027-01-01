export const overlayStyle=`
:root{--accent:#6de0c5;--control-radius:8px;--font-ui:"Segoe UI","Microsoft YaHei UI","Microsoft YaHei",sans-serif}
button:focus-visible,select:focus-visible,summary:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}
*{box-sizing:border-box;scrollbar-width:thin;scrollbar-color:#48576b transparent}
body{margin:0;background:#141b26;color:#eff4fb;font:14px/1.55 var(--font-ui);color-scheme:dark}
main{height:100dvh;display:flex;flex-direction:column;overflow:hidden;border:1px solid #445063;border-radius:9px;background:linear-gradient(117deg,#1d2837,#141b26 78%)}
header,nav,button,.heading,footer,form,label{display:flex;align-items:center;gap:7px}
header{height:37px;padding:0 8px 0 16px;color:#c0cede;app-region:drag;-webkit-app-region:drag;font-size:12px;flex:none}
button,input{font:inherit;color:inherit;app-region:no-drag;-webkit-app-region:no-drag}
button{min-height:24px;justify-content:center;border:0;border-radius:var(--control-radius);padding:5px 8px;background:transparent;cursor:pointer;font-size:13px;line-height:1.5}
button:hover:not(:disabled),button[aria-expanded=true],button[aria-pressed=true]{background:#ffffff14;color:white}
button:disabled{cursor:default}
svg{width:15px;height:15px;flex:none}
header i{width:7px;height:7px;border-radius:50%;background:#90a3bb}
header i.on{background:#53e3bc;box-shadow:0 0 0 4px #53e3bc16}
time{font:12px Consolas,monospace;color:#9cacbf}
.drag{flex:1;text-align:center;color:#a6b6cb;letter-spacing:.5px}
header button{padding:4px 6px;font-size:12px;gap:5px}
header button:last-child:hover{background:#ac3949}
nav{background:#ffffff06;border-block:1px solid #ffffff14;gap:3px;padding:6px 10px;flex:none}
.current{flex:1;min-width:0;justify-content:flex-start;text-align:left;font-size:16px;font-weight:600;gap:11px}
.current span{flex:1;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
em{font:600 13px Consolas,monospace;color:#79eed3;background:#1f504e;padding:4px 8px;border-radius:5px}
nav>button:not(.current){background:#ffffff0b;padding:7px}
.panes{display:grid;grid-template-columns:1fr 1fr;flex:1;min-height:0;grid-template-rows:100%}
section{display:flex;flex-direction:column;min-width:0;gap:8px;padding:12px 16px}
.left{border-right:1px solid #ffffff1a}
.right{background:#07131e29}
.heading{height:24px;color:#afc7e8;font-size:13px;font-weight:600;flex:none}
.left .heading{gap:4px;white-space:nowrap}
.left .heading .speechView{font-family:inherit;font-size:12px;border:0;border-radius:5px;background:#29394c;color:#ddedff;padding:3px;cursor:pointer}
.left .heading button{min-width:0;overflow:hidden}
@media(max-width:610px){.left .heading svg{display:none}.left .heading button{padding:2px}}
.right .heading{color:#70e1c6}
.heading button{margin-left:auto;color:#c2d3e8;font-weight:400;font-size:12px;padding:3px 6px;background:#ffffff0d}
.result,.transcript{flex:1;overflow:auto;min-height:0;overflow-wrap:anywhere;white-space:pre-wrap}
.result{font-size:16px;line-height:1.7}
small,.partial{font-size:13px;color:#abbacd;font-weight:400}
.turn{display:block;width:100%;text-align:left;font-size:14px;padding:4px 5px;line-height:1.65;margin-bottom:5px;white-space:pre-wrap;overflow-wrap:anywhere}
.turn strong{color:#78deca;font-size:12px;margin-right:9px}
.turn strong[data-self=true]{color:#a2bfe9}
.turn span{display:block}
.turn[aria-pressed=true]{box-shadow:inset 2px 0 #68dec4}
footer button{padding:7px 10px;background:#ffffff10;flex:1;color:#d9e6f6;white-space:nowrap}
footer button.primary{background:var(--accent);color:#062e2a;font-weight:600}
footer button.primary:hover:not(:disabled){background:#97f4dc;color:#073932}
footer button:disabled,form button:disabled{opacity:.48}
form{padding:2px 4px 2px 10px;border:1px solid #53657d;border-radius:8px;background:#101925}
form input{flex:1;min-width:0;border:0;outline:0;background:transparent}
form:focus-within{border-color:var(--accent)}
form button{color:var(--accent)}
.backdrop{position:fixed;inset:0;background:#0004;z-index:2}
.backdrop:hover:not(:disabled){background:#0004}
aside{position:absolute;z-index:3;top:38px;right:10px;max-height:calc(100vh - 48px);overflow:auto;padding:10px;background:#202e40;border:1px solid #526279;border-radius:10px;box-shadow:0 10px 30px #0006}
.settings{width:min(300px,95vw);font-size:13px}
label{margin-bottom:7px}input{accent-color:#58d8b9}
.outline{left:10px}
.outline button{width:100%;text-align:left;justify-content:flex-start;line-height:1.6;padding:8px}
[role=alert]{padding:1px 14px;color:#ffc98d;white-space:nowrap;text-overflow:ellipsis;overflow:hidden;font-size:12px;flex:none}
@media(max-width:570px){section{padding:8px 10px;gap:5px}.drag{font-size:0}.current,.result{font-size:14px}}
.axisBar{height:30px;flex:none;display:flex;border-top:1px solid #ffffff20;background:#101925}
.axisBar button{flex:1;color:#bfd0e4;font-size:12px;padding:2px 0;gap:6px}
.axisBar b,.axisTag{color:#77e0cc}
.axisBar svg{width:12px;transform:rotate(180deg)}
.axisBar:has([aria-expanded=true]){z-index:4}
.axisMenu{top:auto;bottom:34px;width:min(270px,94vw);padding:8px;max-height:calc(100dvh - 76px)}
.axisMenu.pos0{left:6px}.axisMenu.pos1{left:50%;transform:translateX(-50%)}
.axisMenu small{display:block;padding:2px 7px 6px}
.axisMenu button{width:100%;justify-content:flex-start;text-align:left;overflow-wrap:anywhere}
.axisMenu span{margin-left:auto;font-size:12px;flex:none;color:#b3c1d3}
.axisMenu i{width:7px;height:7px;flex:none;background:#96a7bc;border-radius:50%}
.axisMenu [data-level="1"] i{background:#f8c76e}
.axisMenu [data-level="2"] i{background:#67dfbe}
.axisTag{display:block;margin-bottom:3px;font-size:12px}

.axisBar .refreshCoverage{flex:0 0 38px;color:#77e0cc}
.axisBar .refreshCoverage svg{width:15px;height:15px;transform:none}
.refreshCoverage[aria-busy=true] svg{animation:coverageSpin 1s linear infinite}
@keyframes coverageSpin{to{transform:rotate(360deg)}}
.coverageNotice{position:absolute;bottom:36px;right:10px;background:#17443f;color:#ecfff8;border-radius:var(--control-radius);padding:5px 10px;z-index:6;pointer-events:none;font-size:12px}
`
