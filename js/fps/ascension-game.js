import * as THREE from '../../vendor/three.module.js';
import {FLOORS,FLOOR_ROSTERS,startOrder,distance,floorPlan,objective,inReach,advanceTask,defend,ride,floorMap,dropPoint,targets} from './last-order.js';
import {createSet} from './order-set.js';
import {createCampaignWorld} from './campaign-world.js';
import {SEGMENTS,HANGAR_Z,segmentAt,createCampaignLayout} from './campaign-layout.js';
import {createWeaponModel} from './armory.js';
import {weaponDefinition,shotFor} from './weapon-defs.js';
import {createCombatRobot} from './combat-robots.js';
import {createCampaign,collectModule,saveCheckpoint,respawnSnapshot,rewardForEnemy,LEVEL_THRESHOLDS,moduleProgress} from './campaign.js';
import {createCombatPlayer,takeCombatDamage,tickVitals,createEnemyState,stepCombatEnemy,COMBATANTS as ENEMY_DEFS,ENEMY_DEFS as MACHINES,guardianAbsorption,raySphereEntry} from './combat.js';
import {beginReload,tickWeaponEnergy} from './weapon-state.js';
import {createDestructibles} from './destructibles.js';
import {createPickups} from './pickups.js';
import {createPickupFeedback} from './pickup-feedback.js';
import {createFacilityAlarm} from './facility-alarm.js';
import {createEffects} from './effects.js';
import {createShield} from './shield.js';
import {createEnemyProjectiles} from './projectiles.js';
import {createSpaceFlight} from './space-flight.js';
import {createDockedShip} from './docked-ship.js';
import {clamp,seededRandom,movePlayer,circleBlocked,rayBoxDistance,hasSight} from './simulation.js';

