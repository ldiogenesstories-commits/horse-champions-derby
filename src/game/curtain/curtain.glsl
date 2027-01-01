// Bends the curtain picture. Distances are in pixels of the picture; y runs down from the top.
precision highp float;
uniform sampler2D tex; uniform vec2 px, src; uniform float t, close, lag, shut;
const float PI = 3.14159265;
float ease(float v){ v=clamp(v,0.,1.); return v<.5 ? 4.*v*v*v : 1.-pow(2.-2.*v,3.)/2.; }
// Adds one panel over col. X is measured from the panel's own side of the screen.
vec4 panel(vec4 col, float X, float y, float side, float e, float sway, float halfW, float near){
  float dd = e - X;
  if (dd <= -24.) return col;
  if (dd < 0.) { float s = 1.+dd/24.; s = .34*s*s; return vec4(col.rgb*(1.-s), col.a+(1.-col.a)*s); } // soft shadow
  float srcHalf = src.x*.5, k = min(1., srcHalf/halfW);
  float r = clamp(.5+.5*max(e,0.)/halfW, .5, 1.);            // how far the folds have spread
  float ds = dd<near ? dd : near+(dd-near)*k/r;
  float ramp = smoothstep(0., 75., ds-near), sq = 1.-r;
  ds += sway*ramp;
  float ph = 2.*PI*ds/93.;
  ds += sq*18.*sin(ph)*ramp;
  ds = abs(ds); if (ds > srcHalf-1.) ds = 2.*(srcHalf-1.)-ds;
  vec3 c = texture2D(tex, vec2((srcHalf + side*max(ds,.5))/src.x, y/src.y)).rgb;
  c *= 1.+sq*.62*(cos(ph)-.35)*ramp;
  float cov = clamp(dd,0.,1.);
  return mix(col, vec4(clamp(c,0.,1.),1.), cov);
}
void main(){
  float s = src.y/px.y, x = gl_FragCoord.x*s, y = src.y-gl_FragCoord.y*s, W = px.x*s, halfW = W*.5;
  float near = src.y>src.x ? 66. : 50., v = y/src.y, l = lag*pow(v,1.5), t1 = close+lag+shut;
  float p = t<t1 ? ease((t-l)/close) : 1.-ease((t-t1-l)/close);
  float e = -36.+p*(halfW+38.), b = t-close*.9-l, sway = 0.;
  if (b>0. && t<t1) e += 10.*sin(min(b/.34,1.)*PI);
  float q = t-close*.8;
  if (q>0. && t<t1) sway = 13.*sin(q*11.)*exp(-q*5.5)*(.25+.75*v)*clamp(q*12.,0.,1.);
  vec4 col = panel(vec4(0.), x, y, -1., e, sway, halfW, near);
  gl_FragColor = panel(col, W-x, y, 1., e, sway, halfW, near);
}
