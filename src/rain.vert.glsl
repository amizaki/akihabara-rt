precision highp float;
precision highp int;
uniform mat4 projectionMatrix;
uniform mat4 viewMatrix;
uniform vec3 cameraPosition;
uniform sampler2D roof;
uniform float clockSec;
uniform float rain;
out float vL;
float random1(float n){return fract(sin(n*12.9898)*43758.5453123);}
void main(){
 float i=floor(float(gl_VertexID)*.5);
 vec3 cell=vec3(27.,27.,14.);
 float f=mod(float(gl_VertexID),2.);
 float a=random1(i+.42);
 vec3 seed=vec3(random1(i*.13+21.),random1(i*.33+.65),a);
 vec3 speed=vec3(1.36,-.533, -10.3-5.3*random1(i+.681));
 vec3 v=(fract(seed+clockSec*speed/cell-cameraPosition/cell)-.5)*cell;
 vec3 p=cameraPosition+v;
 float far=length(v);
 vec3 mask=textureLod(roof,(p.xy+vec2(432.,252.))/vec2(864.,720.),0.).rgb;
 float over=mask.x*127.5-7.84;
 float visible=step(over,p.z+.01)*step(-.029,p.z)*smoothstep(.61,1.71,far)*(1.-smoothstep(8.,14.,far));
 vL=visible*(.091+.155*a)*rain*mix(.39,1.,f);
 gl_Position=projectionMatrix*viewMatrix*vec4(p-speed*(.0107+.0071*a)*f,1.);
}
