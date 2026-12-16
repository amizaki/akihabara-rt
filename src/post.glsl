precision highp float;
precision highp sampler2D;
in vec2 uv;
out vec4 color;
uniform sampler2D sceneTex;
uniform sampler2D depthTex;
uniform sampler2D bloom0;
uniform sampler2D bloom1;
uniform sampler2D bloom2;
uniform vec2 texel;
uniform float exposure;
uniform float glow;
uniform float sharp;
uniform float grade;
uniform float amount;
uniform float temporal;
float sat1(float v){return clamp(v,0.,1.);}
float luminance(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
float zScene(vec2 p){
 return cityDistance(texture(depthTex,p).r);
}
vec3 raw(vec2 v){return texture(sceneTex,v).rgb;}
float interleaved(vec2 xy){return fract(52.982f*fract(dot(xy,vec2(.06711056,.00583715))));}
float ao(float z){
 if(z>77.||amount<.01)return 1.;
 float occ=0.,w=0.;
 float angle=interleaved(gl_FragCoord.xy)*6.283185;
 vec2 v=vec2(cos(angle),sin(angle));
 mat2 rot=mat2(-.737369,.67549,-.67549,-.737369);
 float radius=clamp(128./max(z,1.),3.2,42.);
 for(int i=0;i<8;i++){
  float t=(float(i)+1.)*.125;
  vec2 dir=v*texel*t*radius;
  float a=z-zScene(uv+dir);
  float b=z-zScene(uv-dir);
  float h=max(.007,z*.0017);
  float c=.56+.009*z;
  float da=smoothstep(h,.065+.004*z,a)*(1.-smoothstep(.021,c,abs(a)));
  float db=smoothstep(h,.065+.004*z,b)*(1.-smoothstep(.021,c,abs(b)));
  float crease=smoothstep(.01,.15,abs((a+b)/(abs(a)+abs(b)+.0001)));
  occ+=(da+db)*crease;
  v=rot*v;
 }
 return max(.59,1.-occ*(.058*amount));
}
vec3 tone(vec3 c){
 vec3 v=max(vec3(.00001),c);
 // Soft shoulder and slight highlight desaturation.
 vec3 x=(v*(2.51*v+.03))/(v*(2.43*v+.59)+.14);
 x=mix(x,vec3(luminance(x)),.032+.076*smoothstep(.76,1.,luminance(x)));
 return clamp(x,0.,1.);
}
vec3 toGamma(vec3 c){return max(1.055*pow(c,vec3(1./2.4))-.055,vec3(0.));}
vec3 fxaa(vec3 center){
 vec3 A=raw(uv+vec2(-1.,1.)*texel);
 vec3 B=raw(uv+vec2( 1.,1.)*texel);
 vec3 C=raw(uv+vec2(-1.,-1.)*texel);
 vec3 D=raw(uv+vec2(1.,-1.)*texel);
 vec4 y=sqrt(max(vec4(.0),vec4(luminance(A),luminance(B),luminance(C),luminance(D))));
 float m=sqrt(max(.0,luminance(center)));
 float ma=max(max(y.r,y.g),max(y.b,y.a)),mi=min(min(y.r,y.g),min(y.b,y.a));
 float contrast=ma-mi;
 if(contrast<max(.021,.072*ma))return max(vec3(.0),center*(1.+sharp)-(A+B+C+D)*(.25*sharp));
 vec2 dir=vec2(-((y.r+y.g)-(y.b+y.a)),(y.r+y.b)-(y.g+y.a));
 float adjust=1./(min(abs(dir.x),abs(dir.y))+max(.004,dot(y,vec4(.03125))));
 dir=clamp(dir*adjust,vec2(-5.),vec2(5.))*texel;
 vec3 a=.5*(raw(uv-dir*.1667)+raw(uv+dir*.1667));
 vec3 b=a*.5+.25*(raw(uv-.50*dir)+raw(uv+.50*dir));
 float probe=sqrt(max(0.,luminance(b)));
 vec3 target=probe<min(mi,m)||probe>max(ma,m)?a:b;
 return mix(center,target,mix(.72,.19,temporal));
}
void main(){
 vec3 c=fxaa(raw(uv));
 if(temporal>.02){
  vec3 surround=raw(uv+vec2(texel.x,0.))+raw(uv-vec2(texel.x,0.))+raw(uv+vec2(0.,texel.y))+raw(uv-vec2(0.,texel.y));
  vec3 highpass=c-.25*surround;
  c=max(.72*c,c+clamp(highpass,-.24,.24)*temporal*.156);
 }
 float z=zScene(uv);
 c*=ao(z);
 vec3 bloom=texture(bloom0,uv).rgb*.293+texture(bloom1,uv).rgb*.346+texture(bloom2,uv).rgb*.361;
 c+=bloom*glow;
 vec2 pos=uv-.5;
 float v=dot(pos,pos);
 c*=1.-.75*v*v- .184*v;
 c*=exposure;
 vec3 outColor=tone(c);
 float intensity=luminance(outColor);
 outColor*=mix(vec3(.95,1.008,1.076),vec3(1.036,1.002,.941),smoothstep(.04,.674,intensity)*.763+.17*grade);
 outColor=toGamma(max(outColor,.0));
 outColor+=vec3(.013,.015,.021)*(1.-smoothstep(.0,.22,intensity));
 outColor+=(interleaved(gl_FragCoord.xy)-.5)*.004;
 color=vec4(outColor,1.);
}