export function createAscensionGame({scene,camera,input,touch,audio,touchMode=false,getQuality=()=> 'high',getMotion=()=>true,onNotice=()=>{},onDeath=()=>{},onFlight=()=>{},onComplete=()=>{}}){
 let progress=createCampaign(),player=createCombatPlayer(),world=null,weapon=null,effects=null,field=null,breakables=null,pickups=null,projectiles=null,flight=null,phase='play',quality=getQuality(),dead=false;
 let order=startOrder(),plan,set,gear={},lift=0,story='',storyTime=0;
 let blueprint=createCampaignLayout(progress.layoutSeed);
 let time=0,yaw=0,pitch=0,recoil=0,hitTime=0,hurtTime=0,hitKind='',damageAngle=0,notice='',noticeTime=0,evolution=0,autoDelay=0,autoTarget=null,preparing=null,spawnSerial=0,queued=[],enemies=[],labName='',flightControls=null;
 let warningLine=null,warningPositions=null,docked=null;let rng=seededRandom(731),bulletCursor=0,supply=null,lastCP=-1,enemyShots=0,enemyShotDrops=0;const actorPool=new Map(),allModels=new Set(),ownedGeos=[],ownedMats=[],aimMeshes=[],aimHits=[],ray=new THREE.Raycaster(),origin=new THREE.Vector3(),direction=new THREE.Vector3(),muzzle=new THREE.Vector3(),prev=new THREE.Vector3(),closest=new THREE.Vector3();
 const shotLight=new THREE.PointLight(0x45cfff,0,5,2);scene.add(shotLight);
 let pickupFeedback=null,facilityAlarm=null,alarmSound=0,pickupPulse=0;
 function triggerAlarm(index){facilityAlarm?.trigger(index);alarmSound=0;audio.announcement?.(String.fromCharCode(65+index)+'区画に侵入者あり。警備部隊、総員急行せよ。');}
 function storyCue(text){story=text;storyTime=5;}
 function notify(text,seconds=3){notice=text;noticeTime=seconds;onNotice(text);}
 function def(){return weaponDefinition(progress.level);}
 function poseWeapon(reset=false){const narrow=camera.aspect<1;weapon.root.position.set(narrow?.19:.502,narrow?-.46:-.408,narrow?-1.4:-1.235);weapon.root.scale.setScalar(narrow?.72:.94);weapon.root.rotation.set(.028,narrow?.095:.135,-.058);if(!reset){weapon.root.traverse(o=>o.layers.set(1));camera.add(weapon.root);}}
 function equip(level,refill=true){const next=createWeaponModel(level,{quality}),old=weapon;weapon=next;poseWeapon();if(old){camera.remove(old.root);old.dispose();}const d=def();player.capacity=d.capacity;player.reloadSeconds=d.reloadSeconds;player.charge=0;player.reload=0;player.cooldown=.25;if(refill)player.energy=d.capacity;preparing=null;if(touch){const b=touch.root.querySelector('.gp-touch-charge');b.textContent=d.charge?'CHARGE':'BREAK';b.setAttribute('aria-label',d.charge?'チャージ射撃':'通常射撃／遮蔽物を撃つ');}}
 function acquire(type,id){const pool=actorPool.get(type)||[];actorPool.set(type,pool);const model=pool.pop()||createCombatRobot(type,{quality,seed:731+spawnSerial++});allModels.add(model);model.reset?.();model.root.visible=true;model.root.scale.setScalar(1);model.root.rotation.set(0,0,0);model.root.traverse(o=>{if(o.isMesh&&!o.userData.contact&&!o.material.transparent){o.castShadow=true;o.receiveShadow=true;}});return model;}
 function recycle(e){scene.remove(e.model.root);e.model.root.visible=false;const list=actorPool.get(e.type)||[];if(list.length<2){list.push(e.model);actorPool.set(e.type,list);}else{e.model.dispose();allModels.delete(e.model);}e.recycled=true;}
 function clear(){set?.dispose();set=null;pickupFeedback?.dispose();pickupFeedback=null;facilityAlarm?.dispose();facilityAlarm=null;pickupPulse=0;docked?.dispose();docked=null;if(warningLine){scene.remove(warningLine);warningLine=null;}cancelAutomatic();for(const e of enemies)if(!e.recycled)recycle(e);enemies=[];queued=[];flight?.dispose();flight=null;world?.dispose();world=null;breakables?.dispose();breakables=null;pickups?.dispose();pickups=null;effects?.dispose();effects=null;field?.dispose();field=null;projectiles?.dispose();projectiles=null;if(weapon){camera.remove(weapon.root);weapon.dispose();weapon=null;}if(supply){scene.remove(supply);supply=null;}for(const g of ownedGeos)g.dispose();ownedGeos.length=0;for(const m of ownedMats)m.dispose();ownedMats.length=0;shotLight.intensity=0;}
 function build({retry=false,newRun=false,seed}={}){
  const oldQuality=quality;clear();quality=getQuality();if(oldQuality!==quality){for(const m of allModels)m.dispose();allModels.clear();actorPool.clear();}if(newRun){progress=createCampaign({seed});order=startOrder();}
  lift=storyTime=0;gear={swing:0,delay:0,stun:0,cloak:0,bomb:null,sentry:null};
  if(retry&&order.hold)order.hold=0;
  const saved=retry?respawnSnapshot(progress):{x:0,z:8};if(retry){for(const id of [...progress.encounters])if(Number(id.split('-')[1])>=progress.frontier)progress.encounters.delete(id);}
  blueprint=createCampaignLayout(progress.layoutSeed);
  plan=floorPlan(blueprint,order.floor);
  blueprint=floorMap(blueprint,plan);
  world=createCampaignWorld({scene,quality,seed:progress.layoutSeed,blueprint});world.ensureAt(saved.z);
  set=createSet(scene,plan,order,blueprint,quality);
  player=createCombatPlayer({x:saved.x,z:saved.z,capacity:def().capacity,reloadSeconds:def().reloadSeconds});player.kills=progress.kills;camera.fov=78;camera.near=.04;camera.far=220;camera.updateProjectionMatrix();camera.position.set(player.x,player.y,player.z);camera.rotation.set(.038,0,0);pitch=.038;yaw=recoil=0;time=0;preparing=null;phase='play';labName='';flightControls=null;autoDelay=0;autoTarget=null;
  effects=createEffects(scene,quality);field=createShield(scene,quality);pickupFeedback=createPickupFeedback(scene,{quality});facilityAlarm=createFacilityAlarm(scene,{quality});alarmSound=0;pickupPulse=0;projectiles=createEnemyProjectiles(scene,quality);
  breakables=createDestructibles(scene,{quality,ledger:progress.destroyed,motion:getMotion,
   onLand:count=>{audio.noise(.26,.17,420);audio.tone(116,.23,.07,'triangle',Math.max(34,83-count));},
   onBreach:world.refreshNavigation,onDestroy:(d,source)=>{progress.stats[source==='enemy'?'coverEnemy':'coverPlayer']++;world.refreshNavigation();}});breakables.sync(world.destructibles);world.refreshNavigation();
  pickups=createPickups(scene,{state:progress,onCollect:(item,old,next)=>{progress.loot.delete(item.id);pickupFeedback.trigger({upgrade:next!==old});pickupPulse=.5;effects.impact(item.group.position,new THREE.Vector3(0,1,0),.5);audio.tone(540,.16,.08,'sine',1100);if(next!==old){equip(next);evolution=1.1;notify('WEAPON EVOLUTION // LV'+next+' '+def().name,4);audio.tone(220,.65,.15,'triangle',880);}else notify('CORE +1 // '+(moduleProgress(progress).next?'次の進化まで '+moduleProgress(progress).remaining+' 個':'Ω FULLY EVOLVED'),2);}});
  for(const[id,item]of progress.loot)pickups.spawn(id,item.x,item.y,item.z,true);
  const warningGeo=new THREE.BufferGeometry();warningPositions=new Float32Array(10*6);warningGeo.setAttribute('position',new THREE.BufferAttribute(warningPositions,3).setUsage(THREE.DynamicDrawUsage));const warningMat=new THREE.LineBasicMaterial({color:0xff263a,transparent:true,opacity:.7,depthWrite:false,toneMapped:false});ownedGeos.push(warningGeo);ownedMats.push(warningMat);warningLine=new THREE.LineSegments(warningGeo,warningMat);warningLine.frustumCulled=false;scene.add(warningLine);
  equip(progress.level);player.cooldown=0;const g=new THREE.CylinderGeometry(.29,.33,.72,12),m=new THREE.MeshStandardMaterial({color:0x233645,emissive:0x134747,emissiveIntensity:.18,metalness:.65,roughness:.4});ownedGeos.push(g);ownedMats.push(m);supply=new THREE.Mesh(g,m);
  const badge=new THREE.MeshBasicMaterial({color:0x75ffd4});
  const strip=new THREE.BoxGeometry(1,1,1);
  ownedGeos.push(strip);ownedMats.push(badge);
  for(const [width,height] of [[.38,.095],[.095,.38]]){
   const mark=new THREE.Mesh(strip,badge);mark.scale.set(width,height,.035);mark.position.set(0,0,.319);supply.add(mark);
  }
  const casing=new THREE.MeshStandardMaterial({color:0x8899a0,metalness:.62,roughness:.43});
  ownedMats.push(casing);
  for(const [y,r,h,mat] of [[-.385,1.11,.15,casing],[-.28,1.05,.055,badge],[.26,1.09,.075,badge],[.32,1.15,.134,casing],[.395,.92,.06,m],[.434,.58,.035,badge]]){
   const band=new THREE.Mesh(g,mat);band.position.y=y;band.scale.set(r,h/.72,r);supply.add(band);
  }
  supply.position.set(0,.5,8);scene.add(supply);lastCP=-1;noticeTime=0;hitTime=hurtTime=0;enemyShots=0;enemyShotDrops=0;
  syncWorld();supply.visible=!progress.supplies.has('supply-'+order.floor);set.update(0,player,gear);
  if(order.floor===4&&!order.step)spawn('director',0,plan.start-30,'director',2);
  if(order.floor===5)notify('閉店後の店内に、注文ベルだけが鳴っている。',4);
 }
 function syncWorld(){if(!world)return;const changed=world.ensureAt(player.z);if(changed){breakables.sync(world.destructibles);world.refreshNavigation();}const s=segmentAt(player.z),cp=s;progress.frontier=Math.max(progress.frontier,s);if(s===SEGMENTS.length-1&&!docked){docked=createDockedShip({quality,level:progress.level});docked.root.position.set(0,0,HANGAR_Z-6);scene.add(docked.root);}else if(s!==SEGMENTS.length-1&&docked){docked.dispose();docked=null;}const cpZ=8-cp*80-2;if(cp!==lastCP){supply.position.set(-1.91,.5,cpZ-.46);lastCP=cp;}if(Math.abs(player.z-cpZ)<9&&cp>progress.checkpoint.index){saveCheckpoint(progress,cp,{x:0,z:cpZ});notify('CHECKPOINT '+String.fromCharCode(65+cp)+' // 成長を保存',3);}}
 function spawn(type,x,z,id='debug-'+spawnSerial,encounter=0,arrival=0){if(!ENEMY_DEFS[type])return null;const model=acquire(type,id),e=createEnemyState(type,{id,x,z,encounter,arrival});if(id.startsWith('enc-')){
   const scale=[1,1.12,1.25,1.36,1.42,1,1.6][order.floor];
   e.hp=e.maxHP=Math.round(e.hp*scale);
  }
  e.model=model;e.model.root.position.set(x,0,z);e.model.root.visible=arrival<.35;model.hitMeshes.forEach(m=>m.userData.enemy=e);scene.add(model.root);enemies.push(e);return e;}
 function queueEncounter(index){
  const id='enc-'+index+'-'+order.floor;
  if(progress.encounters.has(id)||index<progress.frontier)return;
  const roster=FLOOR_ROSTERS[order.floor];
  if(!roster.length)return;
  const count=[14,16,17,9,4,0,17][order.floor];
  const data={id,index,enemies:Array.from({length:count},(_,i)=>roster[i%roster.length])};
  progress.encounters.add(id);
  queued.push({data,serial:0,timer:0,turretSlot:0});
  notify(plan.spec.code+' / 警備システム作動',3);
  triggerAlarm(index);
 }
 function updateEncounters(dt){const distance=Math.max(0,8-player.z),s=segmentAt(player.z);if(distance>=s*80+(plan.spec.room?6:14)&&s===progress.frontier&&s<SEGMENTS.length)queueEncounter(s);const cap=touchMode?8:quality==='low'?10:12;
  for(const q of queued){q.timer-=dt;if(q.serial>=q.data.enemies.length)continue;if(q.data.index<progress.frontier||s!==q.data.index){q.serial=q.data.enemies.length;continue;}if(q.timer>0||enemies.filter(e=>e.hp>0).length>=cap)continue;
   // Hold the last wave at the entry until the reactor interlock starts.
   if(order.floor===2&&q.serial>=11&&!order.hold&&!order.step)continue;
   const id=q.data.id+'-'+q.serial,type=q.data.enemies[q.serial];if(progress.defeated.has(id)){q.serial++;continue;}
   const bays=world.entries.filter(e=>e.segment===s&&e.z-1.5<player.z-4).sort((a,b)=>b.z-a.z);if(!bays.length){q.serial=q.data.enemies.length;continue;}
   const entry=bays[0],sector=SEGMENTS[s],radius=ENEMY_DEFS[type].radius+.08;let x=entry.x,z=entry.z-1.5;
   if(type==='turret'){const slots=[21,35,64,73].map((offset,i)=>({x:blueprint.centerAt(s,offset)+(i%2?-1:1)*Math.min(blueprint.widthAt(s,offset)-1.4,4.8),z:sector.startZ-offset})).filter(p=>p.z<player.z-4&&!circleBlocked(p.x,p.z,1.7,world.colliders,radius)&&!enemies.some(e=>e.hp>0&&Math.hypot(e.x-p.x,e.z-p.z)<1.4));if(slots.length){x=slots[0].x;z=slots[0].z;}}
   let safe=false;for(let n=0;n<8;n++){if(z<player.z-4&&!circleBlocked(x,z,1.7,world.colliders,radius)&&!enemies.some(e=>e.hp>0&&Math.hypot(e.x-x,e.z-z)<1.4)){safe=true;break;}x=entry.x+Math.sign(-entry.x)*(.4+(n%3)*.5);z=entry.z-1.5-Math.floor(n/3)*1.5;}
   if(!safe){q.timer=.35;continue;}spawn(type,x,z,id,s,.7);progress.stats.enemySpawns.push({id,sector:s,x,z,playerZ:player.z,frontier:progress.frontier});world.signalEntry(entry.x,entry.z);q.serial++;if(type==='turret')q.turretSlot++;q.timer=touchMode?.85:.65;
  }queued=queued.filter(q=>q.serial<q.data.enemies.length);
 }
 function cancelAutomatic(){if(preparing?.automatic){player.energy=Math.min(player.capacity,player.energy+preparing.shot.cost);preparing=null;}autoTarget=null;autoDelay=0;touch?.setTarget(false);}
 function cancelCharge(){player.charge=0;audio.charge(0);}
 function pause(){cancelAutomatic();cancelCharge();}
 function reload(){if(phase!=='play')return;if(preparing?.automatic)cancelAutomatic();if(preparing||!beginReload(player))return;progress.stats.reloads++;audio.charge(0);audio.tone(180,.12,.06,'triangle',65);}
 function shoot(charge=0,automatic=false){if(lift||gear.swing>0||gear.stun>0||phase!=='play'||preparing||player.reload>0||player.cooldown>0)return false;const shot=shotFor(progress.level,charge);if(player.energy<shot.cost){reload();return false;}player.energy-=shot.cost;player.cooldown=shot.cooldown;player.charge=0;const delay=progress.level<3?.025:.095;preparing={shot,delay,automatic};weapon.prepare?.();return true;}
 function cast(){camera.updateMatrixWorld(true);origin.copy(camera.position);camera.getWorldDirection(direction);let wall=160,box=null;for(const b of world.colliders){const d=rayBoxDistance(origin,direction,b,160);if(d<wall){wall=d;box=b;}}aimMeshes.length=aimHits.length=0;for(const e of enemies)if(e.hp>0&&!(e.hacked>0)&&e.arrival<=0&&e.model.root.visible){e.model.root.updateMatrixWorld(true);for(const m of e.model.hitMeshes)if(m.visible)aimMeshes.push(m);}ray.set(origin,direction);ray.far=wall;ray.intersectObjects(aimMeshes,false,aimHits);return {wall,box,target:aimHits.find(h=>h.object.userData.enemy?.hp>0)||null};}
 function damageCover(id,amount,source='player',point){const result=breakables.damage(id,amount,source,point,direction);if(!result)return null;
  if(result.falling)audio.tone(148,.34,.09,'triangle',47);
  effects.impact(point||result.position,direction,Math.min(2,amount/80));hitTime=.12;if(result.destroyed){audio.destroy(result.type==='generator');effects.explode(result.position,result.type==='generator'?1.5:.8);}if(result.explosion){const queue=[result],seen=new Set([id]);for(let i=0;i<queue.length&&i<32;i++){const blast=queue[i],p=blast.position;for(const e of enemies)if(e.hp>0){const d=Math.hypot(e.x-p.x,e.z-p.z);if(d<blast.explosion.radius){e.hp-=blast.explosion.damage*(1-d/blast.explosion.radius);if(e.hp<=0)kill(e);}}
    for(const [otherId,o]of breakables.objects){if(seen.has(otherId)||o.state.hp<=0)continue;const d=Math.hypot(o.d.position.x-p.x,o.d.position.z-p.z);if(d<blast.explosion.radius){const r=breakables.damage(otherId,blast.explosion.damage*(1-d/blast.explosion.radius),source);if(r?.destroyed){effects.explode(r.position,1);if(r.explosion){seen.add(otherId);queue.push(r);}}}}
   }}return result;
 }
 function kill(e){if(e.deadAt)return;e.deadAt=time||.001;e.state='DESTROYED';if(e.type==='director'&&!order.step)storyCue(advanceTask(order,plan));progress.defeated.add(e.id);progress.kills++;player.kills=progress.kills;if(e.firstHit!=null)progress.stats.enemyTTK.push({type:e.type,seconds:time-e.firstHit});if(['guard','hound','spitter'].includes(e.type)){
   audio.tone(e.type==='guard'?235:550,.32,.08,'triangle',55);
   effects.impact(new THREE.Vector3(e.x,1.1,e.z),new THREE.Vector3(0,1,0),.6);
  }else{audio.destroy(e.type==='heavy');effects.explode(new THREE.Vector3(e.x,1.2,e.z),e.type==='heavy'?1.7:1);breakables.shatter({x:e.x,y:1.4,z:e.z},1.2,quality==='low'?6:14);}
  if(rewardForEnemy(e.id)&&!progress.rewarded.has(e.id)){progress.rewarded.add(e.id);const id='drop-'+e.id;progress.loot.set(id,{x:e.x,y:.8,z:e.z});pickups.spawn(id,e.x,.8,e.z,true);}
 }
 function damageEnemy(e,amount,shot,part,point){if(e.hp<=0)return;const guard=guardianAbsorption(e,shot.source||player,amount,shot.armorMultiplier);e.shieldHP=Math.max(0,e.shieldHP-guard.shieldDamage);amount-=guard.absorbed;if(amount>0){if(e.firstHit==null)e.firstHit=time;e.hp-=amount;
   if(e.type!=='director'&&e.age>=(e.resistUntil||0)){
    e.stagger=Math.max(e.stagger,.16);e.resistUntil=e.age+.82;
   }e.state='STAGGER';if(shot.armorMultiplier>1){for(const m of e.model.hitMeshes)if(m.userData.part==='armor'&&m.visible){m.visible=false;breakables.shatter(point,1,3);break;}}}effects.impact(point,direction,shot.power);hitTime=.15;hitKind=part==='head'||part==='core'?'WEAKPOINT':guard.absorbed?'SHIELD':'HIT';progress.stats.hits++;if(hitKind==='WEAKPOINT')progress.stats.weakHits++;audio.hit();if(e.hp<=0)kill(e);}
 function releaseShot(shot){weapon.fire(shot.power);const aim=cast(),seen=new Set();let end=origin.clone().addScaledVector(direction,Math.min(90,aim.wall)),count=0;
  for(const hit of aimHits){const e=hit.object.userData.enemy;if(!e||e.hacked>0||e.hp<=0||seen.has(e))continue;seen.add(e);damageEnemy(e,shot.damage*Math.pow(.64,count)*(hit.object.userData.multiplier||1),shot,hit.object.userData.part,hit.point);end.copy(hit.point);if(++count>=shot.pierce)break;}
  if((!count||shot.pierce>1)&&aim.box?.destructibleId){end.copy(origin).addScaledVector(direction,aim.wall);damageCover(aim.box.destructibleId,shot.damage*shot.armorMultiplier,'player',end);}
  if(shot.chain&&seen.size){const first=[...seen][0];let n=0;for(const e of enemies)if(!seen.has(e)&&!(e.hacked>0)&&e.hp>0&&Math.hypot(e.x-first.x,e.z-first.z)<=shot.chainRange&&hasSight({x:first.x,z:first.z},{x:e.x,z:e.z},world.colliders)){const p=new THREE.Vector3(e.x,1.65,e.z);effects.beam(new THREE.Vector3(first.x,1.6,first.z),p,.55);damageEnemy(e,shot.damage*.30*Math.pow(.72,n),shot,'limb',p);if(++n>=shot.chain)break;}}
  weapon.muzzle.getWorldPosition(muzzle);muzzle.sub(origin).normalize().multiplyScalar(.72).add(origin);effects.beam(muzzle,end,shot.power);if(!count&&!aim.box?.destructibleId&&aim.wall<100)effects.impact(end,direction,shot.power*.45);audio.shoot(shot.power);recoil=.017*shot.power;shotLight.position.copy(muzzle);shotLight.intensity=2*shot.power;progress.stats.shots++;if(shot.armorMultiplier>1)progress.stats.chargedShots++;progress.stats.ammoSpent+=shot.cost;
 }
 function receiveDamage(amount,source,from){const value=takeCombatDamage(player,amount,source);progress.stats.damageTaken+=value;if(value>0)progress.stats.receivedHits++;hurtTime=.25;if(from){damageAngle=Math.atan2(from.x-player.x,from.z-player.z)+yaw;}audio.hurt();if(player.hp<=0)die();}
 function die(){if(phase==='dead')return;phase='dead';progress.deaths++;progress.stats.deathLog.push({time:progress.elapsed,distance:progress.distance,source:player.lastSource,reloading:player.reload>0,level:progress.level});pause();input.clear();onDeath({source:player.lastSource||'HULL BREACH',reloading:player.reload>0,checkpoint:progress.checkpoint.index});}
 function fireEnemy(e,event){const d=ENEMY_DEFS[e.type];let b=null;for(let n=0;n<projectiles.pool.length;n++){const candidate=projectiles.pool[bulletCursor++%projectiles.pool.length];if(candidate.life<=0){b=candidate;break;}}if(!b){enemyShotDrops++;return;}b.life=6;b.source=e.type;b.damage=d.damage;b.mesh.position.set(e.x,e.type==='director'?2.6:e.type==='heavy'?2.4:1.65,e.z);const spread=d.spread;direction.set(event.aimX-e.x+(rng()-.5)*spread*2,event.aimY-b.mesh.position.y+(rng()-.5)*spread*.7,event.aimZ-e.z+(rng()-.5)*spread*2).normalize();if(event.angle)direction.applyAxisAngle(new THREE.Vector3(0,1,0),event.angle);b.velocity.copy(direction).multiplyScalar(d.bulletSpeed);b.mesh.visible=true;projectiles.orient(b);enemyShots++;const distance=Math.hypot(player.x-e.x,player.z-e.z);audio.tone(e.type==='sniper'?950:150,.085,.032/(1+distance/25),'square',65);}
 function updateBullets(dt){for(const b of projectiles.pool)if(b.life>0){b.life-=dt;prev.copy(b.mesh.position);direction.copy(b.velocity).normalize();const length=b.velocity.length()*dt;let wallDistance=Infinity,wall=null;for(const box of world.colliders){const v=rayBoxDistance(prev,direction,box,length);if(v<wallDistance&&v<=length){wallDistance=v;wall=box;}}
   const playerDistance=raySphereEntry(prev,direction,camera.position,.55),shieldDistance=raySphereEntry(prev,direction,camera.position,1.38);
   if(player.shield>0&&!b.shieldVisual&&shieldDistance<=Math.min(length,wallDistance)){b.shieldVisual=true;field.hit(b.velocity,player.shield/75);}
   if(playerDistance<=Math.min(length,wallDistance)){b.mesh.position.copy(prev).addScaledVector(direction,playerDistance);receiveDamage(b.damage,ENEMY_DEFS[b.source]?.name||'PROJECTILE',prev);b.life=0;}
   else if(wall){b.mesh.position.copy(prev).addScaledVector(direction,wallDistance);if(wall.destructibleId)damageCover(wall.destructibleId,b.damage*.9,'enemy',b.mesh.position);b.life=0;}
   else b.mesh.position.addScaledVector(b.velocity,dt);b.mesh.visible=b.life>0&&!b.shieldVisual;
  }}
 function updateEnemies(dt){let warningCount=0;warningPositions.fill(0);for(const e of enemies){if(e.hp<=0){e.model.root.rotation.x=Math.min(1.3,(time-e.deadAt)*1.8);e.model.root.position.y=-Math.min(.7,(time-e.deadAt)*.8);if(time-e.deadAt>.85)recycle(e);continue;}if((e.id.startsWith('enc-')&&e.encounter<progress.frontier&&e.z>player.z+8)||Math.abs(e.z-player.z)>135){recycle(e);continue;}if(e.arrival>0){e.arrival=Math.max(0,e.arrival-dt);e.model.root.visible=e.arrival<.35;continue;}
   if(e.hacked>0){
    e.hacked=Math.max(0,e.hacked-dt);fireSupport(e,dt,e,19);e.model.root.rotation.y=e.yaw||0;
    e.model.update(dt,time,{state:'TRACK',hacked:true});continue;
   }
   const events=stepCombatEnemy(e,player,dt,{colliders:world.colliders,nodes:world.navNodes,time});if(e.telegraph>0&&['sniper','turret'].includes(e.type)&&warningCount<10){warningPositions.set([e.x,1.8,e.z,e.aimX,e.aimY,e.aimZ],warningCount++*6);}e.model.root.position.set(e.x,0,e.z);e.model.root.rotation.y=e.facing;e.model.update(dt,time,{state:e.state,moving:e.moving,stagger:e.stagger,telegraph:e.telegraph,shieldHP:e.shieldHP,punch:e.punch,strike:events.some(v=>v.type==='melee'),firing:events.some(v=>v.type==='shoot')});for(const event of events){if(event.type==='shoot')fireEnemy(e,event);else if(event.type==='melee'&&distance(e,player)<2.2&&hasSight(e,player,world.colliders)){
     receiveDamage(event.damage,ENEMY_DEFS[e.type].name,e);
     gear.stun=.19;recoil=.095;
     const d=distance(player,e)||1;
     const pushed=movePlayer(player,(player.x-e.x)*.66/d,(player.z-e.z)*.66/d,world.colliders);
     player.x=pushed.x;player.z=pushed.z;audio.tone(115,.15,.13,'triangle',31);
    }else if(event.type==='warn'&&(e.punch||e.type==='hound'||e.type==='director'))audio.tone(210,.3,.06,'sawtooth',490);else if(event.type==='warn'&&e.type==='sniper'){notify('SNIPER // 赤い射線から退避',1.3);audio.tone(720,.35,.06,'triangle',1400);}}
  }enemies=enemies.filter(e=>!e.recycled);warningLine.visible=warningCount>0;warningLine.geometry.attributes.position.needsUpdate=true;
 }
 function updatePlayer(dt){const d=def();player.cooldown=Math.max(0,player.cooldown-dt);tickVitals(player,dt);const reloading=player.reload>0;tickWeaponEnergy(player,dt);if(reloading&&player.reload===0)audio.tone(420,.12,.06,'triangle',150);
  const k=input.keys;if(touchMode){yaw-=(input.touchLook?.x||0)*dt*2.8;pitch=clamp(pitch-(input.touchLook?.y||0)*dt*2.1,-1.32,1.32);}if(k.has('ArrowLeft'))yaw+=dt*1.4;if(k.has('ArrowRight'))yaw-=dt*1.4;if(k.has('ArrowUp'))pitch=clamp(pitch+dt,-1.32,1.32);if(k.has('ArrowDown'))pitch=clamp(pitch-dt,-1.32,1.32);
  let forward=(k.has('KeyW')?1:0)-(k.has('KeyS')?1:0)-(input.touchMove?.y||0),strafe=(k.has('KeyD')?1:0)-(k.has('KeyA')?1:0)+(input.touchMove?.x||0),len=Math.max(1,Math.hypot(forward,strafe));forward/=len;strafe/=len;const sprint=!touchMode&&(k.has('ShiftLeft')||k.has('ShiftRight')),speed=gear.stun>0?1.5:sprint?8.4:5.5,dx=(-Math.sin(yaw)*forward+Math.cos(yaw)*strafe)*speed*dt,dz=(-Math.cos(yaw)*forward-Math.sin(yaw)*strafe)*speed*dt,p=movePlayer(player,dx,dz,world.colliders);player.x=p.x;player.z=p.z;
  if(input.take('Space')&&!touchMode&&player.grounded){player.vy=5.4;player.grounded=false;}player.vy-=dt*14;player.y=Math.max(1.7,player.y+player.vy*dt);if(player.y<=1.7){player.y=1.7;player.vy=0;player.grounded=true;}camera.position.set(player.x,player.y+(getMotion()&&(forward||strafe)?Math.sin(time*12)*.012:0),player.z);camera.rotation.set(pitch+(getMotion()?recoil:0),yaw,0);recoil*=Math.exp(-dt*15);
  tools(dt);if(input.take('KeyR')||(!preparing&&player.energy<d.cost))reload();if(input.right&&player.reload<=0){if(preparing?.automatic)cancelAutomatic();if(d.charge){player.charge=Math.min(1,player.charge+dt/d.chargeSeconds);audio.charge(player.charge);}else if(touchMode)shoot(0);}else audio.charge(0);if(!touchMode&&input.left&&!input.right)shoot(0);
  if(touchMode){autoDelay-=dt;if(input.right||player.reload>0){autoTarget=null;autoDelay=0;}else if(autoDelay<=0){autoDelay=.08;autoTarget=cast().target?.object.userData.enemy||null;if(autoTarget)shoot(0,true);}touch.setTarget(!!autoTarget&&autoTarget.hp>0);}
  if(preparing){preparing.delay-=dt;if(preparing.delay<=0){if(preparing.automatic&&!cast().target)cancelAutomatic();else{const shot=preparing.shot;preparing=null;releaseShot(shot);}}}
  evolution=Math.max(0,evolution-dt);weapon.update(dt,{time,speed:getMotion()?Math.hypot(dx,dz)/Math.max(dt,.001):0,sprinting:sprint,charge:player.charge,energy:player.energy,reload:player.reload>0?1-player.reload/d.reloadSeconds:-1,reducedMotion:!getMotion(),deploy:1-Math.min(.6,evolution*.5),grounded:player.grounded});
  poseWeapon(true);
  if(gear.swing>0){
   const swing=Math.sin(Math.PI*gear.swing/.36);
   weapon.root.position.x-=.61*swing;weapon.root.position.z-=.22*swing;
   weapon.root.rotation.z-=.92*swing;weapon.root.rotation.y+=.61*swing;
  }
  interact();
 }
  function toolHit(e,damage,source,power=1){
  const point=new THREE.Vector3(e.x,e.type==='director'?2.4:1.25,e.z);
  direction.set(e.x-source.x,0,e.z-source.z).normalize();
  damageEnemy(e,damage,{armorMultiplier:1,power,source},'body',point);
  return point;
 }
 function fireSupport(g,dt,self,amount){
  g.wait=(g.wait||0)-dt;
  if(g.wait>0)return;
  const from={x:g.x,y:self?1.65:.95,z:g.z};
  const enemy=targets(from,enemies,world.colliders,18).find(e=>e!==self&&!(e.hacked>0));
  if(!enemy){g.wait=.1;return;}
  g.yaw=Math.atan2(enemy.x-g.x,enemy.z-g.z);g.wait=.28;
  effects.beam(new THREE.Vector3(g.x,from.y,g.z),toolHit(enemy,amount,from,.45),.56);
  audio.tone(350,.06,.036,'square',78);
 }
 function tools(dt){
  gear.delay=Math.max(0,gear.delay-dt);gear.stun=Math.max(0,gear.stun-dt);
  gear.cloak=Math.max(0,gear.cloak-dt);player.cloaked=gear.cloak>0;
  gear.swing=Math.max(0,gear.swing-dt);
  if(input.take('KeyF')&&!gear.delay&&!gear.stun){
   gear.swing=.36;gear.delay=.74;cancelAutomatic();cancelCharge();
   const e=targets(player,enemies,world.colliders,2.55,yaw).find(e=>!(e.hacked>0));
   audio.tone(e?160:320,.13,.09,'triangle',44);
   if(e){
    toolHit(e,45,player);
    if(e.type!=='director'){
     e.stagger=.56;const d=distance(e,player)||1;
     const pos=movePlayer(e,(e.x-player.x)*.86/d,(e.z-player.z)*.86/d,world.colliders,ENEMY_DEFS[e.type].radius);
     e.x=pos.x;e.z=pos.z;
    }
    recoil=.054;
   }
  }
  if(input.take('KeyG')){
   if(gear.bomb){
    const b=gear.bomb;gear.bomb=null;
    for(const e of targets(b,enemies,world.colliders,6.2))toolHit(e,245-25*distance(b,e),b,1.45);
    const impacted=[];
    for(const [id,o] of breakables.objects){
     if(!o.grid||!o.state.hp)continue;
     const p=o.d.position,dist=distance(p,b);
     if(dist>4.5)continue;
     const hit=new THREE.Vector3(p.x,.38,p.z);
     if(hasSight(b,hit,world.colliders.filter(c=>c!==o.d.collider)))
      impacted.push({id,dist,hit});
    }
    for(const {id,dist,hit} of impacted){
     direction.set(hit.x-b.x,0,hit.z-b.z).normalize();
     damageCover(id,315-65*dist,'player',hit);
    }
    effects.explode(new THREE.Vector3(b.x,.4,b.z),2.2);audio.destroy(true);
   }else if(order.bombs){
    const b=dropPoint(player,yaw,world.colliders);
    if(b){gear.bomb=b;order.bombs--;notify('設置完了  /  もう一度押すと起爆',2);audio.tone(620,.12,.07,'sine',230);}
    else notify('足元に空きがありません',1);
   }else notify('リモート爆弾を使い切りました',1);
  }
  if(input.take('KeyT')&&order.sentries&&!gear.sentry){
   const spot=dropPoint(player,yaw,world.colliders);
   if(spot){order.sentries--;gear.sentry={...spot,life:18,yaw:Math.PI+yaw};audio.tone(250,.26,.08,'triangle',865);}
   else notify('設置する場所がありません',1);
  }
  if(gear.sentry){
   gear.sentry.life-=dt;
   if(gear.sentry.life<=0)gear.sentry=null;
   else fireSupport(gear.sentry,dt,null,18);
  }
  if(input.take('KeyQ')&&order.emp){
   const bots=targets(player,enemies,world.colliders,14).filter(e=>MACHINES[e.type]);
   if(bots.length){order.emp--;for(const e of bots){e.stagger=4;effects.beam(camera.position,new THREE.Vector3(e.x,1.5,e.z),.8);}
    notify('EMP  /  '+bots.length+' 機を4秒停止',2);audio.tone(1050,.36,.07,'sawtooth',100);}
   else notify('14 m 以内に機械がありません',1.4);
  }
  if(input.take('KeyC')&&order.cloak){
   order.cloak--;gear.cloak=5;player.cloaked=true;
   audio.tone(730,.3,.07,'sine',60);notify('光学迷彩  /  5秒間、敵の追跡を解除',2);
  }
  if(input.take('KeyH')){
   const e=cast().target?.object.userData.enemy;
   if(e&&MACHINES[e.type]&&!e.wasHacked&&distance(player,e)<9){
    e.wasHacked=true;e.hacked=8;e.telegraph=e.burstLeft=0;
    notify('接続成功  /  8秒間味方になります',2);audio.tone(500,.35,.06,'sine',1200);
   }else notify('9 m 以内の未接続の機械に照準を合わせてください',2);
  }
 }
 function instruction(){
  if(lift)return '上昇中';
  const t=objective(order,plan),d=distance(player,t);
  if(order.hold)return (d>8?'装置に戻れ':'範囲を防衛')+'  '+order.hold.toFixed(1)+' s';
  if(order.floor===4&&!order.step){
   const boss=enemies.find(e=>e.type==='director');
   return '支配者を停止  '+Math.ceil(100*(boss?.hp||0)/1040)+'%';
  }
  const dx=t.x-player.x,dz=t.z-player.z;
  const turn=Math.atan2(Math.cos(yaw)*dx-Math.sin(yaw)*dz,-Math.sin(yaw)*dx-Math.cos(yaw)*dz);
  const arrow=Math.abs(turn)>2.5?'↓':Math.abs(turn)<.4?'↑':turn<0?'←':'→';
  return inReach(player,t,world.colliders)?'[ E ] '+t.label:arrow+' '+t.label+'   '+Math.ceil(d)+' m';
 }
 function updateOrderHud(q){
  const liftPanel=q('.gp-lift'),bar=q('.gp-tools');
  if(!bar)return;
  liftPanel.hidden=!lift;
  if(lift)liftPanel.textContent=plan.spec.code+'   ↑   '+FLOORS[order.floor+1].code+'   '+FLOORS[order.floor+1].name;
  bar.hidden=phase!=='play'||!!lift;q('.gp-clue').hidden=true;
  if(bar.hidden)return;
  const tags=['打撃',gear.bomb?'起爆':'爆弾 '+order.bombs,gear.sentry?'稼働 '+Math.ceil(gear.sentry.life):'砲台 '+order.sentries,'EMP '+order.emp,gear.cloak?'隠密 '+Math.ceil(gear.cloak):'迷彩 '+order.cloak,'接続'];
  for(let n=0;n<tags.length;n++){
   const button=bar.children[n],text=(touchMode?'':'FGTQCH'[n]+'  ')+tags[n];
   if(button.textContent!==text)button.textContent=text;
   button.classList.toggle('lit',!![gear.swing,gear.bomb,gear.sentry,false,gear.cloak,false][n]);
  }
  const clue=q('.gp-clue');
  clue.hidden=!(plan.evidence&&!order.evidence);
  if(!clue.hidden)clue.textContent=distance(player,plan.evidence)<3.25?'[ E ] 納品書を保存':'任意  /  左奥の納品書を保存';
 }

 function interact(){if(!world||phase!=='play')return;const nearSupply=supply&&Math.hypot(player.x-supply.position.x,player.z-supply.position.z)<3.2;const nearShip=player.z<HANGAR_Z+8&&Math.abs(player.x)<5;
  if(input.take('KeyE')){
   if(plan.evidence&&!order.evidence&&inReach(player,plan.evidence,world.colliders)){
    order.evidence=true;notify('納品書を保存  /  品目：来店客　数量：1',4);audio.tone(600,.3,.07,'sine',1200);return;
   }
   const target=objective(order,plan);
   if(inReach(player,target,world.colliders)){
    if(target===plan.exit){
     if(nearShip){board();return;}
     lift=1.8;pause();input.clear();audio.tone(90,.95,.13,'triangle',420);return;
    }
    if(order.floor!==4&&!order.hold){storyCue(advanceTask(order,plan));audio.tone(450,.28,.08,'sine',940);return;}
   }
   if(nearShip&&order.step){board();return;}if(nearSupply){const id='supply-'+order.floor;if(!progress.supplies.has(id)){progress.supplies.add(id);supply.visible=false;player.hp=Math.min(100,player.hp+40);player.shield=75;player.energy=player.capacity;notify('SUPPLY RESTORED // 補給完了',2);audio.tone(440,.25,.07,'sine',880);}else notify('この補給は使用済み',2);}}
 }
 function board(){if(phase!=='play')return;set?.dispose();set=null;pickupFeedback?.dispose();pickupFeedback=null;facilityAlarm?.dispose();facilityAlarm=null;pickupPulse=0;docked?.dispose();docked=null;if(warningLine){scene.remove(warningLine);warningLine=null;}saveCheckpoint(progress,SEGMENTS.length-1,{x:0,z:HANGAR_Z+6});pause();input.clear();for(const e of enemies)if(!e.recycled)recycle(e);enemies=[];queued=[];world?.dispose();world=null;breakables?.dispose();breakables=null;pickups?.dispose();pickups=null;effects?.dispose();effects=null;field?.dispose();field=null;projectiles?.dispose();projectiles=null;if(weapon){camera.remove(weapon.root);weapon.dispose();weapon=null;}if(supply){scene.remove(supply);supply=null;}shotLight.intensity=0;
  flight=createSpaceFlight({scene,camera,quality,level:progress.level,onEvent:e=>{if(e.type==='shot')audio.tone(400,.06,.03,'triangle',180);if(e.type==='hit'){hurtTime=.2;audio.hurt();}if(e.type==='kill')audio.destroy();if(e.type==='warp'){notify('FTL DRIVE // 超光速航行へ',5);audio.tone(70,2,.15,'sawtooth',600);}if(e.type==='target-lost')notify('TARGET LOST',2.5);},onFailure:()=>{player.hp=0;player.shield=0;player.lastSource='HULL BREACH / INTERCEPTOR';die();},onComplete:()=>{phase='complete';progress.escaped=true;onComplete();}});phase='flight';onFlight();notify('ASCENSION // 追撃を振り切れ',4);
 }
 function update(dt,clock){if(dead||phase==='dead'||phase==='complete')return;dt=Math.min(.05,Math.max(0,dt));time=clock??time+dt;storyTime=Math.max(0,storyTime-dt);noticeTime=Math.max(0,noticeTime-dt);pickupPulse=Math.max(0,pickupPulse-dt);hitTime=Math.max(0,hitTime-dt);hurtTime=Math.max(0,hurtTime-dt);shotLight.intensity*=Math.exp(-dt*20);progress.elapsed+=dt;
  if(phase==='flight'){const k=input.keys,x=(k.has('KeyD')||k.has('ArrowRight')?1:0)-(k.has('KeyA')||k.has('ArrowLeft')?1:0)+(input.touchMove?.x||0)+(input.touchLook?.x||0)*.4,y=(k.has('KeyW')||k.has('ArrowUp')?1:0)-(k.has('KeyS')||k.has('ArrowDown')?1:0)-(input.touchMove?.y||0)-(input.touchLook?.y||0)*.4;flight.update(dt,time,flightControls||{x,y,fire:input.left||touchMode,...(touchMode?{}:{aimX:input.aimX,aimY:input.aimY}),reducedMotion:!getMotion()});return;}
  if(lift>0){
   lift=Math.max(0,lift-dt);
   if(!lift){
    order=ride(order);const floor=FLOORS[order.floor];
    progress.frontier=floor.sector;
    progress.checkpoint={index:floor.sector,x:0,z:SEGMENTS[floor.sector].startZ-2,level:progress.level,modules:progress.modules};
    progress.loot.clear();input.clear();build({retry:true});audio.tone(535,.2,.09,'sine',920);
   }
   return;
  }
  if(scene.fog)scene.fog.color.setHex(plan.spec.fog);
  syncWorld();progress.distance=Math.max(progress.distance,8-player.z);updatePlayer(dt);if(phase!=='play'||lift)return;
  if(defend(order,plan,player,dt)){notify('培養炉停止  /  封鎖を解除しました。',4);audio.tone(740,.48,.09,'sine',1260);}
  set.update(getMotion()?time:0,player,gear);
  updateEncounters(dt);updateEnemies(dt);if(phase==='dead')return;updateBullets(dt);projectiles.update?.();if(phase==='dead')return;world.update(dt,time);docked?.update(dt,time,{reducedMotion:!getMotion()});breakables.update(dt,time,player.z);pickups.update(dt,time,player);effects.update(dt,time);field.update(dt,camera,player.shield);pickupFeedback?.update(dt,time,camera,{reducedMotion:!getMotion()});facilityAlarm?.update(dt,time,camera,{reducedMotion:!getMotion()});const alarm=facilityAlarm?.stats();if(alarm?.active){alarmSound-=dt;if(alarmSound<=0){audio.siren?.();alarmSound=1.4;}}
 }
 function hud(q){updateOrderHud(q);const alert=q('.gp-alert'),alarm=facilityAlarm?.stats();if(alert){alert.hidden=phase!=='play'||!alarm?.active;if(!alert.hidden){alert.querySelector('strong').textContent=alarm.sector+'区画に侵入者あり';alert.querySelector('span').textContent=alarm.remaining>5?'警備部隊、総員急行せよ':'前方搬入口から迎撃部隊が接近';}}const aura=q('.gp-pickup-aura');if(aura){aura.hidden=phase!=='play'||pickupPulse<=0;aura.style.opacity=String(Math.min(1,pickupPulse/.35));}const f=flight?.stats(),p=phase==='flight'||f?.phase==='complete'?f:player,put=(k,v)=>{const e=q('[data-hud="'+k+'"]');if(e)e.textContent=v;};
  if(f&&(phase==='flight'||phase==='complete')){put('zone','ASCENSION / '+(f.phase==='warp'?'FTL TRANSIT':'SPACE ESCAPE'));put('objective',noticeTime>0?notice:'回避しながら追撃機を撃破 / 自動前進');put('kills',f.kills+' INTERCEPTORS / '+Math.min(f.duration,Math.floor(f.elapsed))+' / '+f.duration+'s');}
  else{const s=SEGMENTS[segmentAt(player.z)];put('zone',(plan.spec.room?'CH':s.letter)+' / '+plan.spec.code+'  '+plan.spec.name);put('objective',instruction());put('kills','0'+(order.floor+1)+' / 07 · CORE '+progress.modules+(moduleProgress(progress).next?' / '+moduleProgress(progress).next:' / Ω'));}
  put('hp',Math.ceil(p?.hp??player.hp));put('shield',Math.ceil(p?.shield??player.shield));for(const[k,max]of[['hp',100],['shield',75],['energy',player.capacity]]){const meter=q('[data-hud="'+k+'bar"]');meter.max=max;meter.value=k==='energy'?player.energy:(p?.[k]??player[k]);}const flying=!!f&&(phase==='flight'||phase==='complete');put('energy',flying?f.shots+' SHOTS':Math.ceil(player.energy)+' / '+player.capacity);q('.gp-energy small').textContent=flying?'LV'+progress.level+' / ASCENSION DUAL CANNON':'LV'+progress.level+' / '+def().name;q('.gp-energy > span').firstChild.textContent=flying?'CANNON ':'AMMO ';q('.gp-energy > span:last-of-type').firstChild.textContent=flying?'FTL ':'CHARGE ';put('charge',flying?(f.phase==='warp'?'ENGAGED':Math.max(0,Math.ceil(f.duration-f.elapsed))+'s'):player.reload>0?'CELL EXCHANGE':def().charge?Math.floor(player.charge*100)+'%':'LV3 解放');q('[data-hud="chargebar"]').value=flying?Math.min(100,f.elapsed/f.duration*100):player.charge*100;q('.gp-controls-help').textContent=flying?(touchMode?'2本のスティックで回避 · 自動射撃 · 30秒でワープ':'マウスカーソル 照準 · 左クリック 連装砲 · WASD 回避 · 30秒でワープ · Esc ポーズ'):'WASD 移動 · マウス 視点 · 左 射撃 · 右長押し チャージ(LV3〜) · Shift 走る · Space 跳ぶ · E 操作 · R セル交換 · Esc ポーズ';if(touch)touch.root.querySelector('.gp-touch-auto').textContent=flying?'AUTO CANNON / 2本のスティックで回避':'AUTO / 敵に照準で射撃';const cross=q('.gp-crosshair');cross.style.left=flying&&!touchMode?(f.aim.x+1)*50+'%':'50%';cross.style.top=flying&&!touchMode?(1-f.aim.y)*50+'%':'50%';cross.style.setProperty('--charge',flying?0:player.charge);q('.gp-hit').hidden=hitTime<=0;q('.gp-hit').textContent=hitKind==='WEAKPOINT'?'✦':'×';q('.gp-hit').dataset.kind=hitKind;q('.gp-damage').hidden=hurtTime<=0;q('.gp-damage').style.setProperty('--hit-angle',damageAngle+'rad');put('hint',phase==='play'&&storyTime>0?story:noticeTime>0?notice:phase==='play'&&supply?.visible&&Math.hypot(player.x-supply?.position.x,player.z-supply?.position.z)<3.2?'E / 補給ステーション':'');}
 function moveTo(x,z,teleport=false){if(!world)return {x:player.x,z:player.z};if(teleport){player.x=x;player.z=z;syncWorld();}else{const dx=x-player.x,dz=z-player.z,steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.18));for(let i=0;i<steps;i++){syncWorld();const m=movePlayer(player,dx/steps,dz/steps,world.colliders);player.x=m.x;player.z=m.z;}}camera.position.set(player.x,player.y,player.z);return{x:player.x,z:player.z};}
 function aimAt(x,y,z){direction.set(x-player.x,y-player.y,z-player.z);yaw=Math.atan2(-direction.x,-direction.z);pitch=Math.atan2(direction.y,Math.hypot(direction.x,direction.z));camera.rotation.set(pitch,yaw,0);}
 function giveModule(id){const old=progress.level;if(!collectModule(progress,id))return false;if(progress.level!==old)equip(progress.level);return true;}
 function setLevel(n){progress.level=clamp(Math.floor(n),1,5);progress.modules=LEVEL_THRESHOLDS[progress.level-1];progress.checkpoint.level=progress.level;progress.checkpoint.modules=progress.modules;equip(progress.level);}
 function lab(name){build();labName=name;const lv=/weapon-lv([1-5])/.exec(name);setLevel(lv?Number(lv[1]):name.startsWith('weapon')?3:progress.level);time=4;camera.position.set(0,1.7,8);aimAt(0,1.7,-5);if(name==='weapon-charge')player.charge=1;if(name==='weapon-fire'){weapon.fire(3);effects.beam(new THREE.Vector3(.4,1.4,7.2),new THREE.Vector3(0,1.7,-5),3);}if(name==='weapon-reload'){player.energy=0;beginReload(player);}if(name.startsWith('enemy-')){const type=name.slice(6);if(ENEMY_DEFS[type]){moveTo(0,8,true);spawn(type,0,0,'lab-enemy',0,0);aimAt(0,1.6,0);}}if(name==='hangar'){moveTo(0,HANGAR_Z+5,true);aimAt(0,2,HANGAR_Z-12);}if(name==='flight'||name==='warp'){board();if(name==='warp'){for(let i=0;i<640&&phase==='flight';i++){const t=i*.05;flight.update(.05,t,{x:.7*Math.sin(t*1.25),y:.75*Math.cos(t*1.45),fire:true,reducedMotion:true});}flightControls=null;}}stepLab(0);}
 function stepLab(dt){time+=dt;if(flight){flight.update(dt,time,flightControls||{x:0,y:0,fire:false,reducedMotion:true});return;}if(!weapon)return;weapon.update(dt,{time,charge:player.charge,energy:player.energy,reload:player.reload>0?1-player.reload/def().reloadSeconds:-1,reducedMotion:true,deploy:1});for(const e of enemies)e.model.update(dt,time,{state:'IDLE',moving:false,shieldHP:e.shieldHP});effects.update(dt,time);breakables.update(dt,time,player.z);world.update(dt,time);field.update(dt,camera,player.shield);}
 function stats(){const debris=breakables?.stats();return{phase,breach:debris&&{falling:debris.falling,fragments:debris.fragments,resting:debris.resting},mission:{...order,goal:objective(order,plan),exit:plan.exit,evidencePoint:plan.evidence,lift,gear:{...gear}},player:{...player},progress:{level:progress.level,modules:progress.modules,distance:progress.distance,routeMeters:blueprint.routeDistanceAt(player.z),elapsed:progress.elapsed,deaths:progress.deaths,kills:progress.kills,checkpoint:{...progress.checkpoint},levelTimes:progress.levelTimes.slice(),claimed:progress.collected.size,frontier:progress.frontier,defeated:progress.defeated.size,pickups:pickups?.stats(),stats:progress.stats,encounters:[...progress.encounters]},flight:flight?.stats(),world:world?.stats(),enemies:enemies.filter(e=>e.hp>0).length,beams:effects?.stats().beams||0,particles:effects?.stats().particles||0,debris:debris?.debris||0,shieldVfx:field?.stats(),enemyShots,enemyShotDrops,enemyProjectiles:projectiles?.stats?.(),pickupFeedback:pickupFeedback?.stats(),alarm:facilityAlarm?.stats()};}
 function dispose(){if(dead)return;clear();dead=true;for(const m of allModels)m.dispose();allModels.clear();actorPool.clear();scene.remove(shotLight);}
 return{get hurtTime(){return hurtTime;},get hitTime(){return hitTime;},build,update,hud,pause,reload,shoot,board,dispose,clear,get weapon(){return weapon;},get phase(){return phase;},get player(){return player;},get progress(){return progress;},look(dx,dy){if(phase==='play'&&!lift){yaw-=dx*.0022;pitch=clamp(pitch-dy*.002,-1.32,1.32);}},cancelCharge,releaseCharge(){if(def().charge&&player.charge>0)shoot(player.charge);cancelCharge();},stats,viewmodel:()=>weapon?.inspect(),enemies:()=>enemies.filter(e=>e.hp>0).map(e=>({id:e.id,type:e.type,x:e.x,y:1.7,z:e.z,hp:e.hp,shieldHP:e.shieldHP,arrival:e.arrival,state:e.state,hacked:e.hacked||0,telegraph:e.telegraph,burstLeft:e.burstLeft,burstClock:e.burstClock})),cover:()=>breakables?.stats().stages.map(s=>({...s,position:breakables.objects.get(s.id).d.position,collider:{...breakables.objects.get(s.id).d.collider}}))||[],damageCover,world:()=>({colliders:world?.colliders.map(b=>({...b})),navNodes:world?.navNodes,route:blueprint.route,streaming:world?.stats()}),moveTo,aimAt,giveModule,setLevel,spawn,lab,stepLab,flightInput(v){flightControls=v;},seed(n){rng=seededRandom(n);},restore(){player.hp=100;player.shield=75;player.energy=player.capacity;},hurt(n){receiveDamage(n,'DEBUG',{x:player.x,z:player.z-1});}};
}
