(() => {
  const canvas=document.getElementById('game'),ctx=canvas.getContext('2d'),W=canvas.width,H=canvas.height;
  const $=id=>document.getElementById(id),cover=$('cover'),world={w:1900,h:1420},keys=new Set();
  const player={x:950,y:710,speed:143,hp:5,wood:0,berries:0,flares:0,shove:0,invuln:0,facing:0};
  let trees=[],supplies=[],fires=[],ghosts=[],motes=[],running=false,ended=false,won=false,lastFrame=0,day=0,phaseTime=0,toastTimer=0,soundOn=false,audioContext;
  const DAY_LENGTH=33,NIGHT_LENGTH=19,TOTAL_DAYS=4,CYCLE=DAY_LENGTH+NIGHT_LENGTH;
  const cap=(n,a,b)=>Math.max(a,Math.min(b,n));
  function seeded(seed){let n=seed>>>0;return()=>{n=(n*1664525+1013904223)>>>0;return n/4294967296;};}
  function reset(){
    const rand=seeded(19871014);trees=[];supplies=[];fires=[];ghosts=[];motes=[];
    Object.assign(player,{x:950,y:710,hp:5,wood:0,berries:0,flares:0,shove:0,invuln:0,facing:0});day=0;phaseTime=0;ended=false;won=false;
    for(let i=0;i<145;i++){const x=35+rand()*(world.w-70),y=35+rand()*(world.h-70);if(Math.hypot(x-player.x,y-player.y)<115)continue;trees.push({x,y,size:19+rand()*20,hue:Math.floor(rand()*4),seed:rand()});}
    const types=['wood','wood','wood','berry','berry','flare'];
    for(let i=0;i<73;i++){const x=48+rand()*(world.w-96),y=48+rand()*(world.h-96);if(Math.hypot(x-player.x,y-player.y)<90)continue;supplies.push({x,y,type:types[Math.floor(rand()*types.length)],seed:rand(),taken:false});}
    supplies.push({x:1005,y:720,type:'wood',seed:.1,taken:false},{x:888,y:680,type:'wood',seed:.2,taken:false},{x:920,y:765,type:'berry',seed:.3,taken:false});
    updateUI();$('statusText').textContent='— WAITING FOR DUSK';$('fieldNote').textContent='The trees here grow in circles. Nobody planted them. Nobody remembers them being here.';
    $('nightList').querySelectorAll('.night-dot').forEach((el,i)=>el.className='night-dot'+(i===0?' active':''));cover.classList.remove('hidden');
    cover.querySelector('.cover-kicker').innerHTML='<span>✳</span> EMERGENCY BROADCAST · 10/14/87';cover.querySelector('h2').innerHTML='They only come<br>after <em>dark.</em>';
    cover.querySelector('p').textContent='Find supplies. Build a fire. Make it through four nights and reach the ranger road.';$('startButton').textContent='ENTER THE WOODS ↗';running=false;draw(0);
  }
  function begin(){if(ended)reset();running=true;ended=false;lastFrame=performance.now();cover.classList.add('hidden');$('statusText').textContent='— DAYLIGHT, FOR NOW';showToast('Stay close to the clearing.');}
  function nightNow(){return phaseTime>=DAY_LENGTH;}
  function dayNumber(){return Math.min(TOTAL_DAYS,day+1);}
  function camera(){return{x:cap(player.x-W/2,0,world.w-W),y:cap(player.y-H/2,0,world.h-H)};}
  function showToast(message){const el=$('toast');el.textContent=message;el.classList.add('show');toastTimer=2.2;}
  function nearestSupply(){let best=null,distance=43;for(const s of supplies)if(!s.taken){const d=Math.hypot(s.x-player.x,s.y-player.y);if(d<distance){best=s;distance=d;}}return best;}
  function gather(){
    if(!running||ended)return;const s=nearestSupply();
    if(s){if(player.wood+player.berries+player.flares>=9){showToast('Your pack is full. Leave something behind.');return;}s.taken=true;
      if(s.type==='wood'){player.wood++;showToast('Dry timber · good firewood.');sound(210);}if(s.type==='berry'){player.berries++;showToast('Red berries · one bite restores you.');sound(360);}if(s.type==='flare'){player.flares++;showToast('Old flare · a light in the dark.');sound(270);}updateUI();return;}
    if(player.berries&&player.hp<5){player.berries--;player.hp++;showToast('A little better. Keep moving.');sound(420);updateUI();}
    else showToast(player.berries?'Nothing close by. You can eat berries when hurt.':'Nothing close enough to gather.');
  }
  function buildFire(){if(!running||ended)return;if(player.wood<3){showToast('A fire needs 3 pieces of dry timber.');return;}
    const x=player.x+Math.cos(player.facing)*28,y=player.y+Math.sin(player.facing)*28;player.wood-=3;fires.push({x,y,age:0,radius:116});showToast('Fire lit. Keep the things out of its glow.');sound(170);updateUI();}
  function shove(){if(!running||ended)return;if(player.shove>0){showToast(`Catch your breath · ${Math.ceil(player.shove)}s`);return;}
    if(player.flares>0){player.flares--;player.shove=1.8;for(const g of ghosts){if(Math.hypot(g.x-player.x,g.y-player.y)<220){const a=Math.atan2(g.y-player.y,g.x-player.x);g.vx+=Math.cos(a)*460;g.vy+=Math.sin(a)*460;g.stun=1.4;}}burst(player.x,player.y,'#f4c278',38);showToast('FLARE! The woods recoil from the light.');sound(780);updateUI();}
    else{player.shove=4.8;for(const g of ghosts){if(Math.hypot(g.x-player.x,g.y-player.y)<76){const a=Math.atan2(g.y-player.y,g.x-player.x);g.vx+=Math.cos(a)*300;g.vy+=Math.sin(a)*300;g.stun=.65;}}burst(player.x,player.y,'#d6dca5',17);showToast('You shove into the dark.');sound(115);updateUI();}}
  function sound(freq){if(!soundOn)return;try{audioContext||=new(window.AudioContext||window.webkitAudioContext)();const o=audioContext.createOscillator(),g=audioContext.createGain();o.type='triangle';o.frequency.value=freq;g.gain.setValueAtTime(.055,audioContext.currentTime);g.gain.exponentialRampToValueAtTime(.001,audioContext.currentTime+.13);o.connect(g);g.connect(audioContext.destination);o.start();o.stop(audioContext.currentTime+.14);}catch(_){}}
  function burst(x,y,color,count){for(let i=0;i<count;i++){const a=Math.random()*Math.PI*2,s=35+Math.random()*140;motes.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,life:.3+Math.random()*.55,color});}}
  function spawnGhost(){const a=Math.random()*Math.PI*2,d=390+Math.random()*180;ghosts.push({x:cap(player.x+Math.cos(a)*d,25,world.w-25),y:cap(player.y+Math.sin(a)*d,25,world.h-25),vx:0,vy:0,speed:30+day*4+Math.random()*14,attack:0,stun:0,phase:Math.random()*6.28,kind:Math.random()<.58?'wisp':'stag'});}
  function update(dt){if(!running||ended)return;phaseTime+=dt;player.shove=Math.max(0,player.shove-dt);player.invuln=Math.max(0,player.invuln-dt);
    if(toastTimer>0&&(toastTimer-=dt)<=0)$('toast').classList.remove('show');
    if(phaseTime>=CYCLE){phaseTime-=CYCLE;day++;ghosts.length=0;if(day>=TOTAL_DAYS){finish(true);return;}showToast(`First light. Night ${day+1} is coming.`);sound(520);$('fieldNote').textContent=['At dawn, their footprints stop where the sunlight starts.','The radio still has power. It only plays your name.','There used to be a road here. The map insists.'][day-1];}
    const isNight=nightNow();
    const turn=(keys.has('arrowright')||keys.has('turnright')?1:0)-(keys.has('arrowleft')||keys.has('turnleft')?1:0);
    player.facing+=turn*2.15*dt;
    let forward=(keys.has('w')||keys.has('arrowup')?1:0)-(keys.has('s')||keys.has('arrowdown')?1:0);
    let strafe=(keys.has('d')?1:0)-(keys.has('a')?1:0);
    const len=Math.hypot(forward,strafe)||1;forward/=len;strafe/=len;
    const speed=player.speed*(isNight?.94:1),fx=Math.cos(player.facing),fy=Math.sin(player.facing);
    player.x=cap(player.x+(fx*forward-fy*strafe)*speed*dt,15,world.w-15);player.y=cap(player.y+(fy*forward+fx*strafe)*speed*dt,15,world.h-15);
    for(const t of trees){const ox=player.x-t.x,oy=player.y-(t.y+t.size*.22),d=Math.hypot(ox,oy),min=t.size*.34+8;if(d<min&&d>0){player.x+=ox/d*(min-d);player.y+=oy/d*(min-d);}}
    for(const f of fires)f.age+=dt;
    if(isNight){if(ghosts.length<2+day&&Math.random()<dt*(.15+day*.08))spawnGhost();for(const g of ghosts){g.phase+=dt*2.2;g.attack=Math.max(0,g.attack-dt);g.stun=Math.max(0,g.stun-dt);
      if(g.stun<=0){let gx=player.x-g.x,gy=player.y-g.y,d=Math.hypot(gx,gy)||1,afraid=false;for(const f of fires)if(Math.hypot(g.x-f.x,g.y-f.y)<f.radius){afraid=true;gx=g.x-f.x;gy=g.y-f.y;d=Math.hypot(gx,gy)||1;break;}g.vx+=gx/d*g.speed*(afraid?-1:1)*dt*2.3;g.vy+=gy/d*g.speed*(afraid?-1:1)*dt*2.3;const v=Math.hypot(g.vx,g.vy),max=afraid?115:g.speed;if(v>max){g.vx=g.vx/v*max;g.vy=g.vy/v*max;}}
      g.x+=g.vx*dt;g.y+=g.vy*dt;g.vx*=Math.pow(.72,dt);g.vy*=Math.pow(.72,dt);if(Math.hypot(g.x-player.x,g.y-player.y)<22&&g.attack<=0&&player.invuln<=0){player.hp--;player.invuln=1.35;g.attack=1.1;burst(player.x,player.y,'#d69d8a',13);showToast('Something found you. Keep moving!');sound(75);updateUI();if(player.hp<=0){finish(false);return;}}}}
    else ghosts.length=0;for(const m of motes){m.x+=m.vx*dt;m.y+=m.vy*dt;m.life-=dt;m.vx*=.94;m.vy*=.94;}motes=motes.filter(m=>m.life>0);updateUI();}
  function updateUI(){const night=nightNow(),remain=night?NIGHT_LENGTH-(phaseTime-DAY_LENGTH):DAY_LENGTH-phaseTime;$('phaseLabel').textContent=night?'NIGHT · STAY IN THE LIGHT':(running?'DAYLIGHT · GATHER WHAT YOU CAN':'BEFORE NIGHTFALL');$('phaseTime').textContent=running?`00:${String(Math.max(0,Math.ceil(remain))).padStart(2,'0')}`:'— — : — —';$('dayBadge').innerHTML=`${night?'NIGHT':'DAY'}<br><b>${String(dayNumber()).padStart(2,'0')}</b>`;
    const progress=night?(phaseTime-DAY_LENGTH)/NIGHT_LENGTH:phaseTime/DAY_LENGTH;$('phaseProgress').style.width=`${Math.max(0,progress*100)}%`;$('progressText').textContent=`${Math.floor(progress*100)}%`;$('healthPips').querySelectorAll('i').forEach((el,i)=>el.classList.toggle('empty',i>=player.hp));
    $('woodCount').textContent=player.wood;$('berryCount').textContent=player.berries;$('flareCount').textContent=player.flares;$('packCount').textContent=`${player.wood+player.berries+player.flares} / 9`;$('statusText').textContent=night?'— SOMETHING IS MOVING':(running?'— DAYLIGHT, FOR NOW':'— WAITING FOR DUSK');
    $('nightList').querySelectorAll('.night-dot').forEach((el,i)=>el.className='night-dot'+(i<day?' done':i===day?' active':''));$('nightList').querySelector('.night-caption').textContent=`${Math.max(0,TOTAL_DAYS-day)} NIGHT${TOTAL_DAYS-day===1?'':'S'} LEFT`;$('coords').textContent=`N 41°${String(Math.max(0,Math.min(59,Math.floor(52+(player.y-710)/100)))).padStart(2,'0')}' · W 123°${String(Math.max(0,Math.min(59,Math.floor(14+(player.x-950)/100)))).padStart(2,'0')}'`;}
  function finish(win){ended=true;running=false;won=win;cover.classList.remove('hidden');cover.querySelector('.cover-kicker').innerHTML=win?'<span>✳</span> MORNING BROADCAST · 10/18/87':'<span>✳</span> SIGNAL LOST · BLACKWOOD FOREST';cover.querySelector('h2').innerHTML=win?'You made it<br>to <em>morning.</em>':'The forest<br>keeps <em>you.</em>';cover.querySelector('p').textContent=win?'Four nights behind you. The ranger road is real after all. You do not look back.':'Your signal disappeared somewhere between the trees. The woods are quiet again.';$('startButton').textContent=win?'WALK OUT ↗':'TRY ANOTHER NIGHT ↗';$('statusText').textContent=win?'— SIGNAL FOUND':'— NO SIGNAL';sound(win?620:65);}
  function draw(now){
    ctx.imageSmoothingEnabled=false;
    const night=running&&nightNow(),dusk=running?(night?1:cap((phaseTime-22)/11,0,.6)):.18;
    const horizon=H*.47,focal=H*.82,fx=Math.cos(player.facing),fy=Math.sin(player.facing);
    const sky=ctx.createLinearGradient(0,0,0,horizon);sky.addColorStop(0,night?'#090f15':'#7c826c');sky.addColorStop(1,night?'#1a211e':'#c0a77a');ctx.fillStyle=sky;ctx.fillRect(0,0,W,horizon);
    const ground=ctx.createLinearGradient(0,horizon,0,H);ground.addColorStop(0,night?'#151d1a':'#414936');ground.addColorStop(1,night?'#080d0c':'#202b1d');ctx.fillStyle=ground;ctx.fillRect(0,horizon,W,H-horizon);
    if(dusk&&!night){ctx.fillStyle=`rgba(14,18,22,${dusk*.56})`;ctx.fillRect(0,0,W,H);}
    ctx.fillStyle=night?'rgba(3,6,12,.48)':'rgba(24,34,25,.13)';ctx.fillRect(0,horizon-4,W,8);
    for(let i=1;i<12;i++){const y=horizon+(H-horizon)*i*i/144;ctx.strokeStyle=night?'rgba(110,126,101,.07)':'rgba(198,180,132,.09)';ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke();}
    const objects=[];
    const add=(type,o)=>{const dx=o.x-player.x,dy=o.y-player.y,depth=dx*fx+dy*fy,side=-dx*fy+dy*fx;if(depth>12&&depth<790&&Math.abs(side)<depth*1.3+45)objects.push({type,o,depth,side});};
    for(const t of trees)add('tree',t);for(const s of supplies)if(!s.taken)add('supply',s);for(const f of fires)add('fire',f);for(const g of ghosts)add('ghost',g);
    objects.sort((a,b)=>b.depth-a.depth);
    const projected=[];
    for(const it of objects){
      const {type,o,depth,side}=it,scale=focal/depth,x=W/2+side*scale,base=horizon+24*scale;
      if(x<-100||x>W+100||base<horizon-20||base>H+150)continue;
      projected.push({type,o,depth,x,base,scale});
      const fog=cap(1-depth/920,.12,.9);ctx.globalAlpha=fog;
      if(type==='tree'){
        const w=Math.max(2,o.size*1.18*scale),h=Math.max(5,105*scale),top=base-h;
        ctx.fillStyle=night?'#18241e':['#354431','#3d4931','#34432e','#414a32'][o.hue];ctx.fillRect(x-w*.08,top+h*.47,w*.16,h*.53);
        ctx.fillStyle=night?'#17241e':['#2b402c','#34472f','#30432e','#394832'][o.hue];
        ctx.beginPath();ctx.moveTo(x,top);ctx.lineTo(x-w*.52,top+h*.48);ctx.lineTo(x-w*.32,top+h*.43);ctx.lineTo(x-w*.72,top+h*.77);ctx.lineTo(x-w*.42,top+h*.72);ctx.lineTo(x-w*.9,base);ctx.lineTo(x+w*.9,base);ctx.lineTo(x+w*.42,top+h*.72);ctx.lineTo(x+w*.72,top+h*.77);ctx.lineTo(x+w*.32,top+h*.43);ctx.lineTo(x+w*.52,top+h*.48);ctx.closePath();ctx.fill();
        ctx.fillStyle='rgba(151,159,105,.16)';ctx.fillRect(x-w*.34,top+h*.42,Math.max(1,w*.15),Math.max(1,h*.08));
      }else if(type==='supply'&&depth<300){
        const size=Math.max(2,7*scale),y=base-size;
        ctx.fillStyle=o.type==='berry'?'#9b514d':o.type==='flare'?'#bf8052':'#a98453';ctx.fillRect(x-size*.55,y,size*1.1,size*.55);
        ctx.fillStyle='#d2bc87';ctx.fillRect(x-size*.35,y,size*.18,Math.max(1,size*.16));
      }else if(type==='fire'){
        const size=Math.max(2,12*scale),flick=Math.sin(now*13+o.x)*size*.18;
        ctx.fillStyle='#63452f';ctx.fillRect(x-size,base-size*.35,size*2,size*.38);
        ctx.fillStyle='#ed9045';ctx.fillRect(x-size*.28,base-size-flick,size*.56,size);
        ctx.fillStyle='#ffe0a0';ctx.fillRect(x-size*.1,base-size*.76-flick,size*.2,size*.56);
      }else if(type==='ghost'){
        const size=Math.max(3,20*scale),b=Math.sin(now*3+o.phase)*size*.12;
        ctx.fillStyle=o.kind==='wisp'?'rgba(157,205,186,.82)':'rgba(130,155,136,.86)';
        ctx.beginPath();ctx.ellipse(x,base-size*.62+b,size*.48,size*.58,0,0,Math.PI*2);ctx.fill();
        ctx.fillStyle='#162523';ctx.fillRect(x-size*.2,base-size*.76+b,size*.1,size*.11);ctx.fillRect(x+size*.1,base-size*.76+b,size*.1,size*.11);
      }
      ctx.globalAlpha=1;
    }
    if(night){
      const shade=ctx.createLinearGradient(0,0,0,H);shade.addColorStop(0,'rgba(3,7,14,.62)');shade.addColorStop(.55,'rgba(4,8,13,.44)');shade.addColorStop(1,'rgba(2,5,8,.7)');ctx.fillStyle=shade;ctx.fillRect(0,0,W,H);
      for(const p of projected)if(p.type==='fire'||p.type==='ghost'){
        const radius=p.type==='fire'?Math.min(190,44*p.scale):Math.min(95,18*p.scale);if(radius<2)continue;
        const glow=ctx.createRadialGradient(p.x,p.base-radius*.45,1,p.x,p.base-radius*.45,radius);glow.addColorStop(0,p.type==='fire'?'rgba(255,158,76,.32)':'rgba(138,205,185,.13)');glow.addColorStop(1,'rgba(255,130,60,0)');ctx.fillStyle=glow;ctx.fillRect(p.x-radius,p.base-radius*1.5,radius*2,radius*2);
      }
    }
    const bob=Math.sin(now*8)*(keys.size?2:0),handY=H-22+bob;
    ctx.fillStyle='#202a27';ctx.fillRect(W*.34,handY-42,W*.12,72);ctx.fillRect(W*.54,handY-42,W*.12,72);
    ctx.fillStyle='#53604c';ctx.fillRect(W*.37,handY-40,W*.07,45);ctx.fillRect(W*.56,handY-40,W*.07,45);
    ctx.fillStyle='#a88b68';ctx.fillRect(W*.43,handY-21,W*.07,22);ctx.fillRect(W*.51,handY-21,W*.07,22);
    ctx.strokeStyle='rgba(227,220,184,.62)';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(W/2-7,H/2);ctx.lineTo(W/2-2,H/2);ctx.moveTo(W/2+2,H/2);ctx.lineTo(W/2+7,H/2);ctx.moveTo(W/2,H/2-7);ctx.lineTo(W/2,H/2-2);ctx.moveTo(W/2,H/2+2);ctx.lineTo(W/2,H/2+7);ctx.stroke();
    const near=nearestSupply();if(running&&near){const dx=near.x-player.x,dy=near.y-player.y,depth=dx*fx+dy*fy,side=-dx*fy+dy*fx;if(depth>0){ctx.fillStyle='rgba(239,215,164,.85)';ctx.font='11px monospace';ctx.textAlign='center';ctx.fillText(depth<72?'[ E ]':'·',W/2+side/depth*focal,H/2+22);}}
    const vignette=ctx.createRadialGradient(W/2,H/2,H*.18,W/2,H/2,H*.82);vignette.addColorStop(0,'rgba(0,0,0,0)');vignette.addColorStop(1,'rgba(2,7,6,.58)');ctx.fillStyle=vignette;ctx.fillRect(0,0,W,H);
    ctx.fillStyle='rgba(185,206,151,.035)';for(let y=1;y<H;y+=4)ctx.fillRect(0,y,W,1);
    if(!running){ctx.fillStyle='rgba(7,14,10,.16)';ctx.fillRect(0,0,W,H);}
  }
  function drawTree(x,y,t){const s=t.size,greens=['#31472f','#3a4d31','#344832','#405137'],leaf=greens[t.hue];ctx.fillStyle='rgba(9,17,11,.34)';ctx.fillRect(x-s*.62,y+s*.15,s*1.28,7);ctx.fillStyle='#4b3928';ctx.fillRect(x-s*.18,y-s*.08,s*.36,s*.61);ctx.fillStyle='#705239';ctx.fillRect(x-s*.12,y,s*.13,s*.35);ctx.fillStyle=leaf;ctx.fillRect(x-s*.58,y-s*.9,s*1.16,s*.79);ctx.fillRect(x-s*.76,y-s*.55,s*1.52,s*.45);ctx.fillRect(x-s*.43,y-s*1.12,s*.86,s*.24);ctx.fillStyle=t.hue%2?'#51603a':'#4a5a36';ctx.fillRect(x-s*.44,y-s*.72,s*.25,s*.11);ctx.fillRect(x+s*.18,y-s*.4,s*.27,s*.12);ctx.fillRect(x-s*.1,y-s*1,s*.19,s*.1);ctx.fillStyle='#293d2b';ctx.fillRect(x-s*.62,y-s*.12,s*.18,s*.12);ctx.fillRect(x+s*.43,y-s*.21,s*.19,s*.12);}
  function drawSupply(x,y,s,now){const b=Math.sin(now*3+s.seed*10)*1.3;ctx.fillStyle='rgba(8,14,9,.35)';ctx.fillRect(x-7,y+3,15,4);if(s.type==='wood'){ctx.fillStyle='#806040';ctx.fillRect(x-8,y-7+b,16,6);ctx.fillStyle='#b48a58';ctx.fillRect(x-7,y-7+b,10,2);ctx.fillStyle='#513e2c';ctx.fillRect(x+4,y-7+b,4,6);}if(s.type==='berry'){ctx.fillStyle='#526044';ctx.fillRect(x-7,y-8+b,14,8);ctx.fillStyle='#b75d58';ctx.fillRect(x-4,y-8+b,4,4);ctx.fillRect(x+2,y-6+b,4,4);ctx.fillStyle='#df9781';ctx.fillRect(x-3,y-8+b,2,2);}if(s.type==='flare'){ctx.fillStyle='#889070';ctx.fillRect(x-4,y-11+b,8,13);ctx.fillStyle='#c37e52';ctx.fillRect(x-4,y-11+b,8,4);ctx.fillStyle='#d2c49b';ctx.fillRect(x-2,y-5+b,4,2);}}
  function drawFire(x,y,f,now){const flick=Math.sin(now*12+f.x)*2;ctx.fillStyle='rgba(7,12,9,.45)';ctx.fillRect(x-17,y+3,36,7);ctx.fillStyle='#503e2b';ctx.fillRect(x-13,y-2,26,6);ctx.fillStyle='#91623d';ctx.fillRect(x-11,y-3,22,3);ctx.fillStyle='#ec984e';ctx.fillRect(x-5,y-14-flick,10,13);ctx.fillStyle='#ffd38a';ctx.fillRect(x-3,y-11-flick,6,9);ctx.fillStyle='#fff0c1';ctx.fillRect(x-1,y-7-flick,3,6);}
  function drawPlayer(x,y,now){if(player.invuln>0&&Math.floor(now*13)%2===0)return;ctx.fillStyle='rgba(4,8,7,.5)';ctx.fillRect(x-8,y+5,16,4);ctx.fillStyle='#323d36';ctx.fillRect(x-6,y-2,12,11);ctx.fillStyle='#b99a72';ctx.fillRect(x-5,y-10,10,9);ctx.fillStyle='#7b4938';ctx.fillRect(x-5,y-11,10,4);ctx.fillStyle='#d4a976';ctx.fillRect(x-6,y-2,3,6);ctx.fillRect(x+3,y-2,3,6);ctx.fillStyle='#252b26';ctx.fillRect(x-5,y+7,4,4);ctx.fillRect(x+2,y+7,4,4);ctx.fillStyle='#eee1b9';ctx.fillRect(x+2,y-7,2,2);if(!nightNow()){ctx.fillStyle='rgba(244,205,137,.12)';ctx.beginPath();ctx.arc(x,y,23,0,Math.PI*2);ctx.fill();}}
  function drawGhost(x,y,g,now){const b=Math.sin(now*3+g.phase)*4,a=.72+Math.sin(now*4+g.phase)*.13;ctx.save();ctx.globalAlpha=a;ctx.fillStyle='rgba(140,193,177,.12)';ctx.beginPath();ctx.arc(x,y-9+b,21,0,Math.PI*2);ctx.fill();if(g.kind==='wisp'){ctx.fillStyle='#a5d0be';ctx.fillRect(x-7,y-17+b,14,17);ctx.fillRect(x-10,y-12+b,20,10);ctx.fillStyle='#c5dec6';ctx.fillRect(x-4,y-14+b,8,8);ctx.fillStyle='#283c3a';ctx.fillRect(x-3,y-11+b,2,3);ctx.fillRect(x+2,y-11+b,2,3);ctx.fillStyle='rgba(139,190,178,.65)';ctx.fillRect(x-6,y+b,4,10);ctx.fillRect(x+2,y+b,4,8);}else{ctx.fillStyle='#829b88';ctx.fillRect(x-10,y-15+b,20,15);ctx.fillRect(x-13,y-13+b,6,5);ctx.fillRect(x+7,y-13+b,6,5);ctx.fillStyle='#c5d2af';ctx.fillRect(x-10,y-19+b,4,9);ctx.fillRect(x+6,y-19+b,4,9);ctx.fillStyle='#182a2a';ctx.fillRect(x-5,y-11+b,3,3);ctx.fillRect(x+3,y-11+b,3,3);ctx.fillStyle='#718a7d';ctx.fillRect(x-7,y+b,5,8);ctx.fillRect(x+2,y+b,5,8);}ctx.restore();}
  function bind(){
    const movement={up:'w',down:'s',left:'turnleft',right:'turnright'};
    document.addEventListener('keydown',e=>{const key=e.key.toLowerCase();if(['arrowup','arrowdown','arrowleft','arrowright',' '].includes(key))e.preventDefault();if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(key))keys.add(key);if(e.repeat)return;if(key==='e')gather();if(key==='f')buildFire();if(key===' ')shove();});
    document.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur',()=>keys.clear());
    $('startButton').addEventListener('click',begin);
    $('restartButton').addEventListener('click',()=>{reset();begin();});
    $('soundToggle').addEventListener('click',()=>{soundOn=!soundOn;$('soundToggle').innerHTML=`♫ <span>SOUND ${soundOn?'ON':'OFF'}</span>`;if(soundOn)sound(440);});
    $('mobileGather').addEventListener('click',gather);$('mobileFire').addEventListener('click',buildFire);$('mobileShove').addEventListener('click',shove);
    document.querySelectorAll('.mobile-pad [data-dir]').forEach(button=>{
      const key=movement[button.dataset.dir];
      button.addEventListener('pointerdown',e=>{e.preventDefault();button.setPointerCapture(e.pointerId);keys.add(key);});
      const release=e=>{e.preventDefault();keys.delete(key);};
      button.addEventListener('pointerup',release);button.addEventListener('pointercancel',release);button.addEventListener('lostpointercapture',()=>keys.delete(key));
    });
    let dragX=null;
    canvas.addEventListener('click',()=>{if(running&&canvas.requestPointerLock)canvas.requestPointerLock();});
    canvas.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'&&document.pointerLockElement!==canvas)dragX=e.clientX;});
    window.addEventListener('pointerup',()=>{dragX=null;});
    document.addEventListener('mousemove',e=>{
      if(!running)return;
      if(document.pointerLockElement===canvas)player.facing+=e.movementX*.0028;
      else if(dragX!==null){player.facing+=(e.clientX-dragX)*.006;dragX=e.clientX;}
    });
  }
  function frame(now){
    const mobile=matchMedia('(max-width:760px)').matches;
    const lowEnd=(navigator.deviceMemory&&navigator.deviceMemory<=4)||(navigator.hardwareConcurrency&&navigator.hardwareConcurrency<=4);
    const fps=running?(mobile||lowEnd?30:60):15,interval=1000/fps;
    if(lastFrame&&now-lastFrame<interval){requestAnimationFrame(frame);return;}
    const dt=lastFrame?Math.min((now-lastFrame)/1000,.05):0;lastFrame=now;update(dt);draw(now/1000);requestAnimationFrame(frame);
  }
  bind();reset();requestAnimationFrame(frame);
})();
