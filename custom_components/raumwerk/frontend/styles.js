// Farbe bedeutet hier immer etwas: Bernstein = Licht, Blau = eingeschaltet oder wählbar,
// Rot und Orange = Achtung. Die Auswahl selbst ist schlicht dunkel auf hell (nachts umgekehrt).
// Solar, Speicher und Netz sind auf Farbfehlsichtigkeit geprüft, je eigene Stufe für hell und dunkel.
export const CSS = `
:host{--bg:#eceff2;--card:#fff;--soft:#f3f5f7;--line:#dce1e7;--ink:#12161b;--mute:#59636f;--acc:#12161b;--acc-ink:#fff;--pet:#2358d8;--pet-ink:#fff;--on:#2f68ea;--amber:#ffbe3d;--glow:#fff3d6;--glow2:#ffe0a0;--amber-ink:#3d2a00;--bad:#c4281c;--warn:#a04a00;
--solar:#c98500;--battery:#0f9d76;--grid:#4a63d9;--k-temp:#b8467f;--k-hum:#0f7f9c;--good:#0b7557;--sh:0 1px 2px rgb(18 22 27/.04),0 10px 28px -16px rgb(18 22 27/.18);
--sab:var(--safe-area-inset-bottom,env(safe-area-inset-bottom,0px));
display:block;box-sizing:border-box;height:100vh;height:100dvh;margin:calc(-1*var(--pt,0px)) 0 calc(-1*var(--pb,0px));padding-top:var(--pt,0px);background:var(--bg);color:var(--ink);font:16px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI Variable Text","Segoe UI",Roboto,system-ui,sans-serif;container-type:inline-size;-webkit-tap-highlight-color:transparent;-webkit-font-smoothing:antialiased}
:host(.dark){--bg:#0b0d10;--card:#17191d;--soft:#202329;--line:#2d3138;--ink:#eff1f4;--mute:#a0a8b3;--acc:#eff1f4;--acc-ink:#12161b;--pet:#90b1ff;--pet-ink:#0c1a3d;--on:#4a78ee;--glow:#2b2413;--glow2:#4a3812;--bad:#ff8d82;--warn:#ffb45e;
--solar:#c98d10;--battery:#15a080;--grid:#6684ee;--k-temp:#e07fb0;--k-hum:#45aecb;--good:#4cc79f;--sh:none;color-scheme:dark}
*{box-sizing:border-box}#app{height:100%}i{font-style:normal}
button,input,select{font:inherit;color:inherit}button{background:none;border:0;padding:0;cursor:pointer;text-align:left}button:disabled{opacity:.45;cursor:default}
:focus-visible{outline:3px solid var(--pet);outline-offset:2px}.dialog:focus{outline:none}
h1,h2,h3,p,ul{margin:0;padding:0}ul{list-style:none}
h1{font-size:34px;line-height:1.1;font-weight:700;letter-spacing:-.025em}h2{font-size:18px;font-weight:650;letter-spacing:-.01em}h3{font-size:16px;font-weight:650}
small{font-size:13.5px;color:var(--mute)}ha-icon{--mdc-icon-size:22px;display:inline-flex;flex:none}
.bub{width:42px;height:42px;border-radius:14px;display:grid;place-items:center;flex:none;background:var(--soft)}

.app{display:grid;grid-template-rows:auto auto minmax(0,1fr);height:100%}main{grid-row:3}
main{overflow:hidden auto;padding:8px 28px calc(40px + var(--sab));min-width:0}

/* Navigation aus Live-Kacheln */
.top{display:flex;align-items:center;gap:14px;padding:18px 28px 14px}
nav{display:flex;gap:12px;flex:1;min-width:0}
.nt{position:relative;display:flex;align-items:center;gap:12px;padding:10px 18px 10px 10px;border-radius:22px;background:var(--card);box-shadow:var(--sh);flex:0 1 230px;min-width:0;min-height:64px;transition:background .2s,color .2s}
.nt span{display:grid;min-width:0;line-height:1.25}.nt strong{font-weight:650}.nt strong,.nt small{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.nt.on{background:var(--acc);color:var(--acc-ink)}.nt.on small{color:inherit;opacity:.72}.nt.on .bub{background:rgb(128 136 148/.32)}
.nt.busy:not(.on) .bub{background:var(--on);color:#fff}
em{font-style:normal;font-size:13px;font-weight:700;min-width:22px;padding:2px 7px;border-radius:11px;background:var(--on);color:#fff;text-align:center;line-height:18px}
.side{display:flex;align-items:center;gap:16px;flex:none}.wx{display:flex;align-items:center;gap:10px;min-height:48px;padding:0 12px;border-radius:18px}.wx:hover{background:var(--soft)}.wx>ha-icon{--mdc-icon-size:30px}.wx span{display:grid;line-height:1.2}.wx b{font-size:18px;font-weight:650}.wx small{white-space:nowrap}
.gear{position:relative;background:var(--card);box-shadow:var(--sh)}.gear.on{background:var(--acc);color:var(--acc-ink)}.gear em{position:absolute;right:-6px;top:-6px;padding:0 6px;min-width:20px}
/* Statuszeile */
.status{padding:0 28px 14px;min-width:0}.status ul{display:flex;flex-wrap:wrap;gap:8px}.status li{min-width:0;max-width:100%}
.pill{display:flex;align-items:center;gap:8px;min-height:44px;max-width:100%;padding:0 15px 0 12px;border-radius:22px;background:var(--card);box-shadow:var(--sh);font-size:15px;white-space:nowrap}.pill ha-icon{--mdc-icon-size:20px;color:var(--mute)}.pill b{font-weight:600}.pill small{overflow:hidden;text-overflow:ellipsis}
.t-warn .pill b,.t-warn .pill ha-icon,.opt.hot b{color:var(--warn)}.t-bad .pill,.t-bad .pill ha-icon,.t-bad .pill small{background:var(--bad);color:var(--card)}
.clock{display:flex;align-items:center;gap:12px}.date{display:grid;line-height:1.25;font-size:15px;white-space:nowrap}.date b{font-weight:600}.date.sm{display:none}
time{font-size:26px;font-weight:650;letter-spacing:-.02em;font-variant-numeric:tabular-nums}

/* Etagen, Innen und Außen */
.haus{display:grid;grid-template-columns:276px minmax(0,1fr);gap:30px;align-items:start;padding-top:10px}.haus.solo{display:block}
aside{display:grid;gap:26px;position:sticky;top:10px}
aside .zseg{display:none}.zone h2{display:flex;align-items:center;gap:8px;font-size:15px;color:var(--mute);font-weight:600;margin:0 0 10px 4px}.zone h2 ha-icon{--mdc-icon-size:18px}
.stack{display:grid;gap:4px}.fl{background:var(--card);border-radius:8px;overflow:hidden;box-shadow:var(--sh);transition:background .2s}
.fl:first-child{border-top-left-radius:24px;border-top-right-radius:24px}.fl:last-child{border-bottom-left-radius:24px;border-bottom-right-radius:24px}
.fl-h{display:flex;width:100%;align-items:center;justify-content:space-between;gap:12px;padding:13px 18px;min-height:68px}.fl-h span{display:grid;min-width:0}.fl-h strong{font-weight:650;font-size:17px;overflow-wrap:anywhere}
.fl.on{background:var(--acc);color:var(--acc-ink)}.fl.on small{color:inherit;opacity:.72}
.minis{display:flex;flex-wrap:wrap;gap:5px;justify-content:flex-end;max-width:92px}.minis i,.fl-rooms i{width:11px;height:15px;border-radius:4px;background:rgb(128 136 148/.35)}.minis i.lit,.fl-rooms i.lit{background:var(--amber);box-shadow:0 0 10px rgb(255 190 61/.65)}
.fl-rooms{padding:0 8px 10px;display:grid}.fl-rooms button{display:flex;align-items:center;gap:12px;min-height:44px;padding:0 10px;border-radius:14px}.fl-rooms .cur{background:rgb(128 136 148/.3);font-weight:650}

.head{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;flex-wrap:wrap;margin-bottom:22px}.head p{color:var(--mute);margin-top:6px;font-size:17px}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:46px;padding:0 18px;border-radius:23px;background:var(--card);border:1px solid var(--line);font-weight:600;white-space:nowrap}
.btn.main{background:var(--acc);border-color:var(--acc);color:var(--acc-ink)}.btn.big{min-height:54px;border-radius:27px}
.link{color:var(--pet);font-weight:600;min-height:36px;padding:0 4px;font-size:15px}
.txt{color:var(--pet);font-weight:650;padding:0 10px;min-height:44px;white-space:nowrap}.txt.danger{color:var(--bad)}
.ib{display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:50%;flex:none}.ib:hover{background:var(--soft)}
.row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.chips{display:flex;flex-wrap:wrap;gap:8px}
.chip{display:inline-flex;align-items:center;gap:7px;min-height:40px;padding:0 15px;border-radius:20px;border:1px solid transparent;background:var(--soft);font-size:15px;white-space:nowrap}
.chip.on{background:var(--acc);color:var(--acc-ink);font-weight:600}.strip .chip:not(.on){background:var(--card)}
.seg{display:inline-flex;background:var(--soft);border-radius:22px;padding:4px}.seg button{min-height:38px;padding:0 16px;border-radius:19px;color:var(--mute);font-weight:600;white-space:nowrap;position:relative}.seg button:after{content:"";position:absolute;inset:-4px 0}.seg [aria-checked=true]{background:var(--acc);color:var(--acc-ink)}
.news{display:flex;align-items:center;gap:12px;width:100%;padding:12px 16px;margin-bottom:22px;border-radius:22px;background:var(--card);box-shadow:var(--sh)}.news span{flex:1}.news b,.news ha-icon{color:var(--pet)}

/* Raumkarten */
.rooms{display:grid;grid-template-columns:repeat(auto-fill,minmax(236px,1fr));gap:16px}
.room{position:relative;background:var(--card);border-radius:26px;box-shadow:var(--sh);transition:background .3s}
.room.lit{background:linear-gradient(160deg,var(--glow) 35%,var(--glow2))}
.room-go{display:flex;flex-direction:column;align-items:flex-start;width:100%;min-height:212px;padding:18px;border-radius:26px}
.room.lit .bub{background:rgb(255 190 61/.32)}
.room-go strong{font-size:20px;font-weight:650;letter-spacing:-.015em;margin-top:14px;overflow-wrap:anywhere;hyphens:auto;line-height:1.2}
.temp{font-size:36px;font-weight:600;letter-spacing:-.035em;line-height:1;margin-top:auto;padding-top:14px}.temp small{margin-left:8px;font-size:15px;letter-spacing:0;font-weight:500}
.facts{display:flex;flex-wrap:wrap;gap:2px 12px;font-size:14.5px;color:var(--mute);margin-top:4px}.facts b{font-weight:500}.facts .warn{color:var(--warn);font-weight:650}.facts .bad{color:var(--bad);font-weight:700}
.lamp{position:absolute;right:14px;top:14px;width:50px;height:50px;display:grid;place-items:center;border-radius:50%;color:var(--mute);background:var(--soft);transition:background .2s,transform .1s}.lamp:active{transform:scale(.93)}.lamp[aria-pressed=true]{background:var(--amber);color:var(--amber-ink)}

/* Kacheln */
.strip{display:none}.groups{columns:300px;column-gap:16px}.group{padding-bottom:24px;break-inside:avoid;-webkit-column-break-inside:avoid}.group.wide{column-span:all;-webkit-column-span:all}.group>h2{padding-bottom:10px}.tiles{display:grid;grid-template-columns:minmax(0,1fr);gap:12px}.wide .tiles{grid-template-columns:repeat(auto-fill,minmax(min(300px,100%),1fr));align-items:start}
.tile{background:var(--card);border-radius:22px;padding:10px 14px;box-shadow:var(--sh)}
.tile.on.d-light{background:linear-gradient(160deg,var(--glow) 35%,var(--glow2))}.tile.off{opacity:.6}
.tile-top{display:flex;align-items:center;gap:8px;min-height:52px}
.tile-id{flex:1;min-width:0;display:flex;align-items:center;gap:12px;min-height:48px}.tile-id span{min-width:0;display:grid}
.tile-id strong{font-weight:600;overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;line-height:1.25}
.tile-id>ha-icon{width:42px;height:42px;border-radius:14px;background:var(--soft);align-items:center;justify-content:center}
.tile-id small{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.tile>.chips{padding:4px 0 8px}
.tile.on>.tile-top .tile-id>ha-icon{background:var(--on);color:#fff}.tile.on.d-light>.tile-top .tile-id>ha-icon{background:var(--amber);color:var(--amber-ink)}
.btns{display:flex;align-items:center}.btns.temp{font-size:18px;margin:0;min-height:0}.btns.temp b{min-width:50px;text-align:center;font-weight:600}
.sw{width:52px;height:44px;flex:none;display:grid;place-items:center}.sw i{width:48px;height:28px;border-radius:14px;background:var(--line);position:relative;transition:background .15s}.sw i:after{content:"";position:absolute;left:3px;top:3px;width:22px;height:22px;border-radius:50%;background:#fff;transition:transform .15s}
.sw[aria-checked=true] i{background:var(--on)}.sw[aria-checked=true] i:after{transform:translateX(20px)}
.d-light .sw[aria-checked=true] i{background:var(--amber)}
.slider{appearance:none;-webkit-appearance:none;width:100%;height:36px;margin:0 0 4px;background:none;cursor:pointer;touch-action:pan-y;--c:var(--on)}.d-light .slider{--c:var(--amber)}
.slider::-webkit-slider-runnable-track{height:12px;border-radius:6px;background:linear-gradient(90deg,var(--c) var(--v),var(--line) var(--v))}
.slider::-moz-range-track{height:12px;border-radius:6px;background:linear-gradient(90deg,var(--c) var(--v),var(--line) var(--v))}
.slider::-webkit-slider-thumb{-webkit-appearance:none;width:24px;height:24px;margin-top:-6px;border-radius:50%;background:#fff;border:3px solid var(--c)}
.slider::-moz-range-thumb{width:18px;height:18px;border-radius:50%;background:#fff;border:3px solid var(--c)}
.cam{display:block;width:100%;aspect-ratio:16/9;border-radius:8px;overflow:hidden;background:var(--soft);margin:4px 0 6px}.cam img{width:100%;height:100%;object-fit:cover}
img.broken{visibility:hidden}
.readings{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:0 24px}
.reading{display:flex;align-items:center;gap:12px;min-height:48px;border-bottom:1px solid var(--line)}.reading span{flex:1;min-width:0}.reading b{font-weight:600;font-variant-numeric:tabular-nums}.reading.warn b,.reading.warn ha-icon{color:var(--warn)}

/* Assistent und Einstellungen */
.wizard{height:100%;overflow:auto;padding:28px 20px 0}.wiz-in{max-width:760px;margin:0 auto;min-height:100%;display:flex;flex-direction:column}
.steps{display:flex;gap:4px;margin-bottom:28px}.steps i{flex:1;height:6px;border-radius:3px;background:var(--line)}.steps i.done{background:var(--acc)}
.wiz-body{flex:1}.wiz-head{margin-bottom:22px}.wiz-head p,.lead{color:var(--mute);margin-top:8px;max-width:62ch}.lead{margin:0 0 18px}
.wiz-foot{position:sticky;bottom:0;display:flex;justify-content:space-between;padding:16px 0 calc(20px + var(--sab));background:var(--bg);border-top:1px solid var(--line);margin-top:24px;z-index:1}
.pick-floor{margin-bottom:22px}.pick-floor header,.inbox header{display:flex;justify-content:space-between;align-items:center;gap:12px;min-height:44px;flex-wrap:wrap}
.pick-rooms{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px}
.pick{display:flex;align-items:center;gap:12px;padding:14px 16px;border-radius:20px;background:transparent;border:1.5px solid var(--line);color:var(--mute)}.pick span{flex:1;display:grid;min-width:0}.pick strong{font-weight:600;overflow-wrap:anywhere}.pick.on{background:var(--card);color:var(--ink);border-color:transparent;box-shadow:var(--sh)}
.ck{width:26px;height:26px;border-radius:7px;border:2px solid var(--mute);display:grid;place-items:center;flex:none;--mdc-icon-size:18px;position:relative}.ck ha-icon{--mdc-icon-size:18px}
button.ck:after{content:"";position:absolute;inset:-11px}
.pick.on .ck,[aria-checked=true]>.ck,.ck[aria-checked=true]{background:var(--on);border-color:var(--on);color:#fff}
.bulk{display:flex;gap:18px;margin-bottom:8px}
.devs{background:var(--card);border-radius:22px;overflow:hidden;box-shadow:var(--sh)}.dev+.dev{border-top:1px solid var(--line)}
.dev-main{display:flex;align-items:center;gap:14px;padding:8px 14px;min-height:64px;flex-wrap:wrap}
.dev-id{flex:1 1 200px;display:flex;align-items:center;gap:12px;min-width:0;min-height:48px}.dev-id span{display:grid;min-width:0}.dev-id strong{font-weight:600;overflow-wrap:anywhere}
.more{display:inline-flex;align-items:center;gap:4px;color:var(--mute);font-size:14.5px;min-height:44px}
.funcs{padding:4px 14px 14px 54px}.funcs p{color:var(--mute);font-size:14.5px;margin-bottom:4px}
.func{display:flex;align-items:center;gap:12px;width:100%;min-height:44px}.func span{flex:1;min-width:0}
select,input[type=time],input[type=text],input[type=number],.search{min-height:46px;border-radius:16px;border:1px solid var(--line);background:var(--card);padding:0 14px;max-width:100%}
.search{display:flex;align-items:center;gap:10px;margin-bottom:16px}.search input{flex:1;border:0;background:none;outline:none;min-width:0;min-height:44px}.search:focus-within{border-color:var(--pet)}
.tabs{display:flex;gap:8px;margin:0 -4px 22px;padding:4px;overflow-x:auto;scrollbar-width:none}.tabs button{display:flex;gap:8px;align-items:center;padding:0 18px;min-height:44px;border-radius:22px;background:var(--card);font-weight:600;color:var(--mute);white-space:nowrap}.tabs [aria-selected=true]{background:var(--acc);color:var(--acc-ink)}
.set{max-width:860px}.inbox{margin-bottom:24px}.tag{margin-left:10px;font-size:13px;color:var(--pet);font-weight:650}
.sum{background:var(--card);border-radius:22px;padding:4px 18px}.sum li{display:flex;justify-content:space-between;padding:11px 0}.sum li+li{border-top:1px solid var(--line)}
.note{display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:12px 16px;border:1.5px dashed var(--line);border-radius:12px}.note span{flex:1 1 220px}
.empty{max-width:460px;margin:12vh auto 0;text-align:center;display:grid;justify-items:center;gap:10px}.empty p{color:var(--mute)}.empty>ha-icon{--mdc-icon-size:44px;color:var(--pet)}.empty .btn{margin-top:10px}

/* Saugroboter */
.state{display:flex;gap:16px;align-items:center}.state span{display:inline-flex;gap:4px;align-items:center}.head .state.s-error{color:var(--bad);font-weight:650}.head .state.s-cleaning{color:var(--pet);font-weight:650}
.vac{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(320px,1fr);gap:18px;align-items:start}.vac-left{position:sticky;top:0;min-width:0}.vac-right{display:grid;grid-template-columns:minmax(0,1fr);gap:14px;min-width:0}
.map{position:relative;height:min(68vh,640px);min-height:320px;border-radius:26px;overflow:hidden;background:var(--card);box-shadow:var(--sh);touch-action:pan-y;cursor:grab;border:2px solid transparent}.map.zoomed{touch-action:none}.map.live{border-color:var(--on)}
.map>img{width:100%;height:100%;object-fit:contain;user-select:none;-webkit-user-drag:none}
.map-tools{position:absolute;right:10px;bottom:10px;display:flex;background:var(--card);border-radius:26px;padding:3px;border:1px solid var(--line)}
.map.none{display:grid;place-content:center;justify-items:center;text-align:center;gap:10px;padding:24px;cursor:default;touch-action:auto}.map.none p{max-width:38ch;color:var(--mute)}.map.none>ha-icon{--mdc-icon-size:44px;color:var(--mute)}
.card{background:var(--card);border-radius:26px;padding:20px;box-shadow:var(--sh);display:grid;grid-template-columns:minmax(0,1fr);gap:12px;min-width:0}.card header{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}.card h3{display:flex;justify-content:space-between;align-items:center;margin-top:4px}
.drive{display:flex;flex-wrap:wrap;gap:10px}.drive .main{flex:1 1 180px}
.hint{color:var(--mute);font-size:15px}.sub{display:block;margin-bottom:-6px}.card .btn{justify-self:start}
.chip b{display:grid;place-items:center;width:20px;height:20px;border-radius:50%;background:var(--acc-ink);color:var(--acc);font-size:13px;margin-left:-5px}
.field{display:flex;justify-content:space-between;align-items:center;gap:14px}.field span{min-width:0;overflow-wrap:anywhere}.field select{max-width:60%;min-width:0;text-overflow:ellipsis}.card .chip,.dialog .chip{max-width:100%;white-space:normal;overflow-wrap:anywhere}
.autos li{display:flex;align-items:center;gap:4px;min-height:58px}.autos li+li{border-top:1px solid var(--line)}
.group:not(.wide) .readings,.card .readings{grid-template-columns:1fr}.card .reading:last-child{border:0}

.veil{position:fixed;inset:0;background:rgb(6 18 22/.55);display:grid;grid-template-columns:minmax(0,1fr);place-items:center;padding:calc(16px + var(--pt,0px)) 16px calc(16px + var(--sab));z-index:10}
.dialog{width:min(540px,100%);max-height:100%;overflow:hidden auto;background:var(--bg);border-radius:28px;padding:24px 24px 0;display:grid;grid-template-columns:minmax(0,1fr);gap:12px;align-content:start}
.dialog footer{position:sticky;bottom:0;display:flex;justify-content:flex-end;gap:10px;padding:14px 0 18px;background:var(--bg)}
.scroll h3{margin:10px 0 6px}.opts{background:var(--card);border-radius:22px;overflow:hidden}.opts li+li{border-top:1px solid var(--line)}
.opt{display:flex;align-items:center;gap:12px;width:100%;padding:9px 14px;min-height:58px}.opt span{flex:1;display:grid;min-width:0}.opt strong{font-weight:600}.opt small{overflow:hidden;text-overflow:ellipsis}.opt[role=radio][aria-checked=true]{color:var(--pet)}
.duo{display:flex;align-items:center;padding-right:14px}.gap{margin-top:12px}
.toast{position:fixed;left:50%;bottom:calc(24px + var(--sab));transform:translateX(-50%);background:var(--ink);color:var(--bg);padding:13px 20px;border-radius:22px;z-index:20;width:max-content;max-width:calc(100% - 32px)}

/* Wetterbericht */
.wx-head{display:flex;align-items:center;gap:14px}.wx-head>ha-icon{--mdc-icon-size:44px}.wx-head div{flex:1;min-width:0}.wx-head .hero{font-size:46px}
.hours{display:flex;gap:4px;overflow-x:auto;background:var(--card);border-radius:22px;padding:12px 8px;scrollbar-width:none}.hours li{display:grid;justify-items:center;gap:5px;min-width:62px;flex:1 0 auto}.hours b,.days b{font-weight:650;font-variant-numeric:tabular-nums}
.days{background:var(--card);border-radius:22px;padding:4px 18px}.days li{display:grid;grid-template-columns:1fr 24px 62px 84px;align-items:center;gap:12px;min-height:46px}.days li+li{border-top:1px solid var(--line)}.days small,.days b{text-align:right}

/* Sicherheit */
.cams{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px;margin-bottom:16px}.camera{display:block;width:100%;max-width:720px;background:var(--card);border-radius:26px;box-shadow:var(--sh);overflow:hidden;min-width:0}
.view{display:block;position:relative;aspect-ratio:16/9;background:var(--soft)}.view img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.cam-off{position:absolute;inset:0;display:grid;place-content:center;justify-items:center;gap:8px;color:var(--mute)}.cam-off ha-icon{--mdc-icon-size:34px}
.cap{display:flex;justify-content:space-between;align-items:baseline;gap:12px;padding:12px 18px 14px}.cap strong{font-weight:650;min-width:0;overflow-wrap:anywhere}
.sec{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:16px;align-items:start}.sec:where(:has(>:nth-child(4))){grid-template-columns:repeat(2,minmax(0,1fr))}.card header .warn{color:var(--warn);font-weight:650}.card header .act{color:var(--pet);font-weight:650}
.melder li+li{border-top:1px solid var(--line)}.melder button{display:flex;align-items:center;gap:12px;width:100%;min-height:62px;padding:8px 0}.melder span{display:grid;flex:1;min-width:0}.melder strong{font-weight:600;overflow-wrap:anywhere}.melder .when{flex:none;text-align:right}.melder b{font-weight:600}
.melder .warn b{color:var(--warn)}.melder .warn .bub{background:color-mix(in srgb,var(--warn) 16%,transparent);color:var(--warn)}.melder .act b{color:var(--pet)}.melder .act .bub{background:var(--on);color:#fff}.melder .lost{color:var(--mute)}

/* Energie */
.en{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;align-items:start}.hist{grid-column:1/-1}.now:only-child,.hist+.card:last-child{grid-column:1/-1}
.s-solar{--s:var(--solar)}.s-battery{--s:var(--battery)}.s-grid{--s:var(--grid)}
.now h2{color:var(--mute);font-weight:550;font-size:17px}.hero{font-size:60px;line-height:1;font-weight:700;letter-spacing:-.045em}
.mix{display:flex;gap:2px;height:28px;margin-top:8px}.mix i{flex:1 1 0;min-width:5px;background:var(--s);border-radius:4px;color:#fff;font-size:13px;font-weight:650;line-height:28px;padding-left:9px;overflow:visible;white-space:nowrap}.mix .s-solar{color:#1a1200}
.legend{display:flex;flex-wrap:wrap;gap:6px 18px;font-size:14.5px;color:var(--mute)}.legend span{display:inline-flex;align-items:center;gap:7px}.legend i{width:11px;height:11px;border-radius:3px;background:var(--s)}
.stats{display:grid;gap:10px}.stat{display:flex;align-items:center;gap:14px;background:var(--card);border-radius:22px;padding:13px 16px;box-shadow:var(--sh)}.stat .bub{background:color-mix(in srgb,var(--s) 18%,transparent);color:var(--s)}.stat span{display:grid;grid-template-columns:1fr auto;flex:1;align-items:center;gap:0 12px}.stat b{font-size:22px;font-weight:650;letter-spacing:-.02em;grid-row:1/3;grid-column:2}
.facts-row{display:flex;flex-wrap:wrap;gap:14px 34px;margin:4px 0 8px}.facts-row div{display:grid}.facts-row b{font-size:22px;font-weight:650;letter-spacing:-.02em}
.hist.busy .facts-row,.hist.busy .chart{opacity:.5}
.plot{position:relative;height:220px;margin:12px 0 0 34px}.gridl{position:absolute;left:0;right:0;border-top:1px solid var(--line)}.gridl span{position:absolute;right:calc(100% + 8px);top:-9px;font-size:12.5px;color:var(--mute);font-variant-numeric:tabular-nums}
.cols{position:absolute;inset:0;display:flex}.col{flex:1;display:flex;flex-direction:column-reverse;align-items:center;gap:2px;min-width:0;border-radius:6px}.col i{width:min(24px,64%);background:var(--s);flex:none;margin-bottom:0}.col i:last-of-type{border-radius:4px 4px 0 0}.col.hov{background:var(--soft)}.col:focus-visible{outline-offset:-2px}
.xax{display:flex;margin:6px 0 0 34px}.xax span{flex:1;min-width:0;text-align:center;font-size:12.5px;color:var(--mute);white-space:nowrap;display:flex;justify-content:center}
.tip{position:absolute;top:0;z-index:2;pointer-events:none;background:var(--acc);color:var(--acc-ink);border-radius:14px;padding:10px 14px;display:grid;gap:2px;margin:0 8px;white-space:nowrap}.tip small{color:inherit;opacity:.75}.tip>b{font-size:18px}.tip span{display:flex;align-items:center;gap:8px;font-size:14px}.tip span i{width:12px;height:3px;border-radius:2px;background:var(--s)}
.tbl{max-height:320px;overflow:auto}table{width:100%;border-collapse:collapse;font-size:14.5px;font-variant-numeric:tabular-nums}th,td{text-align:right;padding:7px 8px;border-bottom:1px solid var(--line)}th:first-child,td:first-child{text-align:left}th{position:sticky;top:0;background:var(--card);font-weight:600;color:var(--mute)}
.hbars{display:grid;gap:4px}.hb{display:grid;grid-template-columns:1fr auto;gap:5px 12px;width:100%;padding:7px 0;min-height:44px}.hb>span{min-width:0;overflow-wrap:anywhere}.hb b{font-weight:650;font-variant-numeric:tabular-nums}.hb>i{grid-column:1/-1;height:8px;border-radius:4px;background:var(--soft)}.hb>i>i{display:block;height:100%;border-radius:4px;background:var(--on);transition:width .4s}

/* Klima */
.k-temp{--k:var(--k-temp)}.k-hum{--k:var(--k-hum)}
.kl-bar{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:16px}.kl-bar .seg{background:var(--card);box-shadow:var(--sh)}.kl-note{margin:-4px 0 14px}
.kl-floors{margin-bottom:16px}.kl-floors .chip:not(.on){background:var(--card)}
.kl{display:grid;grid-template-columns:minmax(0,1fr);gap:24px}.kl.busy .lc{opacity:.5}.kl-top{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(360px,100%),1fr));gap:16px;align-items:start}.kl-h{margin:0 0 12px 4px}
.kl-now{display:flex;align-items:flex-end;justify-content:space-between;gap:10px 24px;flex-wrap:wrap}.ends{display:grid;gap:2px;font-size:14.5px;color:var(--mute)}.ends span{display:flex;align-items:center;gap:6px}.ends ha-icon{--mdc-icon-size:16px}.ends b{color:var(--ink);font-weight:650;font-variant-numeric:tabular-nums}
.lv{display:inline-flex;align-items:center;gap:4px;font-size:14px;font-weight:600;white-space:nowrap}.lv ha-icon{--mdc-icon-size:16px}.l-ok{color:var(--good)}.l-warn{color:var(--warn)}.l-bad{color:var(--bad)}
.lc{min-width:0}.lplot{position:relative;height:190px;margin:10px 0 0 32px;touch-action:pan-y;cursor:crosshair}.lplot svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}.lplot .gridl span{top:-9px}
.ln{fill:none;stroke:var(--k);stroke-width:2;stroke-linejoin:round;stroke-linecap:round;vector-effect:non-scaling-stroke}.band{fill:var(--k);opacity:.18}
.zone-ok{position:absolute;left:0;right:0;background:color-mix(in srgb,var(--battery) 13%,transparent)}
.cross{position:absolute;top:0;bottom:0;width:1px;background:var(--mute)}.dot{position:absolute;width:10px;height:10px;margin:-5px 0 0 -5px;border-radius:50%;background:var(--k);box-shadow:0 0 0 2px var(--card)}
.lx{position:relative;height:18px;margin:6px 0 0 32px}.lx span{position:absolute;transform:translateX(-50%);font-size:12.5px;color:var(--mute);white-space:nowrap}
.lg-ln{height:3px!important;width:16px!important;background:var(--k)!important}.lg-band{background:var(--k)!important;opacity:.3}
.nodata{padding:18px 0}
.cmp li+li{border-top:1px solid var(--line)}.cmp button{display:grid;grid-template-columns:minmax(0,1fr) auto auto;align-items:center;gap:6px 12px;width:100%;padding:9px 0;min-height:52px}.cmp .nm{overflow-wrap:anywhere}.cmp b{grid-column:3;font-weight:650;font-variant-numeric:tabular-nums;min-width:52px;text-align:right}
.track{grid-column:1/-1;position:relative;height:8px;border-radius:4px;background:var(--soft)}.track .ok{position:absolute;top:0;bottom:0;border-radius:4px;background:color-mix(in srgb,var(--battery) 34%,transparent)}.pin{position:absolute;top:-2px;width:12px;height:12px;margin-left:-6px;border-radius:50%;background:var(--k);box-shadow:0 0 0 2px var(--card)}
.kl-rooms{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(440px,100%),1fr));gap:16px}.kl-room{align-content:start}.kl-go{display:flex;align-items:center;gap:12px;min-height:44px}.kl-go span{flex:1;display:grid;min-width:0}.kl-go strong{font-size:18px;font-weight:650;overflow-wrap:anywhere}.kl-go>ha-icon{color:var(--mute)}
.kl-pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px}.kl-pair>:only-child{grid-column:1/-1}.kl-v{display:grid;justify-items:start;gap:2px;width:100%;min-height:78px;align-content:start}.kl-v b{font-size:28px;line-height:1.1;font-weight:650;letter-spacing:-.03em}.kl-room .lplot{height:110px}.kl-room .tip{padding:7px 11px;border-radius:12px}
.heat{display:flex;align-items:center;gap:12px;width:100%;min-height:54px;padding:6px 14px 6px 12px;border-radius:16px;background:var(--soft)}.heat+.heat{margin-top:-4px}.heat>span{display:grid;flex:1;min-width:0}.heat strong{font-weight:600;overflow-wrap:anywhere}.heat .soll{flex:none;text-align:right}.heat .soll b{font-size:20px;font-weight:650;letter-spacing:-.02em;font-variant-numeric:tabular-nums}.heat.act>ha-icon{color:var(--warn)}
.tbl.full{max-height:none}
.lim{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;flex:1 1 100%;padding-bottom:8px}.lim label{display:grid;gap:4px;font-size:14px;color:var(--mute)}.nr{display:flex;align-items:center;gap:6px}.nr input{width:100%;min-width:0;max-width:96px;color:var(--ink);padding:0 10px;background:var(--bg)}.own{flex:1 1 100%;display:grid;gap:6px}

@container (max-width:1080px){.vac{grid-template-columns:1fr}.vac-left{position:static}.map{height:min(54vh,460px)}.haus{grid-template-columns:230px minmax(0,1fr);gap:22px}.nt{padding-right:14px}.side{gap:10px}}
@container (min-width:1040.1px) and (max-width:1200px){.nt{padding-left:16px}.nt .bub{display:none}}
@container (min-width:1200.1px) and (max-width:1420px){nav:has(>:nth-child(5)) .nt{padding-left:18px}nav:has(>:nth-child(5)) .bub{display:none}}
@container (min-width:760.1px) and (max-width:1200px){.top:has(nav>:nth-child(5)){flex-wrap:wrap}.top:has(nav>:nth-child(5)) .side{margin-left:auto}nav:has(>:nth-child(5)){order:3;flex:1 0 100%}nav:has(>:nth-child(5)) .nt{flex:1 1 0;padding-left:10px}nav:has(>:nth-child(5)) .bub{display:grid}}
@container (min-width:760.1px) and (max-width:900px){nav:has(>:nth-child(5)) .nt{padding-left:16px}nav:has(>:nth-child(5)) .bub{display:none}}
@container (min-width:760.1px) and (max-width:1040px){.top{flex-wrap:wrap}.side{margin-left:auto}nav{order:3;flex:1 0 100%}.nt{flex:1 1 0}}
@container (max-width:760px){
.app{grid-template-rows:auto auto minmax(0,1fr) auto;grid-template-columns:auto minmax(0,1fr)}h1{font-size:28px}main{grid-row:3;grid-column:1/-1;padding:6px 16px 24px}.card{padding:18px 16px}.drive .btn{flex:1 1 auto}.drive .main{flex:3 1 180px}.field select{flex:0 0 56%;width:56%;max-width:none}.dialog{padding:20px 18px 0}
.top{display:contents}.top>.ib{grid-row:1;margin:8px 0 8px 8px}.side{grid-row:1;grid-column:2;justify-content:flex-end;gap:6px;padding:8px 16px}time{font-size:20px}.clock{gap:8px;margin-right:6px}.date{font-size:13px}.date small{font-size:12.5px}.wx{gap:7px;padding:0 8px}.wx>ha-icon{--mdc-icon-size:24px}.wx small{display:none}
.status{grid-row:2;grid-column:1/-1;padding:0 0 10px}.status ul{flex-wrap:nowrap;overflow-x:auto;padding:2px 16px 4px;scrollbar-width:none}.status li{flex:none;max-width:78cqw}.t-bad{order:-2}.t-warn{order:-1}
nav{grid-row:4;grid-column:1/-1;gap:4px;background:var(--card);padding:6px 8px calc(6px + var(--sab));border-top:1px solid var(--line)}
.nt{flex:1 1 0;flex-direction:column;gap:3px;padding:4px 2px;min-height:58px;background:none;box-shadow:none;font-size:13px;border-radius:16px}.nt span{text-align:center;max-width:100%}.nt small{display:none}.nt strong{font-weight:550}
.nt .bub{width:58px;height:32px;border-radius:16px;background:none}.nt.on{background:none;color:var(--ink)}.nt.on .bub{background:var(--acc);color:var(--acc-ink)}.nt.on strong{font-weight:700}
.haus{display:block;padding-top:4px}aside{position:static;grid-template-columns:minmax(0,1fr);gap:12px;margin-bottom:20px}aside .zseg{display:flex;background:var(--card)}.zseg button{flex:1;text-align:center}.zone:not(.cur){display:none}.zone h2{display:none}
.stack{display:flex;gap:4px;overflow-x:auto;margin:0 -16px;padding:2px 16px 6px;scrollbar-width:none}.fl{border-radius:8px;flex:none}.fl:first-child{border-radius:20px 8px 8px 20px}.fl:last-child{border-radius:8px 20px 20px 8px}.fl:only-child{border-radius:20px}.fl-h{min-height:60px;padding:9px 16px}.fl-h strong{font-size:16px;white-space:nowrap}.fl-h small{white-space:nowrap}.fl .minis{display:none}.fl-rooms{display:none}.in-room aside{display:none}
.strip{display:flex;gap:6px;align-items:center;margin:0 -16px 14px;padding-left:8px}.strip .chips{flex-wrap:nowrap;overflow-x:auto;padding:4px 16px 4px 0;scrollbar-width:none}
.rooms{grid-template-columns:repeat(auto-fill,minmax(156px,1fr));gap:12px}.room,.room-go{border-radius:22px}.room-go{padding:14px;min-height:184px}.room-go strong{font-size:17px}.temp{font-size:30px}.lamp{right:10px;top:10px}
.readings{grid-template-columns:1fr}.funcs{padding-left:14px}.toast{bottom:calc(92px + var(--sab))}.vac{gap:14px}
.cams,.sec{grid-template-columns:minmax(0,1fr);gap:12px}.date.lg{display:none}.date.sm{display:grid}.en{grid-template-columns:minmax(0,1fr)}.hero{font-size:52px}.plot{height:180px}.tip{top:auto;bottom:calc(100% + 6px);left:0!important;right:auto!important;margin:0}.dev-main .seg{margin-left:auto}}
@container (max-width:760px){nav:has(>:nth-child(5)){gap:0}nav:has(>:nth-child(5)) .nt{font-size:11.5px;letter-spacing:-.01em;padding:4px 0}nav:has(>:nth-child(5)) .nt .bub{width:50px}.lim{grid-template-columns:repeat(2,minmax(0,1fr))}.kl-room .tip{bottom:calc(100% + 2px)}.kl-room .lx span:nth-child(even){display:none}.kl-bar .seg button{padding:0 12px}.kl-floors{flex-wrap:nowrap;overflow-x:auto;margin:0 -16px 12px;padding:2px 16px 4px;scrollbar-width:none}.kl-floors .chip{flex:none}}
@container (max-width:375px){nav:has(>:nth-child(5)) .nt{font-size:10.5px}}
@container (max-width:340px){nav:has(>:nth-child(5)) .nt{font-size:10px;letter-spacing:-.02em}}
@container (max-width:380px){.btn{white-space:normal;text-align:center;line-height:1.2;padding:4px 14px;max-width:100%}.dialog footer{flex-wrap:wrap}.days{padding:4px 12px}.days li{grid-template-columns:minmax(0,1fr) 24px 46px 78px;gap:6px}}
@media (prefers-reduced-motion:reduce){*{transition:none!important}}
`;
