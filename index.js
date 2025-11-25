require('./setting')
// Cloud Environment Setup
process.on('unhandledRejection', (reason, promise) => {
    console.log('🔴 Unhandled Rejection at:', promise, 'reason:', reason);
});

process.on('uncaughtException', (error) => {
    console.log('🔴 Uncaught Exception:', error);
    console.log('🔄 Restarting bot...');
    setTimeout(() => {
        process.exit(1);
    }, 5000);
});

// Handle graceful shutdown
process.on('SIGINT', () => {
    console.log('🔄 Received SIGINT. Shutting down gracefully...');
    process.exit(0);
});

process.on('SIGTERM', () => {
    console.log('🔄 Received SIGTERM. Shutting down gracefully...');
    process.exit(0);
});

// Cloud session persistence
if (process.env.RAILWAY_ENVIRONMENT || process.env.NODE_ENV === 'production') {
    console.log('☁️ Running in cloud environment');
    global.sessionName = './session'; // Pastikan session disimpan di folder yang tepat
}
// ========== END CLOUD SETUP ==========
global.autoDeleteConfig = global.autoDeleteConfig || {};
const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion, generateForwardMessageContent, prepareWAMessageMedia, generateWAMessageFromContent, generateMessageID, downloadContentFromMessage, makeInMemoryStore, jidDecode, getAggregateVotesInPollMessage, proto, makeCacheableSignalKeyStore } = require("@whiskeysockets/baileys")
const fs = require('fs')
const pino = require('pino')
const chalk = require('chalk')
const path = require('path')
const readline = require("readline");
const axios = require('axios')
const FileType = require('file-type')
const yargs = require('yargs/yargs')
const _ = require('lodash')
const groupAlert = require('./groupAlert');
const { Boom } = require('@hapi/boom')
const PhoneNumber = require('awesome-phonenumber')
const usePairingCode = true
const { imageToWebp, videoToWebp, writeExifImg, writeExifVid } = require('./lib/exif')
const { smsg, isUrl, generateMessageTag, getBuffer, getSizeMedia, fetchJson, await, sleep } = require('./lib/myfunc')
const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
const question = (text) => new Promise((resolve) => rl.question(text, resolve))
//=================================================//
var low
try {
low = require('lowdb')
} catch (e) {
low = require('./lib/lowdb')}
//=================================================//
const { Low, JSONFile } = low
const mongoDB = require('./lib/mongoDB')
//=================================================//
//=================================================//
const store = makeInMemoryStore({ logger: pino().child({ level: 'silent', stream: 'store' }) })
//=================================================//
global.opts = new Object(yargs(process.argv.slice(2)).exitProcess(false).parse())
global.db = new Low(
/https?:\/\//.test(opts['db'] || '') ?
new cloudDBAdapter(opts['db']) : /mongodb/.test(opts['db']) ?
new mongoDB(opts['db']) :
new JSONFile(`./src/database.json`)
)
global.DATABASE = global.db // Backwards Compatibility
global.loadDatabase = async function loadDatabase() {
if (global.db.READ) return new Promise((resolve) => setInterval(function () { (!global.db.READ ? (clearInterval(this), resolve(global.db.data == null ? global.loadDatabase() : global.db.data)) : null) }, 1 * 1000))
if (global.db.data !== null) return
global.db.READ = true
await global.db.read()
global.db.READ = false
global.db.data = {
users: {},
chats: {},
game: {},
database: {},
settings: {},
setting: {},
others: {},
sticker: {},
...(global.db.data || {})}
  global.db.chain = _.chain(global.db.data)}
