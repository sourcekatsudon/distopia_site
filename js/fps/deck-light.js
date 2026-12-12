// Screen-space reflection in the existing HDR pass. The gun has not been drawn
// yet. Reconstruct points from view depth so wall panels never become mirrors.
export const deckLight = `
uniform mat3 toWorld, toEye;
uniform vec2 focal;
uniform vec3 eye;
uniform float deck;

float fleck(vec2 p){
  vec3 q = fract(p.xyx*vec3(.1031,.1030,.0973));
  q += dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float brush(vec2 p){
  vec2 a=floor(p), b=fract(p);
  b=b*b*(3.-2.*b);
  return mix(mix(fleck(a),fleck(a+vec2(1,0)),b.x),
             mix(fleck(a+vec2(0,1)),fleck(a+vec2(1,1)),b.x),b.y);
}
vec3 reflection(float z) {
  vec3 viewRay=vec3((vUv*2.-1.)/focal,-1.);
  vec3 ray=toWorld*viewRay;
  vec3 wp=eye+z*ray;
  if(abs(wp.y-.04)>.009 || z>22. || ray.y>=-.015) return vec3(0.);
  float rough=brush(wp.xz*vec2(7.,65.))-.5;
  float wet=brush(wp.xz*vec2(1.3,2.1))*.6+brush(wp.xz*vec2(3.,7.))*.4;
  vec3 reflected=ray;
  reflected.y=-reflected.y+rough*.032;
  reflected.x+=(brush(wp.xz*vec2(26.,50.))-.5)*.013;
  vec3 stepV=toEye*reflected;
  vec3 origin=viewRay*z;
  float last=.04;
  for(int i=0;i<14;++i){
    float n=float(i)+1.;
    float t=.082*n+.081*n*n;
    vec3 p=origin+stepV*t;
    if(p.z>=-.05) break;
    vec2 q=.5-.5*focal*p.xy/p.z;
    if(any(greaterThan(abs(q-.5),vec2(.498)))) break;
    float gap=-p.z-zAt(q);
    if(gap>=0.){
      // Converge on the front face and reject foreground occluders.
      for(int k=0;k<3;k++){
        float mid=(last+t)*.5;
        vec3 u=origin+stepV*mid;
        vec2 uv=.5-.5*focal*u.xy/u.z;
        if(-u.z>=zAt(uv)){t=mid;q=uv;}else last=mid;
      }
      if(abs((origin.z+stepV.z*t)+zAt(q))>.43)break;
      vec2 spread=pixel*vec2(1.6,2.4)*(1.6-wet);
      vec3 lit=texture2D(source,q).rgb*.4+
        .15*(texture2D(source,q+spread).rgb+texture2D(source,q-spread).rgb+
             texture2D(source,q+vec2(-spread.x,spread.y)).rgb+
             texture2D(source,q+vec2(spread.x,-spread.y)).rgb);
      float fresnel=pow(1.-abs(normalize(ray).y),2.);
      float fade=1.-smoothstep(.38,.5,max(abs(q.x-.5),abs(q.y-.5)));
      return min(lit,vec3(3.))*fade*(.08+.31*fresnel)*(.25+wet+rough*.36)
          *(1.-smoothstep(11.,22.,z));
    }
    last=t;
  }
  return vec3(0.);
}`;
