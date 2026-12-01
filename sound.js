let audioCtx, master, fireGain, audioEnabled = false, audioBusy = false;
function buildAmbience() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  audioCtx = new Audio();
  const seconds=9, samples=Math.ceil(audioCtx.sampleRate*seconds);
  master = audioCtx.createGain(); master.gain.value = 0; master.connect(audioCtx.destination);
  const wind=audioCtx.createBuffer(1,samples,audioCtx.sampleRate);
  const coals=audioCtx.createBuffer(1,samples,audioCtx.sampleRate);
  const w=wind.getChannelData(0), c=coals.getChannelData(0);
  let smooth=0, crackle=0;
  for (let i=0;i<samples;i++) {
    const n=Math.random()*2-1;
    smooth=(smooth+.023*n)/1.023;
    w[i]=smooth*(.95+.22*Math.sin(i/samples*4*Math.PI));
    if(Math.random()<.00022) crackle=.2+Math.random()*.55;
    crackle*=.994;
    c[i]=n*crackle;
  }
  const air=audioCtx.createBufferSource(); air.buffer=wind; air.loop=true; air.connect(master); air.start();
  const fire=audioCtx.createBufferSource(); fire.buffer=coals; fire.loop=true;
  fireGain=audioCtx.createGain(); fireGain.gain.value=lights.get('hearth')?.13:0;
  fire.connect(fireGain); fireGain.connect(master); fire.start();
}
$('#audio').onclick = async () => {
  if (audioBusy) return;
  audioBusy=true;
  try {
    if (!audioCtx) buildAmbience();
    const next=!audioEnabled;
    if(next) await audioCtx.resume();
    master.gain.setTargetAtTime(next?.56:0,audioCtx.currentTime,.09);
    audioEnabled=next;
    $('#audio').setAttribute('aria-pressed',next);
    $('#audio use').setAttribute('href',next?'#i-sound':'#i-mute');
    $('#status').textContent=next?'环境声已开启':'环境声已静音';
  } catch { $('#status').textContent='此浏览器暂时无法播放环境声'; }
  finally { audioBusy=false; }
};
