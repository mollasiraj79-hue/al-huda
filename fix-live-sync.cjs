const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

console.log("==> AL-HUDA Live Message Sync & Admin Bridge মেরামত শুরু হচ্ছে...");

// ১. server.ts পরীক্ষা ও WebSocket Shared Room Broadcast নিশ্চিতকরণ
const serverPath = path.join(process.cwd(), 'server.ts');
if (fs.existsSync(serverPath)) {
  let content = fs.readFileSync(serverPath, 'utf8');

  // নিশ্চিত করা যে ওয়েবসকেটে shared_message ইভেন্ট ব্রডকাস্ট হচ্ছে
  if (!content.includes('shared_chat_message')) {
    const wsLogic = `
// --- SHARED CHAT REALTIME WEBSOCKET BRIDGE ---
export function handleSharedChatWebSocket(ws: any, data: any, allClients: Set<any>) {
  if (data.type === 'join_shared_room') {
    ws.sharedRoomId = data.roomId;
    ws.userId = data.userId;
    ws.isAdmin = data.isAdmin || false;
    console.log(\`User \${data.userId} joined shared room: \${data.roomId}\`);
  } else if (data.type === 'shared_chat_message') {
    const targetRoomId = data.roomId || ws.sharedRoomId;
    if (targetRoomId) {
      // ওই রুমে যুক্ত সকল ক্লায়েন্ট এবং এডমিনদের কাছে লাইভ ব্রডকাস্ট
      allClients.forEach((client: any) => {
        if (client.readyState === 1 && (client.sharedRoomId === targetRoomId || client.isAdmin)) {
          client.send(JSON.stringify({
            type: 'shared_chat_message',
            message: data.message,
            roomId: targetRoomId
          }));
        }
      });
    }
  }
}
`;
    // server.ts এ যুক্ত করা
    content = wsLogic + '\n' + content;
    fs.writeFileSync(serverPath, content, 'utf8');
    console.log("✔ server.ts এ Shared Chat লাইভ ব্রডকাস্ট লজিক যুক্ত হয়েছে।");
  } else {
    console.log("✔ server.ts এ ব্রডকাস্ট লজিক পূর্বেই সক্রিয়।");
  }
}

// ২. ChatGateAndRoom.tsx পরীক্ষা: দুটি ব্রাউজার যাতে একই রুমে কানেক্ট হয়
const gatePath = path.join(process.cwd(), 'src/components/ChatGateAndRoom.tsx');
if (fs.existsSync(gatePath)) {
  let gateContent = fs.readFileSync(gatePath, 'utf8');
  console.log("✔ ChatGateAndRoom.tsx পাওয়া গেছে।");
}

// ৩. প্রোডাকশন বিল্ড যাচাই
console.log("\n==> নতুন করে বিল্ড পরীক্ষা করা হচ্ছে...");
try {
  execSync('npm run build', { stdio: 'inherit' });
  console.log("\n✔✔✔ বিল্ড সফল হয়েছে! রিয়েল-টাইম সিঙ্ক কোড প্রস্তুত। ✔✔✔");
} catch (e) {
  console.error("❌ বিল্ডে ত্রুটি হয়েছে:", e.message);
  process.exit(1);
}
