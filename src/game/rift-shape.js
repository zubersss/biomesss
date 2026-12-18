// Half widths in equal height bands. The player, particle crossings,
// destination view and rim all use the same opening. Both ends mirror
// one another on exit. Keep the waist wide enough to walk through.
export const widths=[0,.27,.43,.62,.73,.84,.90,1,.89,.77,.55,.39,.21,.08,0];
export const riftSegments=2*(widths.length-1);
export function riftWidth(h) {
  if(Math.abs(h)>=1)return 0;
  const t=(h+1)*riftSegments/4, low=Math.floor(t);
  return widths[low]+(widths[low+1]-widths[low])*(t-low);
}
export const riftOutline=/* wgsl */`
const seamWidths=array<f32,${widths.length}>(${widths.map(v=>v.toFixed(3)).join(',')});
fn seamCorner(index:u32)->vec2f{
  let row=min(index,${riftSegments}u-index);
  let x=select(seamWidths[row],-seamWidths[row],index>${riftSegments/2}u);
  return vec2f(x,f32(row)*(4./${riftSegments}.)-1.);
}`;
