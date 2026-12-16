(() => {
  'use strict';
  const canvas = document.querySelector('#phylogeny'), ctx = canvas?.getContext('2d');
  if (!ctx) return;
  const COLORS = ['#008eaa', '#2563eb', '#6d4de4', '#ac3fd0', '#d83d89', '#e76448', '#d99a17', '#68a72e', '#159666', '#009e9a'];
  const MAX_NODES = 140, MAX_ACTIVE = 18, HOVER_RATE = 4.5, TAU = Math.PI * 2;
  const AMBIENT_LIMIT = MAX_NODES - 24, BURST_DURATION = .65, BURST_RATE = 32, BURST_DIVISIONS = 8, BURST_INTERVAL = .035;
  const STORAGE_KEY = 'rami-musharrafieh-lineage-rain-paused';
  const TOP_ANCHOR = -18;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const ease = value => value * value * (3 - 2 * value);
  const between = (rng, min, max) => min + rng() * (max - min);
  function seeded(seed) { let n = seed || 1;return () => { n ^= n << 13;n ^= n >>> 17;n ^= n << 5;return (n >>> 0) / 4294967296; }; }
  function descends(node, ancestor) { for (let current = node;current;current = current.parent) if (current === ancestor) return true;return false; }
  function pointOnEdge(item, progress) {
    const parent = item.parent, distance = item.y - parent.y;
    const c1x = parent.x, c1y = parent.y + distance * .46, c2x = item.x, c2y = item.y - distance * .28;
    const ax = parent.x + (c1x - parent.x) * progress, ay = parent.y + (c1y - parent.y) * progress;
    const bx = c1x + (c2x - c1x) * progress, by = c1y + (c2y - c1y) * progress;
    const cx = c2x + (item.x - c2x) * progress, cy = c2y + (item.y - c2y) * progress;
    const dx = ax + (bx - ax) * progress, dy = ay + (by - ay) * progress;
    const ex = bx + (cx - bx) * progress, ey = by + (cy - by) * progress;
    return {ax, ay, dx, dy, x: dx + (ex - dx) * progress, y: dy + (ey - dy) * progress};
  }
  function nodePoint(node) { return node.parent ? pointOnEdge(node, ease(node.growth)) : {x: node.x,y: node.y}; }
  function nearestPoint(x, y, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, length = dx * dx + dy * dy;
    const t = length ? clamp(((x - a.x) * dx + (y - a.y) * dy) / length, 0, 1) : 0;
    const px = a.x + dx * t, py = a.y + dy * t;
    return {x: px,y: py,distance: (x - px) ** 2 + (y - py) ** 2};
  }

  class AnchoredField {
    constructor(width, height, gentle = false, rng = Math.random, anchorY = TOP_ANCHOR) {
      this.width = width;this.height = height;this.gentle = gentle;this.rng = rng;this.anchorY = anchorY;this.reset();
    }
    reset() {
      this.time = 0;this.nextID = 0;this.focus = null;
      const count = clamp(Math.round(this.width / (this.gentle ? 218 : 200)), 2, 8), laneWidth = this.width / count;
      this.lineages = Array.from({length: count}, (_, index) => {
        const rng = seeded(Math.floor(this.rng() * 4294967295));
        const lineage = {index,x: (index + .5) * laneWidth,y: this.anchorY,width: laneWidth,
          reach: Math.max(90,this.height - this.anchorY - 22),rng,nodes:[],baseline: between(rng,.4,1.2),boost:0,divisions:0,burst:null};
        lineage.root = this.addNode(lineage,null,index * 3 % COLORS.length);
        const stem = this.addNode(lineage,lineage.root,lineage.root.color);stem.growth = 1;
        const seeds = Math.floor(between(rng,4,8));
        for(let i=0;i<seeds;i++) {
          const leaves=lineage.nodes.filter(n=>!n.children.length && n.y < lineage.reach - 20);
          const tip=leaves.sort((a,b)=>a.depth-b.depth || a.id-b.id)[Math.floor(rng()*Math.min(3,leaves.length))];
          if(!tip) break;
          this.split(lineage,tip);
          lineage.nodes.forEach(n=>{n.growth=1;n.wait=n.rest+.1;});
        }
        lineage.nodes.forEach(n=>{n.wait=between(rng,0,n.rest);});
        this.layout(lineage,true);return lineage;
      });
    }
    addNode(lineage,parent,color) {
      const rng=lineage.rng, remaining=parent ? lineage.reach-parent.y : lineage.reach;
      const distance=parent ? Math.min(between(rng,33,57),Math.max(10,remaining*.44)) : 0;
      const mutation=parent && parent.depth>0 && rng()<.3;
      const node={id:this.nextID++,parent,children:[],depth:parent ? parent.depth+1 : 0,
        x:parent?.x || 0,targetX:parent?.x || 0,y:(parent?.y || 0)+distance,
        growth:parent ? 0 : 1,duration:between(rng,.72,1.25),rest:between(rng,.5,1.25),wait:0,age:0,
        color:mutation ? ((parent.color+(rng()<.5 ? 1 : 2))%COLORS.length) : color,
        mutation,dormant:false,emphasis:0,retiring:null,compacting:null,wakeAt:0};
      if(parent)parent.children.push(node);lineage.nodes.push(node);return node;
    }
    split(lineage,parent,burst=false) {
      if(parent.children.length || parent.retiring!==null || parent.y>=lineage.reach-14)return false;
      if(lineage.nodes.length+2>(burst?MAX_NODES:AMBIENT_LIMIT)){this.compact(lineage);return false;}
      parent.dormant=false;
      const first=this.addNode(lineage,parent,parent.color),second=this.addNode(lineage,parent,parent.color);
      if(first.color===second.color && lineage.rng()<.3)second.color=(second.color+1)%COLORS.length;
      lineage.divisions++;this.layout(lineage);
      if(burst)for(const daughter of [first,second]){daughter.growth=.5;daughter.x+=(daughter.targetX-daughter.x)*.7;}
      const active=lineage.nodes.filter(n=>!n.children.length&&!n.dormant&&n.retiring===null);
      if(active.length>MAX_ACTIVE)active.filter(n=>n!==first&&n!==second&&n!==this.focus?.node&&n!==lineage.burst?.node)
        .sort((a,b)=>b.age-a.age).slice(0,active.length-MAX_ACTIVE).forEach(n=>{n.dormant=true;});
      return true;
    }
    layout(lineage,immediate=false) {
      let rank=0;const positions=new Map();
      function position(node) {
        if(!node.children.length)positions.set(node,rank++);
        else{node.children.forEach(position);positions.set(node,(positions.get(node.children[0])+positions.get(node.children.at(-1)))/2);}
      }
      position(lineage.root);
      const center=positions.get(lineage.root),extent=Math.max(1,...[...positions.values()].map(x=>Math.abs(x-center)));
      const halfWidth=Math.min(lineage.width*.45,24+rank*6.4);
      for(const node of lineage.nodes){node.targetX=(positions.get(node)-center)/extent*halfWidth;if(immediate)node.x=node.targetX;}
      lineage.root.x=0;lineage.root.targetX=0;
    }
    compact(lineage) {
      if(lineage.nodes.some(n=>n.compacting!==null))return;
      const protectedNodes=[this.focus?.lineage===lineage?this.focus.node:null,lineage.burst?.node].filter(Boolean);
      const candidates=lineage.nodes.filter(n=>n.children.length===2&&n.children.every(c=>!c.children.length&&c.growth===1&&c.age>7&&c.retiring===null)&&
        protectedNodes.every(selected=>!descends(selected,n)));
      const parent=candidates.sort((a,b)=>b.age-a.age)[0];
      if(parent){parent.compacting=this.time;parent.children.forEach(n=>{n.retiring=this.time;});}
    }
    evolve(lineage,target=null,burst=false) {
      const candidates=lineage.nodes.filter(n=>!n.children.length&&n.growth===1&&(burst||n.wait>=n.rest)&&n.y<lineage.reach-14&&
        n.retiring===null&&(burst||n.wakeAt<=this.time)&&(!target||descends(n,target)));
      if(!candidates.length)return false;
      const best=candidates.reduce((best,node)=>{
        const score=node.age*.45+lineage.rng()*4-(node.dormant?9:0)-node.depth*.12;
        return score>best.score ? {node,score} : best;
      },{node:candidates[0],score:-Infinity}).node;
      return this.split(lineage,best,burst);
    }
    setFocus(hit) { this.focus=hit; }
    triggerBurst(hit) {
      if(!hit||hit.kind!=='node'||!this.lineages.includes(hit.lineage)||!hit.lineage.nodes.includes(hit.node)||hit.node.retiring!==null)return false;
      const lineage=hit.lineage,node=hit.node;
      if(!lineage.nodes.some(n=>descends(n,node)&&!n.children.length&&n.retiring===null&&n.y<lineage.reach-14))return false;
      node.emphasis=1;
      lineage.burst={node,elapsed:0,remaining:BURST_DIVISIONS,next:BURST_INTERVAL};
      if(this.evolve(lineage,node,true))lineage.burst.remaining--;
      return true;
    }
    advance(delta) {
      const dt=delta*(this.gentle?.65:1),blend=1-Math.exp(-delta/ .22),burstBlend=1-Math.exp(-delta/ .065),emphasisBlend=1-Math.exp(-delta/ .11);
      this.time+=dt;
      for(const lineage of this.lineages) {
        const target=this.focus?.lineage===lineage ? this.focus.node : null;
        if(lineage.burst){lineage.burst.elapsed+=delta;if(lineage.burst.elapsed>=BURST_DURATION)lineage.burst=null;}
        const burst=lineage.burst,burstWeight=burst?1-ease(clamp((burst.elapsed-.12)/(BURST_DURATION-.12),0,1)):0;
        for(const parent of [...lineage.nodes])if(parent.compacting!==null&&this.time-parent.compacting>=.55) {
          const removed=new Set(parent.children);lineage.nodes=lineage.nodes.filter(n=>!removed.has(n));
          parent.children=[];parent.compacting=null;parent.dormant=true;parent.wait=0;parent.wakeAt=this.time+1.8;this.layout(lineage);
        }
        for(const node of lineage.nodes) {
          node.age+=dt;
          const hoverRate=target&&descends(node,target)?HOVER_RATE:1;
          const clickRate=burst&&descends(node,burst.node)?1+(BURST_RATE-1)*burstWeight:1;
          const rate=Math.max(hoverRate,clickRate);
          if(node.growth<1){node.growth=Math.min(1,node.growth+dt*rate/node.duration);if(node.growth===1)node.wait=0;}
          else node.wait+=dt*rate;
          node.emphasis+=((node===target||node===burst?.node?1:0)-node.emphasis)*emphasisBlend;
          if(node===lineage.root)node.x=0;
          else if((!target||!descends(target,node))&&(!burst||!descends(burst.node,node)))node.x+=(node.targetX-node.x)*(burst&&descends(node,burst.node)?burstBlend:blend);
        }
        if(burst&&burst.remaining>0){
          burst.next-=delta;
          if(burst.next<=0){if(this.evolve(lineage,burst.node,true))burst.remaining--;burst.next=BURST_INTERVAL;}
        }
        lineage.baseline-=dt;
        if(lineage.baseline<=0){const split=this.evolve(lineage);lineage.baseline=split?between(lineage.rng,1.25,2):.28;}
        if(target){lineage.boost-=dt;if(lineage.boost<=0){this.evolve(lineage,target);lineage.boost=.2;}}
        else lineage.boost=0;
      }
    }
    pick(x,y,quietRects=[]) {
      if(quietRects.some(r=>x>=r.left-8&&x<=r.right+8&&y>=r.top-8&&y<=r.bottom+8))return null;
      let best=null,bestScore=130;
      for(const lineage of this.lineages)for(const node of lineage.nodes) {
        if(node.retiring!==null||node.growth<=0)continue;
        const localX=x-lineage.x,localY=y-lineage.y,tip=nodePoint(node);
        const distance=(tip.x-localX)**2+(tip.y-localY)**2;
        const radius=10+node.emphasis*5;
        if(distance<radius*radius&&distance*.55<bestScore){bestScore=distance*.55;best={lineage,node,kind:'node',point:{x:lineage.x+tip.x,y:lineage.y+tip.y}};}
        if(!node.parent||localY<node.parent.y-9||localY>tip.y+9||localX<Math.min(node.parent.x,tip.x)-10||localX>Math.max(node.parent.x,tip.x)+10)continue;
        let previous={x:node.parent.x,y:node.parent.y};
        for(let i=1;i<=12;i++){
          const point=pointOnEdge(node,ease(node.growth)*i/12),near=nearestPoint(localX,localY,previous,point);previous=point;
          if(near.distance<64&&near.distance+12<bestScore){bestScore=near.distance+12;best={lineage,node,kind:'branch',point:{x:lineage.x+near.x,y:lineage.y+near.y}};}
        }
      }
      return best;
    }
  }

  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  const pauseButton=document.querySelector('#tree-pause'),resetButton=document.querySelector('#tree-reset');
  const quietElements=[...document.querySelectorAll('[data-tree-quiet]')];
  const pointer={active:false,x:0,y:0};
  let width=0,height=0,field=null,frame=0,lastTime=0,resizeTimer=0;
  let paused=false,suspended=false,editing=false,quietRects=[];
  try{paused=localStorage.getItem(STORAGE_KEY)==='true';}catch{}
  canvas.setAttribute('data-background-design','anchored-lineages');
  function measureQuietAreas(){
    const boxes=element=>getComputedStyle(element).display==='contents'
      ? [...element.children].flatMap(boxes)
      : [element.getBoundingClientRect()];
    quietRects=quietElements.flatMap(element=>element.classList.contains('site-header')
      ? [...element.children].flatMap(boxes)
      : boxes(element));
  }
  function dot(x,y,radius,color,alpha=1){ctx.globalAlpha=alpha;ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,radius,0,TAU);ctx.fill();}
  function render(){
    if(!field)return;
    ctx.clearRect(0,0,width,height);ctx.save();ctx.beginPath();ctx.rect(0,0,width,height);
    quietRects.forEach(r=>ctx.rect(r.left-8,r.top-8,r.width+16,r.height+16));ctx.clip('evenodd');ctx.lineCap='round';ctx.lineJoin='round';
    for(const lineage of field.lineages){
      ctx.save();ctx.translate(lineage.x,lineage.y);
      for(const node of lineage.nodes){
        if(!node.parent||node.growth<=0)continue;
        const tip=nodePoint(node),selected=field.focus?.lineage===lineage&&field.focus.node===node;
        const family=(field.focus?.lineage===lineage&&descends(node,field.focus.node))||
          (lineage.burst&&descends(node,lineage.burst.node));
        const fade=node.retiring===null?1:1-clamp((field.time-node.retiring)/.55,0,1);
        const opacity=(node.dormant?.38:node.children.length?.6:.78)*fade;
        ctx.globalAlpha=Math.min(.96,opacity+(family?.14:0));ctx.strokeStyle=COLORS[node.color];ctx.lineWidth=selected?2.25:node.depth<3?1.45:1.1;
        ctx.beginPath();ctx.moveTo(node.parent.x,node.parent.y);ctx.bezierCurveTo(tip.ax,tip.ay,tip.dx,tip.dy,tip.x,tip.y);ctx.stroke();
        dot(tip.x,tip.y,node.children.length?1.45:2.6,COLORS[node.color],opacity);
      }
      dot(0,0,4,COLORS[lineage.root.color],.9);dot(0,0,1.65,'#f8fbff',1);
      if(lineage.burst){
        const burst=lineage.burst,node=burst.node,point=nodePoint(node),color=COLORS[node.color];
        const progress=clamp(burst.elapsed/BURST_DURATION,0,1),radius=3+node.emphasis*6.5;
        if(!reduced.matches){
          ctx.globalAlpha=.38*(1-progress);ctx.strokeStyle=color;ctx.lineWidth=1.4;
          ctx.beginPath();ctx.arc(point.x,point.y,9+progress*28,0,TAU);ctx.stroke();
        }
        dot(point.x,point.y,radius+4,color,.1*(1-progress));dot(point.x,point.y,radius,color,.96);dot(point.x,point.y,2,'#fff',1);
      }
      ctx.restore();
    }
    const focus=field.focus;
    if(focus){
      const node=focus.node,point=nodePoint(node),x=focus.lineage.x+point.x,y=focus.lineage.y+point.y;
      const amount=node.emphasis,color=COLORS[node.color],radius=3+amount*6.5;
      dot(x,y,radius+5,color,amount*.12);dot(x,y,radius,color,.96);dot(x,y,1.1+amount*1.5,'#fff',.98);
      if(focus.kind==='branch'&&Math.hypot(x-focus.point.x,y-focus.point.y)>14){dot(focus.point.x,focus.point.y,2.4+amount*3.5,color,.94);dot(focus.point.x,focus.point.y,1,'#fff',1);}
    }
    ctx.restore();
  }
  function canAnimate(){return !paused&&!suspended&&!editing&&!document.hidden;}
  function requestFrame(){if(!frame&&canAnimate())frame=requestAnimationFrame(animate);}
  function updateFocus(){field?.setFocus(pointer.active?field.pick(pointer.x,pointer.y,quietRects):null);}
  function animate(timestamp){
    frame=0;if(!canAnimate()){lastTime=0;return;}
    const interval=1000/(reduced.matches?24:40);
    if(lastTime&&timestamp-lastTime<interval){requestFrame();return;}
    const delta=lastTime?Math.min(timestamp-lastTime,60)/1000:1/40;lastTime=timestamp;
    updateFocus();field.advance(delta);render();requestFrame();
  }
  function refresh(){if(frame)cancelAnimationFrame(frame);frame=0;lastTime=0;updateFocus();render();requestFrame();}
  function clearPointer(){pointer.active=false;field?.setFocus(null);}
  function reset(){
    clearPointer();
    field=new AnchoredField(width,height,reduced.matches,Math.random,TOP_ANCHOR);refresh();
  }
  function resize(){
    const nextWidth=window.innerWidth,nextHeight=window.innerHeight,changed=nextWidth!==width||nextHeight!==height;
    width=nextWidth;height=nextHeight;const ratio=Math.min(window.devicePixelRatio||1,2);
    canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);ctx.setTransform(ratio,0,0,ratio,0,0);measureQuietAreas();
    if(!field||changed)reset();else refresh();
  }
  function syncPauseButton(){
    if(!pauseButton)return;
    pauseButton.setAttribute('aria-pressed',String(paused));pauseButton.setAttribute('aria-label',paused?'Resume background growth':'Pause background growth');pauseButton.title=paused?'Resume growth':'Pause growth';
    pauseButton.innerHTML=paused?'<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m9 6 9 6-9 6Z"/></svg>':'<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M9 6v12M15 6v12"/></svg>';
  }
  pauseButton?.addEventListener('click',()=>{paused=!paused;clearPointer();try{localStorage.setItem(STORAGE_KEY,String(paused));}catch{}syncPauseButton();refresh();});
  resetButton?.addEventListener('click',reset);
  document.addEventListener('visibilitychange',()=>{clearPointer();refresh();});
  window.addEventListener('pagehide',()=>{suspended=true;clearPointer();refresh();});
  window.addEventListener('pageshow',()=>{suspended=false;refresh();});
  function pointerMove(event){
    pointer.active=event.isPrimary!==false&&event.pointerType!=='touch'&&!event.target?.closest?.('a, button, input, textarea, select');
    pointer.x=event.clientX;pointer.y=event.clientY;updateFocus();
  }
  window.addEventListener('pointermove',pointerMove,{passive:true});window.addEventListener('pointerover',pointerMove,{passive:true});
  window.addEventListener('click',event=>{
    if(!canAnimate()||event.button!==0||event.target?.closest?.('a, button, input, textarea, select, summary, [contenteditable="true"]'))return;
    const hit=field.pick(event.clientX,event.clientY,quietRects);
    if(field.triggerBurst(hit)){render();requestFrame();}
  });
  document.documentElement.addEventListener('pointerleave',clearPointer,{passive:true});window.addEventListener('blur',clearPointer);
  window.addEventListener('scroll',()=>{clearPointer();measureQuietAreas();render();},{passive:true});
  window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(resize,100);},{passive:true});
  reduced.addEventListener('change',reset);
  if(window.ResizeObserver)new ResizeObserver(()=>{measureQuietAreas();render();}).observe(document.body);
  if(window.MutationObserver)new MutationObserver(()=>{editing=document.body.classList.contains('is-editing');clearPointer();refresh();}).observe(document.body,{attributes:true,attributeFilter:['class']});
  editing=document.body.classList.contains('is-editing');syncPauseButton();resize();
})();