loadDatabase()
//=================================================//
//=================================================//
async function connectToWhatsApp() {
    try {
        console.log('🔄 Connecting to WhatsApp...');
        const { state, saveCreds } = await useMultiFileAuthState(global.sessionName)
        const { version } = await fetchLatestBaileysVersion(); 
        
        const dipmx = makeWASocket({
            printQRInTerminal: !usePairingCode,
            syncFullHistory: true,
            markOnlineOnConnect: true,
            connectTimeoutMs: 60000, 
            defaultQueryTimeoutMs: 0,
            keepAliveIntervalMs: 10000,
            generateHighQualityLinkPreview: true, 
            patchMessageBeforeSending: (message) => {
                const requiresPatch = !!(
                    message.buttonsMessage 
                    || message.templateMessage
                    || message.listMessage
                );
                if (requiresPatch) {
                    message = {
                        viewOnceMessage: {
                            message: {
                                messageContextInfo: {
                                    deviceListMetadataVersion: 2,
                                    deviceListMetadata: {},
                                },
                                ...message,
                            },
                        },
                    };
                }
                return message;
            },
            version,
            browser: ["Windows", "Chrome", "20.0.04"],
            logger: pino({ level: 'fatal' }),
            auth: { 
                creds: state.creds, 
                keys: makeCacheableSignalKeyStore(state.keys, pino().child({ 
                    level: 'silent', 
                    stream: 'store' 
                })), 
            }
        });

        if(usePairingCode && !dipmx.authState.creds.registered) {
            const phoneNumber = await question('\nSilahkan masukin nomor Whatsapp Awali dengan 62:\n');
            const code = await dipmx.requestPairingCode(phoneNumber, "USERDULZ");
            console.log(`Pairing code: ${code}`)
        }
//=================================================//
ddipmx.decodeJid = (jid) => {
    if (!jid) return jid
    if (/:\d+@/gi.test(jid)) {
        let decode = jidDecode(jid) || {}
        return decode.user && decode.server && decode.user + '@' + decode.server || jid
    } else return jid
}
//=================================================//
// ========== AUTO DELETE SYSTEM ==========
// Tambahkan fungsi ini di file index.js sebelum dipmx.ev.on('messages.upsert')

// Fungsi deteksi mention grup di status
async function detectStatusGroupMention(message) {
    try {
        if (!message || !message.key || !message.message) return;
        
        const chatId = message.key.remoteJid;
        if (!chatId) return;
        
        console.log('🔍 [AUTO DELETE] Checking message in:', chatId);
        
        // Cek jika auto-delete aktif di grup ini
        if (!global.autoDeleteConfig || !global.autoDeleteConfig[chatId] || !global.autoDeleteConfig[chatId].enabled) {
            console.log('❌ [AUTO DELETE] System not enabled for this group');
            return;
        }
        
        if (!chatId.endsWith('@g.us')) {
            console.log('❌ [AUTO DELETE] Not a group message');
            return;
        }
        
        // DETEKSI PROTOCOL MESSAGE (STATUS MENTION)
        if (message.message.protocolMessage && typeof message.message.protocolMessage === 'object') {
            console.log('✅ [AUTO DELETE] Protocol message detected - STATUS MENTION');
            
            // Hapus langsung tanpa cek pattern
            await deleteMessageWithWarning(message, 'Menyebut grup di status pribadi');
            return;
        }
        
    } catch (error) {
        console.log('❌ [AUTO DELETE] Error:', error.message);
    }
}

// Fungsi deteksi saluran/channel
async function detectChannelMention(message) {
    try {
        console.log('🚨 [CHANNEL DETECT] START DETECTION =================');
        
        if (!message || !message.key || !message.message) {
            console.log('❌ [CHANNEL DETECT] Invalid message structure');
            return;
        }
        
        const chatId = message.key.remoteJid;
        if (!chatId) {
            console.log('❌ [CHANNEL DETECT] No chat ID');
            return;
        }
        
        console.log(`🔍 [CHANNEL DETECT] Checking: ${chatId}`);
        
        // ========== PERBAIKAN: CEK YANG LEBIH DETAIL ==========
        if (!global.autoDeleteConfig) {
            console.log('❌ [CHANNEL DETECT] global.autoDeleteConfig is UNDEFINED');
            return;
        }
        
        console.log(`🔍 [CHANNEL DETECT] Global config exists, checking group...`);
        
        const groupConfig = global.autoDeleteConfig[chatId];
        if (!groupConfig) {
            console.log(`❌ [CHANNEL DETECT] No config found for: ${chatId}`);
            console.log(`🔍 [CHANNEL DETECT] Available groups: ${Object.keys(global.autoDeleteConfig).join(', ') || 'NONE'}`);
            return;
        }
        
        console.log(`🔍 [CHANNEL DETECT] Group config:`, groupConfig);
        
        if (!groupConfig.enabled) {
            console.log(`❌ [CHANNEL DETECT] System DISABLED for: ${chatId}`);
            return;
        }
        
        console.log(`✅ [CHANNEL DETECT] System ENABLED for: ${chatId}`);
        
        if (!chatId.endsWith('@g.us')) {
            console.log('❌ [CHANNEL DETECT] Not a group message');
            return;
        }
        
        // Skip protocol message untuk channel detection
        if (message.message.protocolMessage) {
            console.log('⏩ [CHANNEL DETECT] Skipping protocol message');
            return;
        }
        
        let messageText = '';
        let messageType = '';
        
        // Extract text dari berbagai jenis pesan
        if (message.message.conversation && typeof message.message.conversation === 'string') {
            messageText = message.message.conversation;
            messageType = 'conversation';
        } else if (message.message.extendedTextMessage && 
                   message.message.extendedTextMessage.text && 
                   typeof message.message.extendedTextMessage.text === 'string') {
            messageText = message.message.extendedTextMessage.text;
            messageType = 'extendedText';
        } else if (message.message.imageMessage && 
                   message.message.imageMessage.caption && 
                   typeof message.message.imageMessage.caption === 'string') {
            messageText = message.message.imageMessage.caption;
            messageType = 'imageCaption';
        } else if (message.message.videoMessage && 
                   message.message.videoMessage.caption && 
                   typeof message.message.videoMessage.caption === 'string') {
            messageText = message.message.videoMessage.caption;
            messageType = 'videoCaption';
        }
        
        console.log(`📝 [CHANNEL DETECT] Message type: ${messageType}`);
        console.log(`📝 [CHANNEL DETECT] Text: "${messageText}"`);
        
        if (!messageText) {
            console.log('❌ [CHANNEL DETECT] No text content found');
            return;
        }
        
        // Convert to lowercase untuk case-insensitive detection
        const textLower = messageText.toLowerCase();
        
        // ========== CHANNEL DETECTION PATTERNS ==========
        const channelKeywords = [
            'saluran',
            'channel', 
            'lihat saluran',
            'all informasi',
            'gass',
            'follow channel',
            'join channel',
            'subscribe channel',
            'whatsapp.com/channel',
            'chat.whatsapp.com',
            'ikuti saluran',
            'channel resmi',
            'saluran resmi'
        ];
        
        let shouldDelete = false;
        let reason = '';
        let matchedKeyword = '';
        
        // Keyword matching
        for (const keyword of channelKeywords) {
            if (textLower.includes(keyword.toLowerCase())) {
                shouldDelete = true;
                reason = `Kata kunci channel terdeteksi: "${keyword}"`;
                matchedKeyword = keyword;
                console.log(`✅ [CHANNEL DETECT] Keyword matched: ${keyword}`);
                break;
            }
        }
        
        // Additional pattern for WhatsApp channel links
        if (textLower.includes('whatsapp.com/channel/')) {
            shouldDelete = true;
            reason = 'Link WhatsApp channel terdeteksi';
            console.log('✅ [CHANNEL DETECT] WhatsApp channel link detected');
        }
        
        if (shouldDelete) {
            console.log(`🗑️ [CHANNEL DETECT] DELETING MESSAGE - Reason: ${reason}`);
            console.log(`🗑️ [CHANNEL DETECT] Matched: ${matchedKeyword}`);
            await deleteMessageWithWarning(message, reason, true);
        } else {
            console.log('❌ [CHANNEL DETECT] No channel promotion detected');
        }
        
        console.log('🚨 [CHANNEL DETECT] END DETECTION =================\n');
        
    } catch (error) {
        console.log('❌ [CHANNEL DETECT] Error:', error.message);
    }
}

// Fungsi hapus pesan dengan peringatan
async function deleteMessageWithWarning(message, reason, deleteOwner = false) {
    try {
        if (!message || !message.key || !dipmx) {
            console.log('❌ [AUTO DELETE] Missing required parameters');
            return;
        }
        
        const chatId = message.key.remoteJid;
        const sender = message.key.participant || message.key.remoteJid;
        
        // Skip jika user owner DAN bukan channel message
        if (message.key.fromMe && !deleteOwner) {
            console.log('❌ Skipping owner message (non-channel)');
            return;
        }
        
        // Cek jika bot adalah admin
        let botIsAdmin = false;
        try {
            const groupMetadata = await dipmx.groupMetadata(chatId);
            const botParticipant = groupMetadata.participants.find(p => p.id === dipmx.user.id);
            botIsAdmin = botParticipant && (botParticipant.admin === 'admin' || botParticipant.admin === 'superadmin');
            console.log('Bot is admin:', botIsAdmin);
        } catch (error) {
            console.log('Error checking bot admin status:', error.message);
            return;
        }
        
        // Hanya hapus jika bot adalah admin
        if (botIsAdmin) {
            console.log('🗑️ Attempting to delete message...');
            await dipmx.sendMessage(chatId, {
                delete: {
                    remoteJid: chatId,
                    fromMe: false,
                    id: message.key.id,
                    participant: sender
                }
            });
            console.log('✅ Message deleted successfully');
            
            // Kirim warning (kecuali untuk owner)
            if (!message.key.fromMe) {
                console.log('⚠️ Sending warning...');
                const warningMessage = `⚠️ *PERINGATAN* ⚠️\n\n` +
                                      `Pesan Anda telah dihapus karena:\n` +
                                      `*${reason}*\n\n` +
                                      `Dilarang menyebutkan status atau promosi channel!`;
                
                await dipmx.sendMessage(chatId, {
                    text: warningMessage,
                    mentions: [sender]
                });
                console.log('✅ Warning sent');
            }
        } else {
            console.log('❌ Bot is not admin, cannot delete message');
        }
        
    } catch (error) {
        console.log('❌ Error in delete system:', error.message);
    }
}
// ========== END AUTO DELETE SYSTEM ==========



dipmx.ev.on('messages.upsert', async chatUpdate => {
    const message = chatUpdate.messages[0];
    
    // ========== AUTO DELETE SYSTEM ==========
    if (message) {
        await detectStatusGroupMention(message);      // Mention grup di status
        await detectChannelMention(message);          // Promosi channel
    }
    // ========== END AUTO DELETE ==========
    
    // ========== AUTO-DELETE SYSTEM INITIALIZATION ==========
console.log('🔄 Initializing Auto-Delete System...');

// Pastikan global config ada
if (typeof global.autoDeleteConfig === 'undefined') {
    global.autoDeleteConfig = {};
    console.log('✅ Created global.autoDeleteConfig');
} else {
    console.log(`✅ global.autoDeleteConfig already exists with ${Object.keys(global.autoDeleteConfig).length} groups`);
}

// Fungsi untuk cek status grup
function isAutoDeleteEnabled(chatId) {
    if (!global.autoDeleteConfig) {
        console.log('❌ global.autoDeleteConfig is undefined');
        return false;
    }
    
    const config = global.autoDeleteConfig[chatId];
    const isEnabled = config && config.enabled === true;
    
    console.log(`🔍 AutoDelete Check - Group: ${chatId}, Enabled: ${isEnabled}`);
    
    return isEnabled;
}
    
    try {
        mek = chatUpdate.messages[0]
        if (!mek.message) return
        mek.message = (Object.keys(mek.message)[0] === 'ephemeralMessage') ? mek.message.ephemeralMessage.message : mek.message
        if (mek.key && mek.key.remoteJid === 'status@broadcast') return
        if (!dipmx.public && !mek.key.fromMe && chatUpdate.type === 'notify') return
        if (mek.key.id.startsWith('BAE5') && mek.key.id.length === 16) return
        m = smsg(dipmx, mek, store)
        require("./dipmx")(dipmx, m, chatUpdate, store)
    } catch (err) {
        console.log(err)
    }
})

dipmx.ev.on('call', async (celled) => {
    let botNumber = await dipmx.decodeJid(dipmx.user.id)
    let koloi = global.anticall
    if (!koloi) return
    console.log(celled)
    for (let kopel of celled) {
        if (kopel.isGroup == false) {
            if (kopel.status == "offer") {
                let nomer = await dipmx.sendTextWithMentions(kopel.from, `*${dipmx.user.name}* tidak bisa menerima panggilan ${kopel.isVideo ? `video` : `suara`}. Maaf @${kopel.from.split('@')[0]} kamu akan diblokir. Silahkan hubungi Owner membuka blok !`)
                dipmx.sendContact(kopel.from, owner.map( i => i.split("@")[0]), nomer)
                await sleep(8000)
                await dipmx.updateBlockStatus(kopel.from, "block")
            }
        }
    }
})
//=================================================//
//=================================================//
dipmx.ev.on('contacts.update', update => {
for (let contact of update) {
let id = dipmx.decodeJid(contact.id)
if (store && store.contacts) store.contacts[id] = { id, name: contact.notify }}})
//=================================================//
dipmx.getName = (jid, withoutContact  = false) => {
id = dipmx.decodeJid(jid)
withoutContact = dipmx.withoutContact || withoutContact 
let v
if (id.endsWith("@g.us")) return new Promise(async (resolve) => {
v = store.contacts[id] || {}
if (!(v.name || v.subject)) v = dipmx.groupMetadata(id) || {}
resolve(v.name || v.subject || PhoneNumber('+' + id.replace('@s.whatsapp.net', '')).getNumber('international'))
})
else v = id === '0@s.whatsapp.net' ? {
id,
name: 'WhatsApp'
} : id === dipmx.decodeJid(dipmx.user.id) ?
dipmx.user :
(store.contacts[id] || {})
return (withoutContact ? '' : v.name) || v.subject || v.verifiedName || PhoneNumber('+' + jid.replace('@s.whatsapp.net', '')).getNumber('international')}
//=================================================//
dipmx.sendContact = async (jid, kon, quoted = '', opts = {}) => {
let list = []
for (let i of kon) {
list.push({
displayName: await dipmx.getName(i + '@s.whatsapp.net'),
vcard: `BEGIN:VCARD\nVERSION:3.0\nN:${await dipmx.getName(i + '@s.whatsapp.net')}\nFN:${await dipmx.getName(i + '@s.whatsapp.net')}\nitem1.TEL;waid=${i}:${i}\nitem1.X-ABLabel:Ponsel\nitem2.EMAIL;type=INTERNET:aplusscell@gmail.com\nitem2.X-ABLabel:Email\nitem3.URL:https://chat.whatsapp.com/HbCl8qf3KQK1MEp3ZBBpSf\nitem3.X-ABLabel:Instagram\nitem4.ADR:;;Indonesia;;;;\nitem4.X-ABLabel:Region\nEND:VCARD`})}
//=================================================//
dipmx.sendMessage(jid, { contacts: { displayName: `${list.length} Kontak`, contacts: list }, ...opts }, { quoted })}
//=================================================//
//Kalau Mau Self Lu Buat Jadi false
dipmx.public = true
//=================================================//
//=================================================//
dipmx.ev.on('creds.update', saveCreds)

        return dipmx
        
    } catch (error) {
        console.log('🔴 Connection error:', error);
        console.log('🔄 Reconnecting in 10 seconds...');
        setTimeout(connectToWhatsApp, 10000);
    }
}
 //=================================================//
 dipmx.downloadMediaMessage = async (message) => {
let mime = (message.msg || message).mimetype || ''
let messageType = message.mtype ? message.mtype.replace(/Message/gi, '') : mime.split('/')[0]
const stream = await downloadContentFromMessage(message, messageType)
let buffer = Buffer.from([])
for await(const chunk of stream) {
buffer = Buffer.concat([buffer, chunk])}
return buffer} 
 //=================================================//
 dipmx.sendImage = async (jid, path, caption = '', quoted = '', options) => {
let buffer = Buffer.isBuffer(path) ? path : /^data:.*?\/.*?;base64,/i.test(path) ? Buffer.from(path.split`,`[1], 'base64') : /^https?:\/\//.test(path) ? await (await getBuffer(path)) : fs.existsSync(path) ? fs.readFileSync(path) : Buffer.alloc(0)
return await dipmx.sendMessage(jid, { image: buffer, caption: caption, ...options }, { quoted })}
//=================================================//
dipmx.sendText = (jid, text, quoted = '', options) => dipmx.sendMessage(jid, { text: text, ...options }, { quoted })
//=================================================//
dipmx.sendTextWithMentions = async (jid, text, quoted, options = {}) => dipmx.sendMessage(jid, { text: text, contextInfo: { mentionedJid: [...text.matchAll(/@(\d{0,16})/g)].map(v => v[1] + '@s.whatsapp.net') }, ...options }, { quoted })
 //=================================================//
