const { spawn } = require('node:child_process');
const ip = process.argv[2];
if (!/^(10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d+\.\d+)$/.test(ip || '') || ip.split('.').some(n => Number(n)>255)) {
  console.error('用法：node scripts/build-mp-lan.cjs <电脑局域网 IPv4>'); process.exit(1);
}
const child = spawn(process.execPath, ['node_modules/@dcloudio/vite-plugin-uni/bin/uni.js','build','-p','mp-weixin'], {
  stdio:'inherit', windowsHide:true,
  env:{...process.env,VITE_WITHUS_API_URL:`http://${ip}:5174/api`,VITE_WITHUS_ALLOW_LAN:'true'}
});
child.on('error', e=>{console.error(e.message);process.exitCode=1;});
child.on('exit',code=>{process.exitCode=code??1;});
