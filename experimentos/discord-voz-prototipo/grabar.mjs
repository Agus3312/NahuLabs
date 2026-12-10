// PROTOTIPO DESCARTABLE. Entra a un canal de voz, graba N segundos
// (un archivo .wav por persona) y sale. Sirve para saber si la recepción
// de audio funciona con el cifrado DAVE de Discord.
import { Client, GatewayIntentBits } from 'discord.js';
import {
  joinVoiceChannel, entersState, VoiceConnectionStatus, EndBehaviorType,
} from '@discordjs/voice';
import prism from 'prism-media';
import { writeFileSync, mkdirSync } from 'node:fs';

const { DISCORD_TOKEN, GUILD_ID, CHANNEL_ID } = process.env;
const SEGUNDOS = Number(process.env.SEGUNDOS ?? 30);
if (!DISCORD_TOKEN || !GUILD_ID || !CHANNEL_ID) {
  console.error('Faltan variables en .env (mirá .env.example)');
  process.exit(1);
}

const carpeta = `grabaciones/${new Date().toISOString().replace(/[:.]/g, '-')}`;
mkdirSync(carpeta, { recursive: true });

const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates] });
const stats = new Map(); // userId -> { nombre, paquetes, bytes }
const streams = [];
const finales = [];

function guardarWav(ruta, pcm) {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVE', 8);
  h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22);
  h.writeUInt32LE(48000, 24); h.writeUInt32LE(48000 * 4, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  writeFileSync(ruta, Buffer.concat([h, pcm]));
}

client.once('clientReady', async () => {
  console.log(`Conectado como ${client.user.tag}`);
  const guild = await client.guilds.fetch(GUILD_ID);
  const conn = joinVoiceChannel({
    channelId: CHANNEL_ID, guildId: GUILD_ID,
    adapterCreator: guild.voiceAdapterCreator,
    selfDeaf: false, selfMute: true,
    debug: true,
  });
  conn.on('debug', (m) => { if (/dave|decrypt|error/i.test(m)) console.log('[debug]', m); });
  conn.on('stateChange', (a, b) => console.log(`[estado] ${a.status} -> ${b.status}`));
  conn.on('error', (e) => console.error('[error conexión]', e));

  try {
    await entersState(conn, VoiceConnectionStatus.Ready, 20_000);
  } catch {
    console.error('No llegó a Ready en 20 s. Revisá permisos del bot en el canal.');
    process.exit(2);
  }
  console.log(`En el canal. Grabando ${SEGUNDOS} s... hablen.`);

  conn.receiver.speaking.on('start', async (userId) => {
    if (stats.has(userId)) return; // ya lo estamos grabando
    const miembro = await guild.members.fetch(userId).catch(() => null);
    const nombre = (miembro?.displayName ?? userId).replace(/[^\w-]/g, '_');
    const s = { nombre, paquetes: 0, bytes: 0 };
    stats.set(userId, s);
    console.log(`Grabando a ${nombre}`);

    const opus = conn.receiver.subscribe(userId, { end: { behavior: EndBehaviorType.Manual } });
    opus.on('data', (p) => { s.paquetes++; s.bytes += p.length; });
    const pcm = [];
    const decoder = new prism.opus.Decoder({ rate: 48000, channels: 2, frameSize: 960 });
    decoder.on('data', (c) => pcm.push(c));
    decoder.on('error', (e) => console.error(`[error decodificando ${nombre}]`, e.message));
    opus.pipe(decoder);
    finales.push(() => guardarWav(`${carpeta}/${nombre}.wav`, Buffer.concat(pcm)));
  });

  setTimeout(() => {
    streams.forEach((s) => s.push(null));
    setTimeout(() => {
      finales.forEach((f) => f());
      conn.destroy();
      console.log('\n=== RESULTADO ===');
      if (stats.size === 0) console.log('No se recibió audio de nadie. ❌');
      for (const s of stats.values()) {
        console.log(`${s.nombre}: ${s.paquetes} paquetes (${(s.bytes / 1024).toFixed(1)} KB) ${s.paquetes > 50 ? '✅' : '⚠️ muy poco'}`);
      }
      console.log(`Archivos en ${carpeta}/ (escuchalos para ver si se oyen bien)`);
      client.destroy();
    }, 1000);
  }, SEGUNDOS * 1000);
});

client.login(DISCORD_TOKEN);
