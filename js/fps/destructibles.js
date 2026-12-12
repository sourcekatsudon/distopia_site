import * as THREE from '../../vendor/three.module.js';
import {createBreachFX} from './breach-fx.js';
import {ENVIRONMENT_HP,damageState} from './campaign.js';
export function createDestructibles(scene,{quality='high',ledger=new Map(),motion=()=>true,onLand=()=>{},onBreach=()=>{},onDestroy=()=>{}}={}){
 const root=new THREE.Group();root.name='damageable infrastructure';scene.add(root);const objects=new Map(),geos=[],mats=[],instances=[],low=quality==='low';let dead=false,seed=1701,cursor=0;
 const fx=createBreachFX(root,low,motion,onLand);
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296),G=g=>(geos.push(g),g),M=p=>{const m=new THREE.MeshStandardMaterial(p);mats.push(m);return m;};
 const steel=M({color:0x35424c,metalness:.78,roughness:.6}),edge=M({color:0x788995,metalness:.86,roughness:.4}),frame=M({color:0x0d1720,metalness:.75,roughness:.65}),warning=M({color:0x9c712d,metalness:.5,roughness:.65}),hot=M({color:0x270b10,emissive:0xff271c,emissiveIntensity:1.8,roughness:.5});
 const box=G(new THREE.BoxGeometry(1,1,1)),cylinder=G(new THREE.CylinderGeometry(.5,.5,1,low?8:16)),ring=G(new THREE.TorusGeometry(.40,.025,5,low?14:24));
 function mesh(parent,g,m,x,y,z,sx,sy,sz){const o=new THREE.Mesh(g,m);o.position.set(x,y,z);o.scale.set(sx,sy,sz);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o;}
 const scarGeo=G(new THREE.BufferGeometry());scarGeo.setAttribute('position',new THREE.Float32BufferAttribute([-.18,.24,.53,.06,.05,.53,.06,.05,.53,-.02,-.10,.53,-.02,-.10,.53,.21,-.28,.53,-.15,-.14,.53,.19,.09,.53],3));const scarMat=new THREE.LineBasicMaterial({color:0xff7138,transparent:true,opacity:.85,toneMapped:false});mats.push(scarMat);
 function build(d){const group=new THREE.Group();group.position.set(d.position.x,d.position.y,d.position.z);root.add(group);
  if(['wall','panel','barrier'].includes(d.type)){
    const max=ENVIRONMENT_HP[d.type],state=ledger.get(d.id)||{hp:max,max};
    ledger.set(d.id,state);
    const o={d,group,state};
    fx.attach(o);objects.set(d.id,o);apply(o);return o;
  }
  const s=d.size,body=mesh(group,d.type==='generator'?cylinder:box,frame,0,0,0,s.x*.90,s.y*.94,s.z*.90),plates=[];
  for(const side of [-1,1])for(const x of [-.25,.25])plates.push(mesh(group,box,steel,x*s.x,0,side*s.z*.5,s.x*.47,s.y*.94,.055));
  for(const x of [-.48,.48])mesh(group,box,edge,x*s.x,0,0,.055,s.y,s.z);for(const y of [-.47,.47])mesh(group,box,edge,0,y*s.y,0,s.x,.055,s.z);
  for(const side of [-1,1]){mesh(group,box,warning,0,-s.y*.27,side*(s.z*.5+.04),s.x*.75,.10,.025);for(let i=0;i<3;i++)mesh(group,box,frame,(i-1)*s.x*.2,0,side*(s.z*.5+.04),.025,s.y*.75,.03);}
  const core=mesh(group,d.type==='generator'?cylinder:box,hot,0,0,0,s.x*.36,s.y*.65,s.z*.36);if(d.type==='generator')for(const y of[-.3,.3]){const r=mesh(group,ring,edge,0,s.y*y,0,s.x,1,s.z);r.rotation.x=Math.PI/2;}
  const wreck=mesh(group,box,frame,0,-s.y*.5+.05,0,s.x*.85,.10,s.z*.85);const state=ledger.get(d.id)||{hp:ENVIRONMENT_HP[d.type]||160,max:ENVIRONMENT_HP[d.type]||160};ledger.set(d.id,state);const scar=new THREE.LineSegments(scarGeo,scarMat);scar.scale.set(s.x,s.y,s.z);group.add(scar);const o={d,group,body,plates,core,wreck,scar,state,phase:''};objects.set(d.id,o);apply(o);return o;
 }
 function apply(o){const phase=damageState(o.state.hp,o.state.max);o.phase=o.grid&&phase==='INTACT'&&o.state.hp<o.state.max?'DAMAGED':phase;o.d.collider.enabled=phase!=='DESTROYED';if(o.grid)return;o.group.traverse(m=>{if(m.isMesh)m.visible=phase!=='DESTROYED';});o.wreck.visible=true;o.body.visible=phase==='INTACT'||phase==='DAMAGED';o.scar.visible=phase==='DAMAGED'||phase==='CRITICAL';o.core.visible=phase==='CRITICAL'||(o.d.type==='generator'&&phase!=='DESTROYED');o.plates.forEach((m,i)=>m.visible=phase==='INTACT'||(phase==='DAMAGED'?i!==2:phase==='CRITICAL'?i===0:false));}
 const shardGeo=G(new THREE.IcosahedronGeometry(.14,0)),shardMat=M({color:0x78828c,metalness:.85,roughness:.45}),cap=low?48:128,shards=new THREE.InstancedMesh(shardGeo,shardMat,cap);shards.instanceMatrix.setUsage(THREE.DynamicDrawUsage);shards.frustumCulled=false;root.add(shards);instances.push(shards);const debris=Array.from({length:cap},()=>({life:0,x:0,y:0,z:0,vx:0,vy:0,vz:0,rx:0,ry:0,spin:0,size:1})),dummy=new THREE.Object3D(),color=new THREE.Color();
 for(let i=0;i<cap;i++){dummy.scale.setScalar(0);dummy.updateMatrix();shards.setMatrixAt(i,dummy.matrix);shards.setColorAt(i,color.setHex(0x65717c));}
 function shatter(position,power=1,count=low?5:12){for(let i=0;i<count;i++){const s=debris[cursor];s.life=3.5;s.x=position.x;s.y=position.y;s.z=position.z;s.vx=(random()-.5)*5*power;s.vy=2+random()*4*power;s.vz=(random()-.5)*5*power;s.rx=s.ry=0;s.spin=(random()-.5)*8;s.size=.7+random()*1.5;shards.setColorAt(cursor,color.setHex(i%4===0?0xc5793a:0x78838d));cursor=(cursor+1)%cap;}shards.instanceColor.needsUpdate=true;}
 function damage(id,amount,source='player',hit,dir){
  const o=objects.get(id);
  if(!o||o.state.hp<=0||!Number.isFinite(amount)||amount<=0)return null;
  const before=o.phase, point=hit||o.d.position;
  let falling=0;
  if(o.grid)falling=fx.damage(o,point,amount,dir);
  else {
   o.state.hp=Math.max(0,o.state.hp-amount);
   shatter(point,.55,low?2:4);
  }
  apply(o);
  const destroyed=o.phase==='DESTROYED';
  if(destroyed){
   if(!o.grid)shatter(o.d.position,1.4);
   onDestroy(o.d,source);
  }else if(o.grid)onBreach();
  return {id,type:o.d.type,position:o.d.position,phase:o.phase,changed:before!==o.phase,
   falling,destroyed,explosion:destroyed&&o.d.type==='generator'?{radius:9,damage:110}:null};
 }
 function sync(descriptors){fx.reset();const current=new Set(descriptors.map(d=>d.id));for(const[id,o]of objects)if(!current.has(id)){fx.detach(o);root.remove(o.group);o.group.clear();objects.delete(id);}for(const d of descriptors){const o=objects.get(d.id)||build(d);o.d=d;apply(o);}}
 function update(dt,time,viewerZ){fx.update(dt);for(const o of objects.values()){o.group.visible=Math.abs(o.d.position.z-viewerZ)<100;if(o.core)o.core.rotation.y=time*.25;}
  for(let i=0;i<cap;i++){const s=debris[i];if(s.life>0){s.life-=dt;s.vy-=dt*10;s.x+=s.vx*dt;s.y+=s.vy*dt;s.z+=s.vz*dt;if(s.y<.08){s.y=.08;s.vy=Math.abs(s.vy)*.23;s.vx*=.92;s.vz*=.92;}s.rx+=s.spin*dt;s.ry+=s.spin*.8*dt;dummy.position.set(s.x,s.y,s.z);dummy.rotation.set(s.rx,s.ry,0);dummy.scale.set(s.size,Math.min(1,s.life)*s.size*.35,s.size*.65);}else dummy.scale.setScalar(0);dummy.updateMatrix();shards.setMatrixAt(i,dummy.matrix);}shards.instanceMatrix.needsUpdate=true;
 }
 function dispose(){if(dead)return;dead=true;fx.dispose();root.removeFromParent();instances.forEach(i=>i.dispose());geos.forEach(g=>g.dispose());mats.forEach(m=>m.dispose());objects.clear();root.clear();}
 return {root,sync,damage,shatter,update,dispose,objects,stats:()=>({...fx.stats(),loaded:objects.size,debris:debris.filter(s=>s.life>0).length,stages:[...objects.values()].map(o=>({id:o.d.id,type:o.d.type,hp:o.state.hp,max:o.state.max,state:o.phase,collider:o.d.collider.enabled}))})};
}