dipmx.sendImageAsSticker = async (jid, path, quoted, options = {}) => {
let buff = Buffer.isBuffer(path) ? path : /^data:.*?\/.*?;base64,/i.test(path) ? Buffer.from(path.split`,`[1], 'base64') : /^https?:\/\//.test(path) ? await (await getBuffer(path)) : fs.existsSync(path) ? fs.readFileSync(path) : Buffer.alloc(0)
let buffer
if (options && (options.packname || options.author)) {
buffer = await writeExifImg(buff, options)
} else {
buffer = await imageToWebp(buff)}
await dipmx.sendMessage(jid, { sticker: { url: buffer }, ...options }, { quoted })
return buffer}
 //=================================================//
dipmx.sendVideoAsSticker = async (jid, path, quoted, options = {}) => {
let buff = Buffer.isBuffer(path) ? path : /^data:.*?\/.*?;base64,/i.test(path) ? Buffer.from(path.split`,`[1], 'base64') : /^https?:\/\//.test(path) ? await (await getBuffer(path)) : fs.existsSync(path) ? fs.readFileSync(path) : Buffer.alloc(0)
let buffer
if (options && (options.packname || options.author)) {
buffer = await writeExifVid(buff, options)
} else {
buffer = await videoToWebp(buff)}
await dipmx.sendMessage(jid, { sticker: { url: buffer }, ...options }, { quoted })
return buffer}
 //=================================================//
 dipmx.downloadAndSaveMediaMessage = async (message, filename, attachExtension = true) => {
let quoted = message.msg ? message.msg : message
let mime = (message.msg || message).mimetype || ''
let messageType = message.mtype ? message.mtype.replace(/Message/gi, '') : mime.split('/')[0]
const stream = await downloadContentFromMessage(quoted, messageType)
let buffer = Buffer.from([])
for await(const chunk of stream) {
buffer = Buffer.concat([buffer, chunk])}
let type = await FileType.fromBuffer(buffer)
trueFileName = attachExtension ? (filename + '.' + type.ext) : filename
// save to file
await fs.writeFileSync(trueFileName, buffer)
return trueFileName}
//=================================================
 dipmx.cMod = (jid, copy, text = '', sender = dipmx.user.id, options = {}) => {
//let copy = message.toJSON()
let mtype = Object.keys(copy.message)[0]
let isEphemeral = mtype === 'ephemeralMessage'
if (isEphemeral) {
mtype = Object.keys(copy.message.ephemeralMessage.message)[0]}
let msg = isEphemeral ? copy.message.ephemeralMessage.message : copy.message
let content = msg[mtype]
if (typeof content === 'string') msg[mtype] = text || content
else if (content.caption) content.caption = text || content.caption
else if (content.text) content.text = text || content.text
if (typeof content !== 'string') msg[mtype] = {
...content,
...options}
if (copy.key.participant) sender = copy.key.participant = sender || copy.key.participant
else if (copy.key.participant) sender = copy.key.participant = sender || copy.key.participant
if (copy.key.remoteJid.includes('@s.whatsapp.net')) sender = sender || copy.key.remoteJid
else if (copy.key.remoteJid.includes('@broadcast')) sender = sender || copy.key.remoteJid
copy.key.remoteJid = jid
copy.key.fromMe = sender === dipmx.user.id
return proto.WebMessageInfo.fromObject(copy)}
dipmx.sendFile = async(jid, PATH, fileName, quoted = {}, options = {}) => {
let types = await dipmx.getFile(PATH, true)
let { filename, size, ext, mime, data } = types
let type = '', mimetype = mime, pathFile = filename
if (options.asDocument) type = 'document'
if (options.asSticker || /webp/.test(mime)) {
let { writeExif } = require('./lib/sticker.js')
let media = { mimetype: mime, data }
pathFile = await writeExif(media, { packname: global.packname, author: global.packname2, categories: options.categories ? options.categories : [] })
await fs.promises.unlink(filename)
type = 'sticker'
mimetype = 'image/webp'}
else if (/image/.test(mime)) type = 'image'
else if (/video/.test(mime)) type = 'video'
else if (/audio/.test(mime)) type = 'audio'
else type = 'document'
await dipmx.sendMessage(jid, { [type]: { url: pathFile }, mimetype, fileName, ...options }, { quoted, ...options })
return fs.promises.unlink(pathFile)}
dipmx.parseMention = async(text) => {
return [...text.matchAll(/@([0-9]{5,16}|0)/g)].map(v => v[1] + '@s.whatsapp.net')}
//=================================================//
dipmx.copyNForward = async (jid, message, forceForward = false, options = {}) => {
let vtype
if (options.readViewOnce) {
message.message = message.message && message.message.ephemeralMessage && message.message.ephemeralMessage.message ? message.message.ephemeralMessage.message : (message.message || undefined)
vtype = Object.keys(message.message.viewOnceMessage.message)[0]
delete(message.message && message.message.ignore ? message.message.ignore : (message.message || undefined))
delete message.message.viewOnceMessage.message[vtype].viewOnce
message.message = {
...message.message.viewOnceMessage.message}}
let mtype = Object.keys(message.message)[0]
let content = await generateForwardMessageContent(message, forceForward)
let ctype = Object.keys(content)[0]
let context = {}
if (mtype != "conversation") context = message.message[mtype].contextInfo
content[ctype].contextInfo = {
...context,
...content[ctype].contextInfo}
const waMessage = await generateWAMessageFromContent(jid, content, options ? {
...content[ctype],
...options,
...(options.contextInfo ? {
contextInfo: {
...content[ctype].contextInfo,
...options.contextInfo}} : {})} : {})
await dipmx.relayMessage(jid, waMessage.message, { messageId:  waMessage.key.id })
return waMessage}
//=================================================//
dipmx.getFile = async (PATH, save) => {
let res
let data = Buffer.isBuffer(PATH) ? PATH : /^data:.*?\/.*?;base64,/i.test(PATH) ? Buffer.from(PATH.split`,`[1], 'base64') : /^https?:\/\//.test(PATH) ? await (res = await getBuffer(PATH)) : fs.existsSync(PATH) ? (filename = PATH, fs.readFileSync(PATH)) : typeof PATH === 'string' ? PATH : Buffer.alloc(0)
//if (!Buffer.isBuffer(data)) throw new TypeError('Result is not a buffer')
let type = await FileType.fromBuffer(data) || {
mime: 'application/octet-stream',
ext: '.bin'
}
filename = path.join(__filename, '../src/' + new Date * 1 + '.' + type.ext)
if (data && save) fs.promises.writeFile(filename, data)
return {
res,
filename,
	size: await getSizeMedia(data),
...type,
data
}
}
dipmx.serializeM = (m) => smsg(dipmx, m, store)
dipmx.ev.on("connection.update", async (update) => {
const { connection, lastDisconnect } = update;
if (connection === "close") {
  let reason = new Boom(lastDisconnect?.error)?.output.statusCode;
  if (reason === DisconnectReason.badSession) {
console.log(`Bad Session File, Please Delete Session and Scan Again`);
process.exit();
  } else if (reason === DisconnectReason.connectionClosed) {
console.log("Connection closed, reconnecting....");
connectToWhatsApp();
  } else if (reason === DisconnectReason.connectionLost) {
console.log("Connection Lost from Server, reconnecting...");
connectToWhatsApp();
  } else if (reason === DisconnectReason.connectionReplaced) {
console.log("Connection Replaced, Another New Session Opened, Please Restart Bot");
process.exit();
  } else if (reason === DisconnectReason.loggedOut) {
console.log(`Device Logged Out, Please Delete Folder Session yusril and Scan Again.`);
process.exit();
  } else if (reason === DisconnectReason.restartRequired) {
console.log("Restart Required, Restarting...");
connectToWhatsApp();
  } else if (reason === DisconnectReason.timedOut) {
console.log("Connection TimedOut, Reconnecting...");
connectToWhatsApp();
  } else {
console.log(`Unknown DisconnectReason: ${reason}|${connection}`);
connectToWhatsApp();
  }
} else if (connection === "open") {

}
// console.log('Connected...', update)
});
return dipmx
}
connectToWhatsApp()
let file = require.resolve(__filename)
fs.watchFile(file, () => {
fs.unwatchFile(file)
console.log(chalk.redBright(`Update ${__filename}`))
delete require.cache[file]
require(file)
})
