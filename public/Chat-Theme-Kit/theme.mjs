// Pure browser-safe functions for account and conversation appearance.
export const palettes={
  Iris:['#6543ce','#e4e0ff','#46378f','#ffc991','#211c39','#ad98fc'],
  Lagoon:['#0969af','#d8edff','#174e83','#ffcd89','#101f33','#88c9ff'],
  Pine:['#087866','#ddf3e8','#115852','#ffcf91','#102a27','#73dac0'],
  Rose:['#b63568','#ffe5ef','#8a395c','#ffc489','#341d2b','#f6a9c6'],
  Amber:['#a64912','#ffe9d1','#8e4123','#ffb04d','#342317','#ffb98d'],
  Slate:['#415672','#e2e8ee','#324963','#ffdcaf','#19202b','#afc6e5']
}
export const families={'DM Sans':'"DM Sans",system-ui,sans-serif','Nunito':'Nunito,system-ui,sans-serif','Lora':'Lora,Georgia,serif','DM Mono':'"DM Mono",monospace','System':'system-ui,sans-serif'}
export const walls=['Peaks','Waves','Bloom','Orbit','Plain']
export const defaults={theme:'Iris',mode:'Light',wall:'Peaks',intensity:88,font:'DM Sans',size:16,radius:20,light:{},dark:{}}
const has=(ob,k)=>Object.prototype.hasOwnProperty.call(ob,k)
export const validHex=v=>typeof v==='string' && /^#[0-9a-f]{6}$/i.test(v)
const range=(v,min,max,f)=>Number.isFinite(v)?Math.min(max,Math.max(min,Math.round(v))):f
const colors=ob=>Object.fromEntries(['bg','incoming','outgoing','accent'].filter(k=>validHex(ob?.[k])).map(k=>[k,ob[k]]))
export function clean(v){
  const a=v && typeof v==='object'?v:{}
  return {theme:typeof a.theme==='string'&&has(palettes,a.theme)?a.theme:defaults.theme,
    mode:['Light','Dark','System'].includes(a.mode)?a.mode:defaults.mode,
    wall:walls.includes(a.wall)?a.wall:defaults.wall, intensity:range(a.intensity,0,100,88),
    font:typeof a.font==='string'&&has(families,a.font)?a.font:defaults.font,
    size:range(a.size,13,24,16),radius:range(a.radius,4,26,20),light:colors(a.light),dark:colors(a.dark)}
}
const rgb=v=>[1,3,5].map(i=>parseInt(v.slice(i,i+2),16))
export function mix(a,b,t){
  let y=rgb(b)
  return '#'+rgb(a).map((x,i)=>Math.round(x+(y[i]-x)*t).toString(16).padStart(2,'0')).join('')
}
export function luminance(x){
  const a=rgb(x).map(n=>n/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
  return .2126*a[0]+.7152*a[1]+.0722*a[2]
}
export const ink=v=>luminance(v)>.17912878?'#000000':'#ffffff'
function readable(c){return luminance(c)>.29?'#191827':ink(c)}
export function resolve(config,systemDark=false){
  const a=clean(config)
  const dark=a.mode==='System'?systemDark:a.mode==='Dark'
  const [main,sky,deep,sun,darkBg,light]=palettes[a.theme]
  const acc=dark?light:main
  const {bg,accent,incoming,outgoing}={bg:dark?darkBg:sky,accent:acc,incoming:dark?mix(darkBg,'#ffffff',.105):'#ffffff',outgoing:dark?mix(main,'#191323',.18):main,...(dark?a.dark:a.light)}
  const panel=dark?'#191a24':'#ffffff'
  return {bg,accent,incoming,outgoing,dark,deep,sun,light,panel,config:a,vars:{
    '--chat-bg':bg,'--chat-accent':accent,'--chat-on-accent':readable(accent),
    '--chat-in':incoming,'--chat-on-in':readable(incoming),'--chat-out':outgoing,'--chat-on-out':readable(outgoing),
    '--chat-panel':panel,'--chat-text':dark?'#f7f6ff':'#1e1d29','--chat-muted':dark?'#c1bfce':'#625f73',
    '--chat-line':dark?'#383945':'#e7e6ed','--chat-soft':dark?'#282936':'#f5f4f9',
    '--chat-tint':mix(panel,accent,dark?.19:.12),'--chat-font':families[a.font],
    '--chat-size':a.size+'px','--chat-radius':a.radius+'px','--chat-opacity':a.intensity/100
  }}
}
// SVG markup comes entirely from fixed local geometry and validated palette values.
export function wallpaper(config,systemDark=false){
  const {bg,dark,deep,sun,light,config:a}=resolve(config,systemDark)
  const far=dark?mix(bg,light,.37):mix(bg,deep,.29), close=dark?mix(deep,'#070a1a',.81):mix(deep,'#171332',.35)
  const glow=dark?mix(bg,light,.54):mix(bg,sun,.64), snow=dark?mix(light,'#ffffff',.12):'#fff7f2'
  let s=187
  const rand=()=>((s=s*16807%2147483647)/2147483647)
  const rect=(fill,op=1)=>'<rect width="1200" height="900" fill="'+fill+'" opacity="'+op+'"/>'
  const circ=(x,y,r,c,o=1)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'" opacity="'+o+'"/>'
  const path=(d,c,o=1)=>'<path d="'+d+'" fill="'+c+'" opacity="'+o+'"/>'
  const stroke=(d,c,w,o=1)=>'<path d="'+d+'" fill="none" stroke="'+c+'" stroke-width="'+w+'" stroke-linecap="round" opacity="'+o+'"/>'
  const grad=(id,c1,c2)=>'<linearGradient id="'+id+'" x2="0" y2="1"><stop stop-color="'+c1+'"/><stop offset="1" stop-color="'+c2+'"/></linearGradient>'
  let art=''
  if(a.wall==='Peaks'){
    const mid=dark?mix(bg,light,.22):mix(bg,deep,.51)
    art='<defs>'+grad('sky',bg,glow)+grad('ridge',mid,far)+grad('lake',far,mid)+'<path id="fir" d="M0 -100 10 -69 5 -71 17 -51 10 -54 22 -31 13 -35 28 -9 4 -14 4 0 -4 0 -4 -14 -26 -9 -13 -35 -22 -31 -9 -54 -16 -51 -5 -71 -10 -69Z"/></defs><rect width="1200" height="608" fill="url(#sky)"/>'
    for(let i=0;i<70;i++) art+=circ(Math.floor(rand()*1200),Math.floor(rand()*410),1+i%3*.45,snow,dark?.68:.44)
    const orb=dark?snow:sun
    art+=circ(861,234,143,orb,.10)+circ(861,234,113,orb,.19)+circ(861,234,88,orb)
    if(dark) art+=circ(890,206,68,mix(bg,glow,.35))
    for(let i=0;i<14;i++){
      let x=Math.floor(rand()*1200),y=Math.floor(180+rand()*300)
      art+=path('M'+x+' '+y+' q20 -7 40 -5 q35 -27 77 -5 q51 -6 112 10Z',snow,dark?.07:.29)
    }
    art+=path('M0 416 115 366 198 405 280 350 306 359 398 308 453 342 472 338 523 374 585 347 704 427 835 351 906 370 1006 319 1058 347 1121 305 1200 345V670H0Z',far)
    art+=path('M0 415 135 339 188 362 231 304 273 278 295 245 310 256 332 219 353 246 377 251 426 325 477 339 490 362 515 359 618 439 706 413 733 380 749 386 778 351 808 382 815 381 874 446 937 412 1021 344 1052 356 1109 279 1200 385V629H0Z','url(#ridge)')
    art+=path('M135 339 188 362 231 304 273 278 295 245 310 256 332 219 362 311 333 293 356 340 332 325 302 277 278 330 286 300 251 329 207 401Z',snow,.84)
    art+=path('M332 219 353 246 377 251 426 325 477 339 490 362 515 359 618 439 536 400 477 394 453 354 395 327 368 291 358 278Z',snow,.62)
    art+=path('M733 380 749 386 778 351 758 415 749 396 703 432ZM935 416 1021 344 1052 356 1109 279 1098 340 1072 352 1060 390 1023 355Z',snow,.65)
    for(const [x,y,l] of [[545,265,16],[589,251,11],[570,280,8],[699,204,12]]) art+=stroke('M'+(x-l)+' '+y+' q'+(.6*l)+' 0 '+l+' '+(l*.46)+' q'+(.4*l)+' '+(-.68*l)+' '+l+' '+(-l*.7),deep,2.6,.77)
    art+=path('M0 473Q128 383 228 429T420 484Q520 441 622 479T823 500Q1000 435 1200 440V642H0Z',mid,.83)
    art+=path('M0 470 Q206 465 367 535 T676 570 Q862 539 937 520 T1200 466 V635H0Z',mix(mid,close,.3))
    art+=path('M0 608H1200V900H0Z','url(#lake)')
    for(let i=0;i<110;i++) art+=stroke('M'+Math.round(rand()*1200)+' '+Math.round(615+rand()*239)+'h'+Math.floor(7+rand()*79),snow,1+i%3,.2)
    function tree(x,y,h,c){
      return '<use href="#fir" transform="translate('+x+' '+y+') scale('+(h/100).toFixed(3)+')" fill="'+c+'"/>'
    }
    for(let j=0;j<3;j++) for(let side=0;side<2;side++){
      let w=[690,495,325][j]-(side===1?108:0), y=[622,701,824][j],c=mix(mid,close,[.5,.77,1][j])
      art+='<g transform="'+(side===1?'translate(1200 0) scale(-1 1)':'translate(0 0)')+'">'
      let d='M-4 '+y,trees=''
      for(let x=-4;x<w;x+=j===2?13:6){
        let t=x/w,yy=Math.floor(y-(1-t)*(138-20*Math.sin(x/35+side*3)-13*Math.cos(x/67)))
        d+='L'+x+' '+yy
        let h=Math.round((.33+rand())*[45,92,181][j]*(1-t))
        trees+=tree(x,yy+7,h,c)
      }
      art+=path(d+'L'+w+' '+y+'H0Z',c)+trees+'</g>'
    }
    art+=path('M0 720 Q182 789 298 817 T537 863 Q707 827 893 854 Q1078 803 1200 712 V900H0Z',close)
    for(const [x,y,h] of [[38,825,294],[118,821,188],[95,849,105],[191,831,91],[1062,847,182],[1138,840,304],[1190,830,252],[982,877,118]]) art+=tree(x,y,h,close)
  }else if(a.wall==='Waves'){
    art=rect(bg)
    for(let i=0;i<15;i++){
      const y=i*65-40
      const line='M-50 '+y+' C300 '+(y-280)+' 360 '+(y+230)+' 675 '+(y+42)+' S1000 '+(y-88)+' 1280 '+(y+24)
      art+=path(line+'V1050H-50Z',mix(bg,dark?light:deep,i/20))+stroke(line,snow,3,.43)
      for(let j=1;j<5;j++) art+='<g transform="translate(0 '+j*12+')">'+stroke(line,snow,1.2,.28)+'</g>'
    }
  }else if(a.wall==='Bloom'){
    art=rect(bg)
    for(let i=0;i<34;i++){
      const x=Math.round((i%6)*230+(i%12>5?90:0)-40),y=Math.round(Math.floor(i/6)*190+12)
      const c=[far,glow,dark?light:deep,snow][i%4]
      art+='<g transform="translate('+x+' '+y+') rotate('+i*29+') scale('+(rand()*.72+.52).toFixed(2)+')" opacity=".73">'
      for(let j=0;j<8;j++)art+='<ellipse ry="39" rx="21" cy="-47" fill="'+c+'" transform="rotate('+j*45+')"/>'
      art+=circ(0,0,16,dark?deep:sun)+'</g>'
      art+=path('M'+(x+94)+' '+(y+94)+'q-20 -45 41 -71q8 55 -41 71',dark?light:deep,.36)
    }
  }else if(a.wall==='Orbit'){
    art='<defs>'+grad('space',bg,dark?close:far)+'</defs>'+rect('url(#space)')
    const c=dark?snow:deep
    for(let i=0;i<140;i++){
      let x=Math.round(rand()*1200),y=Math.round(rand()*900)
      art+=i%7?circ(x,y,1+i%3,c,.45):path('M'+x+' '+y+'q0 10 10 10q-10 0 -10 10q0 -10 -10 -10q10 0 10 -10',c,.69)
    }
    for(const [x,y,r] of [[200,120,65],[973,622,96],[338,832,123],[1120,34,89]]){
      art+='<g transform="translate('+x+' '+y+') rotate(-25)">'+circ(0,0,r,glow)+'<ellipse rx="'+r*1.68+'" ry="'+r*.27+'" fill="none" stroke="'+c+'" stroke-width="4" opacity=".68"/>'+path('M-'+r+' 0 a'+r+' '+r+' 0 1 1 '+r*2+' 0Z',glow)+'</g>'
    }
  }else art=rect(bg)
  return '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900" viewBox="0 0 1200 900" preserveAspectRatio="none">'+art+'</svg>'
}
export function mountTheme(root,config,dark=false){
  const t=resolve(config,dark)
  for(const [k,v] of Object.entries(t.vars))root.style.setProperty(k,v)
  root.dataset.chatMode=t.dark?'dark':'light'
  root.style.setProperty('--chat-wall',t.config.wall==='Plain'?'none':'url("data:image/svg+xml,'+encodeURIComponent(wallpaper(config,dark))+'")')
  return t
}
