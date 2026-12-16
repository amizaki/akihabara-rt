precision highp float;
precision highp sampler2D;
uniform sampler2D source;
uniform sampler2D depthTex;
uniform sampler2D history;
uniform mat4 reprojection;
uniform vec2 clipInfo;
uniform float keep;
uniform vec2 texel;
in vec2 uv;
out vec4 color;
// Store luma-compressed neighbourhoods so bright emissive signs retain coloured edges.
vec3 packLight(vec3 c){
 return c/(1.+dot(c,vec3(.22,.69,.09)));
}
vec3 unpackLight(vec3 c){
 return c/max(.035,1.-dot(c,vec3(.22,.69,.09)));
}
void main(){
 float z=texture(depthTex,uv).r;
 float depth=z*cityLogRange;
 float distanceZ=cityDistance(z);
 vec3 center=texture(source,uv).rgb;
 // Rebuild the original homogeneous position. Its previous w is the
 // expected eye-space distance at the history sample.
 float clipZ=distanceZ+2.*clipInfo.x*(distanceZ-clipInfo.y)/(clipInfo.y-clipInfo.x);
 vec4 prev=reprojection*vec4((uv*2.-1.)*distanceZ,clipZ,distanceZ);
 vec3 uvz=.5+.5*prev.xyz/max(.00001,prev.w);
 if(keep<.001||prev.w<.001||max(abs(uvz.x-.5),abs(uvz.y-.5))>.4999){
  color=vec4(center,depth);
  return;
 }
 vec4 past=texture(history,uvz.xy);
 vec3 low=packLight(center),high=low;
 vec3 avg=vec3(0.),moment=vec3(0.);
 for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
  vec3 q=packLight(texture(source,uv+texel*vec2(float(i),float(j))).rgb);
  low=min(low,q);high=max(high,q);
  avg+=q;moment+=q*q;
 }
 avg*=1./9.;
 vec3 sigma=sqrt(max(vec3(.00001),moment*(1./9.)-avg*avg));
 vec3 m=packLight(center),last=packLight(past.rgb);
 vec3 upper=min(high,avg+sigma*1.55),lower=max(low,avg-sigma*1.55);
 vec3 median=.5*(upper+lower),span=.5*abs(upper-lower)+.003;
 vec3 diff=last-median,c=abs(diff)/span;
 vec3 bounded=median+diff/max(1.,max(c.x,max(c.y,c.z)));
 float delta=abs(past.a-log2(1.+prev.w));
 float valid=1.-smoothstep(.014,.163,delta);
 float travel=length((uvz.xy-uv)/texel);
 float agreement=1.-smoothstep(.093,.52,length(m-last));
 float weight=keep*mix(.45,1.,valid)*(.63+.37*agreement)*mix(1.,.78,smoothstep(3.,35.,travel));
 vec3 now=unpackLight(mix(m,bounded,weight));
 color=vec4(clamp(now,.0,24.),depth);
}
