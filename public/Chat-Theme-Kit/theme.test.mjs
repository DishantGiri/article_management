import assert from 'node:assert/strict'
import {defaults,clean,resolve,wallpaper,palettes,walls,luminance,mountTheme} from './theme.mjs'
const contrast=(a,b)=>{
  let x=luminance(a),y=luminance(b)
  return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)
}
let count=0
for(const theme of Object.keys(palettes))for(const mode of ['Light','Dark'])for(const wall of walls){
  const conf={theme,mode,wall}
  const t=resolve(conf)
  const svg=wallpaper(conf)
  assert(svg.startsWith('<svg')&&svg.endsWith('</svg>'))
  assert(!/<script|<foreignObject|href="(?!#)|\son\w+=/i.test(svg))
  for(const k of ['in','out','accent'])assert(contrast(t.vars['--chat-'+k],t.vars['--chat-on-'+k])>=4.5)
  assert(contrast(t.panel,t.vars['--chat-muted'])>=4.5)
  assert.equal(resolve({...conf,mode:'System'},mode==='Dark').dark,mode==='Dark')
  count++
}
for(let n=0;n<65536;n++){
  const value='#'+((n*2654435761) % 16777216).toString(16).padStart(6,'0')
  const t=resolve({light:{outgoing:value}})
  assert(contrast(value,t.vars['--chat-on-out'])>=4.5)
}
assert.deepEqual(clean(null),defaults)
assert.deepEqual(clean({theme:'constructor',font:'__proto__',wall:'<svg/>',light:{bg:'url(evil)',accent:'#ABC'}}),defaults)
assert.equal(clean({size:99}).size,24)
assert.equal(clean({intensity:-1}).intensity,0)
assert.equal(clean({radius:1}).radius,4)
const raw={light:{bg:'#112233'},dark:{bg:'#111100'},mode:'System'}
assert.equal(resolve(raw,true).bg,'#111100')
assert.equal(resolve(raw,false).bg,'#112233')
const applied={}
const target={dataset:{},style:{setProperty:(k,v)=>{applied[k]=v}}}
mountTheme(target,{...raw,wall:'Plain'},true)
assert.equal(applied['--chat-wall'],'none')
assert.equal(target.dataset.chatMode,'dark')
assert.equal(applied['--chat-bg'],'#111100')
console.log('Passed '+count+' preset combinations and 65,536 custom foreground contrast checks, invalid inputs, ranges, mode resolution and plain background.')
