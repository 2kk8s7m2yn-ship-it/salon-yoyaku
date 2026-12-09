export const CSS = `
:root{color-scheme:light dark;--bg:light-dark(#ffffff,#16130f);--ink:light-dark(#1d1a16,#f1ece4);--mut:light-dark(#6b645a,#a8a093);--line:light-dark(#e4ded3,#38322a);--paper:light-dark(#f6f2ea,#211d18);--red:light-dark(#c8371e,#ff7a5c);--redbg:light-dark(#fbe9e4,#3a1f18)}
*{box-sizing:border-box;min-width:0}
html,body{margin:0}
body{background:var(--bg);color:var(--ink);font:16px/1.6 "Zen Kaku Gothic New","Hiragino Sans","Noto Sans JP",sans-serif;overflow-x:clip}
button,input,select,textarea{font:inherit;color:inherit}
a{color:inherit}
header{display:flex;flex-wrap:wrap;align-items:center;gap:12px 24px;padding:14px max(5vw,16px);border-bottom:1px solid var(--line)}
.logo{display:flex;align-items:center;gap:10px;font-weight:700;font-size:19px;margin-right:auto;text-decoration:none}
.han{display:inline-grid;place-items:center;width:34px;height:34px;border:2.5px solid var(--red);border-radius:8px;color:var(--red);font-size:15px;transform:rotate(-6deg);flex:none}
nav{display:flex;flex-wrap:wrap;gap:4px;align-items:center}
nav a,nav button{padding:10px 14px;border-radius:999px;color:var(--mut);text-decoration:none;font-weight:500;min-height:44px;display:inline-flex;align-items:center;border:0;background:none;cursor:pointer}
nav a.on{background:var(--ink);color:var(--bg)}
nav form{margin:0}
:focus-visible{outline:3px solid var(--red);outline-offset:2px}
main{max-width:1240px;margin:0 auto;padding:24px max(5vw,16px) 56px}
main.narrow{max-width:520px}
h1{font-size:clamp(28px,4vw,40px);line-height:1.1;letter-spacing:-.02em;margin:0 0 8px;text-wrap:balance}
h2{font-size:20px;margin:0 0 12px}
h3{font-size:17px;margin:0 0 8px}
p{margin:0 0 12px}
.note{color:var(--mut);font-size:14px}
.flash{background:var(--paper);border-left:4px solid var(--ink);padding:10px 14px;border-radius:8px;margin:0 0 16px;display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center}
.flash.err{border-color:var(--red);background:var(--redbg)}
.flash form{margin:0}
.flash button{border:0;background:none;text-decoration:underline;font-weight:700;cursor:pointer;min-height:36px}
.days{display:flex;gap:6px;overflow-x:auto;padding:12px 0 4px}
.day{flex:none;width:76px;padding:8px 4px;border:1px solid var(--line);border-radius:12px;background:var(--bg);text-align:center;text-decoration:none;display:block}
.day b{display:block;font-size:22px;line-height:1.2}
.day small{display:block;font-size:13px;color:var(--mut)}
.day.on{background:var(--ink);color:var(--bg);border-color:var(--ink)}
.day.on small{color:inherit}
.day.off{opacity:.45;pointer-events:none}
.sum{display:flex;flex-wrap:wrap;gap:8px 32px;margin:16px 0 8px}
.sum div{font-size:14px;color:var(--mut)}
.sum b{display:block;font-size:26px;color:var(--ink);white-space:nowrap}
.grid{display:grid;grid-template-columns:minmax(0,1.45fr) minmax(0,1fr);gap:28px;align-items:start}
.book{border-top:2px solid var(--ink)}
.row{display:grid;grid-template-columns:76px minmax(0,1fr) auto;gap:14px;align-items:center;padding:12px 4px;border-bottom:1px solid var(--line);text-decoration:none}
a.row:hover{background:var(--paper)}
a.row.sel{background:var(--paper);box-shadow:inset 4px 0 0 var(--red)}
.t{font-size:22px;font-weight:700;white-space:nowrap;font-variant-numeric:tabular-nums}
.who b{font-size:17px}
.who span{display:block;font-size:14px;color:var(--mut)}
.row.gap{padding-block:8px}
.row.gap .t{font-size:15px;color:var(--mut);font-weight:500}
.row.gap .who{color:var(--mut);font-size:14px;border-left:2px dashed var(--line);padding-left:12px}
.row.done{opacity:.55}
.tag{font-size:13px;padding:2px 8px;border-radius:6px;border:1.5px solid var(--red);color:var(--red);white-space:nowrap}
.tag.g{border-color:var(--line);color:var(--mut)}
.closed{padding:48px 0;text-align:center;color:var(--mut)}
.panel{background:var(--paper);border-radius:16px;padding:20px}
@media(min-width:900px){.grid .panel{position:sticky;top:16px}}
dl.kv{display:grid;grid-template-columns:max-content minmax(0,1fr);gap:6px 16px;margin:12px 0}
dl.kv dt{color:var(--mut);font-size:14px}
dl.kv dd{margin:0}
.hist{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 12px;padding:0;list-style:none}
.hist li{font-size:13px;padding:2px 8px;background:var(--bg);border-radius:6px}
label{display:block;font-size:14px;color:var(--mut);margin:12px 0 4px}
label.chk{display:flex;gap:8px;align-items:center;color:var(--ink);font-size:16px;min-height:44px;margin:0}
label.chk input{width:22px;height:22px;min-height:0}
input,select,textarea{width:100%;font-size:16px;padding:10px 12px;min-height:44px;border:1px solid var(--line);border-radius:10px;background:var(--bg)}
textarea{min-height:80px;resize:vertical}
.btns{display:flex;flex-wrap:wrap;gap:8px;margin-top:16px}
.btns form{margin:0}
.btn{min-height:44px;padding:10px 18px;border-radius:10px;border:1px solid var(--ink);background:var(--ink);color:var(--bg);font-weight:700;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;justify-content:center}
.btn.o{background:transparent;color:var(--ink);border-color:var(--line)}
.btn.r{background:var(--red);border-color:var(--red);color:#fff}
.btn.w{width:100%}
.btn:disabled{opacity:.4;cursor:default}
.hp{position:absolute;left:-9999px}
.cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:16px;margin-top:20px}
.card{background:var(--paper);border-radius:16px;padding:18px;display:flex;flex-direction:column}
.card h3{display:flex;justify-content:space-between;gap:8px;align-items:center}
.msg{white-space:pre-wrap;background:var(--bg);border-radius:10px;padding:12px;font-size:14px;margin:8px 0 12px;flex:1}
.set{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr));gap:24px;align-items:start}
.two{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 12px}
.wk{display:flex;flex-wrap:wrap;gap:4px 14px}
.mrow{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr) minmax(0,1fr) auto auto;gap:8px;align-items:center;padding:8px 0;border-bottom:1px solid var(--line)}
.mhead{border:0;padding:0;font-size:13px}
.mrow input{min-height:40px;padding:8px 10px}
.mrow .btn{min-height:40px;padding:8px 12px}
code{background:var(--bg);padding:2px 8px;border-radius:6px;overflow-wrap:anywhere}
/* お客さま向け */
.pub{max-width:480px;margin:0 auto;min-height:100%;display:flex;flex-direction:column}
.pub-top{background:var(--red);color:#fff;padding:24px 20px 18px}
.pub-top b{font-size:21px;display:block}
.pub-top small{opacity:.9}
.steps{display:flex;gap:4px;padding:12px 20px 0}
.steps i{flex:1;height:4px;border-radius:2px;background:var(--line)}
.steps i.on{background:var(--red)}
.pub-body{padding:16px 20px 40px;flex:1}
.opt{display:flex;justify-content:space-between;gap:12px;padding:14px 12px;margin-bottom:8px;border:1px solid var(--line);border-radius:12px;text-decoration:none}
.opt span{color:var(--mut);font-size:14px;white-space:nowrap}
.opt:hover{border-color:var(--red)}
.slots{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-top:12px}
.slot{min-height:44px;border:1px solid var(--line);border-radius:10px;font-weight:700;display:grid;place-items:center;text-decoration:none;font-variant-numeric:tabular-nums}
.slot:hover{border-color:var(--red);color:var(--red)}
.back{display:inline-block;color:var(--mut);padding:8px 0;min-height:44px;text-decoration:none}
.lp{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);gap:40px;align-items:center;padding-block:32px}
.lp h1{font-size:clamp(32px,5vw,52px)}
.lp ul{padding-left:1.2em}
.lp li{margin-bottom:8px}
@media(max-width:860px){.grid,.lp{grid-template-columns:minmax(0,1fr)}}
@media(max-width:600px){nav a,nav button{padding:8px 10px;font-size:15px}.row{grid-template-columns:58px minmax(0,1fr);gap:10px}.row .tag{grid-column:2;justify-self:start}.t{font-size:19px}.sum b{font-size:22px}.mrow{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.mrow>:first-child{grid-column:1/-1}.mhead{display:none}}
`;
