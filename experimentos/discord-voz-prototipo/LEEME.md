# Prototipo descartable: ¿el bot puede escuchar la voz?

Solo prueba si un bot recibe audio de un canal de voz con el cifrado DAVE de Discord.
No es el bot final. Se borra cuando terminemos la prueba.

## 1. Crear el bot (5 min)
1. https://discord.com/developers/applications → **New Application**.
2. **Bot** → **Reset Token** → copiá el token (no lo compartas con nadie).
3. **OAuth2 → URL Generator**: marcá `bot`; permisos `View Channels`, `Connect`.
   Abrí la URL generada e invitá el bot a tu servidor.
4. En Discord: Ajustes → Avanzado → **Modo desarrollador**. Clic derecho en el
   servidor → *Copiar ID* (GUILD_ID); clic derecho en el canal de voz → *Copiar ID* (CHANNEL_ID).

## 2. En la mini PC (Ubuntu)
```bash
# Node 22 (si `node -v` da menos de 22.12)
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs git

git clone -b claude/ecstatic-brown-gwkdck https://github.com/Agus3312/NahuLabs.git
cd NahuLabs/experimentos/discord-voz-prototipo
npm install
cp .env.example .env && nano .env   # completá token e IDs
```

## 3. Probar
1. Entrá al canal de voz (idealmente con otra persona).
2. `npm start` y hablen durante 30 s.
3. Pasame la salida completa de la terminal y además `lscpu | head -20` y `free -h`.

Escuchá los `.wav` de `grabaciones/`: si se oye bien, funciona.
