import { deckLight } from './deck-light.js';
import * as THREE from '../../vendor/three.module.js';
export function createPresentation(renderer,{quality='high'}={}){
 const direct={render:(scene,camera,s={})=>{if(s.drawWorld){s.drawWorld();s.drawWeapon?.();}else if(s.draw)s.draw(scene,camera);else renderer.render(scene,camera);},resize(){},setQuality(){},dispose(){},stats:()=>({mode:'direct',ao:false}),mode:'direct'};
 if(quality==='low'||!renderer.capabilities.isWebGL2||!renderer.extensions.has('EXT_color_buffer_float'))return direct;
 const gl=renderer.getContext(),options=Array.from(gl.getInternalformatParameter(gl.RENDERBUFFER,gl.RGBA16F,gl.SAMPLES)||[]),safeSamples=options.filter(n=>n>1&&n<=2).sort((a,b)=>b-a)[0]||0,size=new THREE.Vector2();renderer.getDrawingBufferSize(size);
 const target=new THREE.WebGLRenderTarget(size.x,size.y,{type:THREE.HalfFloatType,depthBuffer:true});target.samples=quality==='high'?safeSamples:0;target.depthTexture=new THREE.DepthTexture(size.x,size.y,THREE.UnsignedIntType);
 const shaded=new THREE.WebGLRenderTarget(size.x,size.y,{type:THREE.HalfFloatType,depthBuffer:true}),a=new THREE.WebGLRenderTarget(Math.max(1,size.x>>2),Math.max(1,size.y>>2),{type:THREE.HalfFloatType,depthBuffer:false}),b=a.clone();
 const scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(-1,1,1,-1,0,1),geometry=new THREE.PlaneGeometry(2,2),quad=new THREE.Mesh(geometry);scene.add(quad);
 const vertexShader='varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
 const shader=(uniforms,fragmentShader,toneMapped=false)=>new THREE.ShaderMaterial({uniforms,vertexShader,fragmentShader,depthTest:false,depthWrite:false,toneMapped});
 const deckUniforms = {
   toWorld: {value:new THREE.Matrix3()}, toEye:{value:new THREE.Matrix3()},
   focal: {value:new THREE.Vector2()}, eye:{value:new THREE.Vector3()}, deck:{value:0},
 };
 const ao=shader({...deckUniforms,source:{value:target.texture},depth:{value:target.depthTexture},pixel:{value:new THREE.Vector2(1/size.x,1/size.y)},range:{value:new THREE.Vector2(.04,220)},enabled:{value:quality==='high'?1:0}},`varying vec2 vUv;uniform sampler2D source,depth;uniform vec2 pixel,range;uniform float enabled;float zAt(vec2 uv){float d=texture2D(depth,uv).r;return range.x*range.y/(range.y-d*(range.y-range.x));}
${deckLight}
void main(){vec3 c=texture2D(source,vUv).rgb;float z=zAt(vUv),occ=0.;vec2 slope=vec2(dFdx(z),dFdy(z));if(enabled>.5&&z<range.y*.9){for(int i=0;i<8;i++){float angle=float(i)*.785398;vec2 delta=vec2(cos(angle),sin(angle))*(3.+float(i%3)*2.);float expected=z+dot(slope,delta);float sampleZ=zAt(vUv+delta*pixel);float gap=expected-sampleZ;occ+=smoothstep(.035,.20,gap)*(1.-smoothstep(.35,1.3,gap));}if(deck>.5)c+=reflection(z);}
gl_FragColor=vec4(c*(1.-min(.28,occ*.042)),1.);}`);
 const bright=shader({source:{value:shaded.texture}},'varying vec2 vUv;uniform sampler2D source;void main(){vec3 c=texture2D(source,vUv).rgb;float p=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(1.,2.5,p),1.);}');
 const blur=shader({source:{value:a.texture},stepSize:{value:new THREE.Vector2()}},'varying vec2 vUv;uniform sampler2D source;uniform vec2 stepSize;void main(){vec3 c=texture2D(source,vUv).rgb*.227027;c+=(texture2D(source,vUv+stepSize*1.384615).rgb+texture2D(source,vUv-stepSize*1.384615).rgb)*.316216;c+=(texture2D(source,vUv+stepSize*3.230769).rgb+texture2D(source,vUv-stepSize*3.230769).rgb)*.070270;gl_FragColor=vec4(c,1.);}');
 const composite=shader({source:{value:shaded.texture},bloom:{value:a.texture},strength:{value:quality==='high'?.26:.18},time:{value:0},stress:{value:0}},`varying vec2 vUv;uniform sampler2D source,bloom;uniform float strength,time,stress;void main(){vec3 c=texture2D(source,vUv).rgb;vec2 o=(vUv-.5)*stress*.004;if(stress>.001){c.r=texture2D(source,vUv+o).r;c.b=texture2D(source,vUv-o).b;}c+=texture2D(bloom,vUv).rgb*strength;c*=1.-smoothstep(.12,.85,distance(vUv,vec2(.5)))*.12;gl_FragColor=vec4(c,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 float grain=fract(sin(dot(gl_FragCoord.xy+floor(time*24.),vec2(12.9898,78.233)))*43758.5453)-.5;gl_FragColor.rgb+=grain*.004;}`,true);
 shaded.samples=quality==='high'?safeSamples:0;
 let disposed=false;
 function pass(material,to){quad.material=material;renderer.setRenderTarget(to);renderer.render(scene,camera);}
 function render(world,view,s={}){renderer.setRenderTarget(target);if(s.drawWorld)s.drawWorld();else if(s.draw)s.draw(world,view);else renderer.render(world,view);ao.uniforms.range.value.set(view.near,view.far);
 deckUniforms.deck.value = s.deck && quality==='high' ? 1 : 0;
 if(deckUniforms.deck.value){
   deckUniforms.toWorld.value.setFromMatrix4(view.matrixWorld);
   deckUniforms.toEye.value.setFromMatrix4(view.matrixWorldInverse);
   deckUniforms.focal.value.set(view.projectionMatrix.elements[0],view.projectionMatrix.elements[5]);
   deckUniforms.eye.value.setFromMatrixPosition(view.matrixWorld);
 }
 pass(ao,shaded);if(s.drawWeapon){renderer.setRenderTarget(shaded);s.drawWeapon();}pass(bright,a);blur.uniforms.source.value=a.texture;blur.uniforms.stepSize.value.set(1/a.width,0);pass(blur,b);blur.uniforms.source.value=b.texture;blur.uniforms.stepSize.value.set(0,1/a.height);pass(blur,a);composite.uniforms.time.value=s.time||0;composite.uniforms.stress.value=s.stress||0;pass(composite,null);}
 function resize(){renderer.getDrawingBufferSize(size);target.setSize(size.x,size.y);shaded.setSize(size.x,size.y);a.setSize(Math.max(1,size.x>>2),Math.max(1,size.y>>2));b.setSize(a.width,a.height);ao.uniforms.pixel.value.set(1/size.x,1/size.y);}
 function dispose(){if(disposed)return;disposed=true;target.dispose();target.depthTexture.dispose();shaded.dispose();a.dispose();b.dispose();geometry.dispose();ao.dispose();bright.dispose();blur.dispose();composite.dispose();}
 return {render,resize,dispose,setQuality(){},stats:()=>({mode:'hdr-bloom',ao:quality==='high',width:target.width,height:target.height,samples:target.samples,msaaSupported:safeSamples,bloomWidth:a.width,bloomHeight:a.height}),mode:'hdr-bloom'};
}
