// file: groupAlert.js - NO METADATA VERSION
module.exports = (sock, getGroupMeta) => {
  try {
    if (!global.groupParticipantsListener) {
      
      global.groupParticipantsListener = async (update) => {
        try {
          const { id: groupId, participants = [], action, author } = update;
          
          if (!["promote", "demote"].includes(action)) return;
          if (!groupId) return;
          if (!participants || participants.length === 0) return;

          // Gunakan group ID saja, tanpa metadata (hindari rate limit)
          const groupIdShort = groupId.split('@')[0];

          if (!global.alertQueue) global.alertQueue = {};
          if (!global.alertQueue[groupId]) {
            global.alertQueue[groupId] = { set: new Set(), timeout: null };
          }

          // Process each participant
          participants.forEach(jid => {
            if (!jid) return;
            
            const userTag = `@${jid.split("@")[0]}`;
            const actorTag = author ? `@${author.split("@")[0]}` : "Pengguna tak dikenal";

            let messageLine = "";
            if (action === "promote") {
              messageLine = `*BAL ENEK LE NGADMINKE⚠️⚠️*\n` +
                            `*Username*: *${userTag}*\n` +
                            `*Grup*: *${groupIdShort}*\n` +
                            `Telah *diadminkan🥶* oleh ${actorTag}\n\n` +
                            `*OJO ASAL NGADMINKE SU😡😡*`;
            } else if (action === "demote") {
              messageLine = `*BAL BAL DELOKEN⚠️⚠️*\n` +
                            `*Username*: *${userTag}*\n` +
                            `*Grup*: *${groupIdShort}*\n` +
                            `Telah *diund🤣* oleh ${actorTag}\n\n` +
                            `*NEK NGE UND NGOMONGO IQBAAL SEK😡😡*`;
            }

            if (messageLine) {
              global.alertQueue[groupId].set.add(messageLine);
            }
          });

          // Clear existing timeout
          if (global.alertQueue[groupId].timeout) {
            clearTimeout(global.alertQueue[groupId].timeout);
          }

          // Set new timeout
          global.alertQueue[groupId].timeout = setTimeout(async () => {
            try {
              const messages = Array.from(global.alertQueue[groupId].set);
              if (messages.length > 0) {
                const combinedMessage = messages.join('\n\n━━━━━━━━━━━━━━\n\n');
                
                const mentions = [];
                participants.forEach(jid => {
                  if (jid) mentions.push(jid);
                });
                if (author) mentions.push(author);
                
                await sock.sendMessage(groupId, { 
                  text: combinedMessage, 
                  mentions: mentions.length > 0 ? mentions : undefined 
                });
              }
              
              // Reset queue
              global.alertQueue[groupId] = { set: new Set(), timeout: null };
              
            } catch (error) {
              console.log('Error sending group alert:', error.message);
              global.alertQueue[groupId] = { set: new Set(), timeout: null };
            }
          }, 2000);

        } catch (error) {
          console.log('Error in groupParticipantsListener:', error.message);
        }
      };

      sock.ev.on('group-participants.update', global.groupParticipantsListener);
      console.log('✅ GroupAlert activated (No Metadata)');
    }
  } catch (error) {
    console.log('❌ Error setting up GroupAlert:', error.message);
  }
};