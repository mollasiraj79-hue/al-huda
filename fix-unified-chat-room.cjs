const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

console.log("==========================================================");
console.log("==> ১. চ্যাট রুম মার্জ এবং এক ইউজারের এক রুম ফিক্স...");
console.log("==========================================================");

// ১. server.ts ফাইলে রুম মার্জ ও রি-ইউজ লজিক বসানো
const serverPath = path.join(process.cwd(), 'server.ts');
if (fs.existsSync(serverPath)) {
  let serverCode = fs.readFileSync(serverPath, 'utf8');

  // ডুপ্লিকেট রুম মার্জ ও রিইউজ করার হেল্পার ফাংশন ইনজেক্ট করা
  const deduplicateHelper = `
// --- [AL-HUDA UNIFIED ROOM ENGINE] ---
function getOrCreateUnifiedRoom(roomsArray, clientToken, displayName) {
  const cleanName = (displayName || '').trim().toLowerCase();
  
  // ১. নাম দিয়ে পূর্বের বিদ্যমান রুম খোঁজা (যেমন: julaikha)
  if (cleanName && cleanName !== 'অতিথি ব্যবহারকারী' && cleanName !== 'guest') {
    const existingNamedRoom = roomsArray.find(r => 
      (r.displayName && r.displayName.trim().toLowerCase() === cleanName) ||
      (r.userName && r.userName.trim().toLowerCase() === cleanName) ||
      (r.name && r.name.trim().toLowerCase() === cleanName)
    );
    if (existingNamedRoom) {
      if (clientToken) existingNamedRoom.clientToken = clientToken;
      return existingNamedRoom;
    }
  }

  // ২. ক্লায়েন্ট টোকেন দিয়ে পূর্বের রুম খোঁজা
  if (clientToken) {
    const existingTokenRoom = roomsArray.find(r => r.clientToken === clientToken);
    if (existingTokenRoom) {
      if (cleanName) existingTokenRoom.displayName = displayName;
      return existingTokenRoom;
    }
  }

  return null;
}
`;

  if (!serverCode.includes('[AL-HUDA UNIFIED ROOM ENGINE]')) {
    serverCode = deduplicateHelper + '\n' + serverCode;
  }

  // রুম তৈরির হ্যান্ডলারে নতুন রুমের বদলে পুরাতন রুম ফিরিয়ে দেওয়া
  serverCode = serverCode.replace(
    /const\s+newRoom\s*=\s*\{/g,
    `const existingMatch = getOrCreateUnifiedRoom(rooms || chatRooms || [], req.body?.clientToken, req.body?.displayName || req.body?.userName);\n      if (existingMatch) return res.json({ success: true, room: existingMatch, session: existingMatch });\n      const newRoom = {`
  );

  fs.writeFileSync(serverPath, serverCode, 'utf8');
  console.log("✔ server.ts এ সিঙ্গেল পার্মানেন্ট রুম লজিক যুক্ত হয়েছে।");
}

// ২. ক্লায়েন্ট সাইডে (ChatGateAndRoom.tsx) স্থায়ী টোকেন ও সেশন সংরক্ষণ
const gatePath = path.join(process.cwd(), 'src/components/ChatGateAndRoom.tsx');
if (fs.existsSync(gatePath)) {
  let clientCode = fs.readFileSync(gatePath, 'utf8');

  // লোকাল স্টোরেজ টোকেন ইনিশিয়ালাইজেশন নিশ্চিত করা
  if (!clientCode.includes('alhuda_chat_client_token')) {
    clientCode = clientCode.replace(
      /export\s+function\s+ChatGateAndRoom[^{]*\{/,
      `export function ChatGateAndRoom(props: any = {}) {\n  // পার্মানেন্ট ক্লায়েন্ট টোকেন সংরক্ষণ\n  if (typeof window !== 'undefined') {\n    if (!localStorage.getItem('alhuda_chat_client_token')) {\n      localStorage.setItem('alhuda_chat_client_token', 'user_' + Date.now() + '_' + Math.random().toString(36).substring(2, 9));\n    }\n  }`
    );
  }

  fs.writeFileSync(gatePath, clientCode, 'utf8');
  console.log("✔ ChatGateAndRoom.tsx এ ক্লায়েন্ট সাইড পার্মানেন্ট মেমোরি সংযুক্ত হয়েছে।");
}

// ৩. অ্যাডমিন ড্যাশবোর্ডে ডুপ্লিকেট নাম মার্জ করে প্রদর্শন করা
const adminPath = path.join(process.cwd(), 'src/components/AdminDashboard.tsx');
if (fs.existsSync(adminPath)) {
  let adminCode = fs.readFileSync(adminPath, 'utf8');

  // ইনবক্স লিস্ট রেন্ডার করার সময় একই নামের একাধিক রুমকে মার্জ করা
  if (!adminCode.includes('// [MERGE_ROOMS_BY_NAME]')) {
    adminCode = adminCode.replace(
      /(const\s+(?:filteredRooms|activeRooms|displayRooms)\s*=\s*)([^;]+);/,
      `// [MERGE_ROOMS_BY_NAME]\n  const rawRoomsList = $2;\n  const $1 (() => {\n    const map = new Map();\n    rawRoomsList.forEach((rm: any) => {\n      const key = (rm.displayName || rm.userName || rm.id || '').trim().toLowerCase();\n      if (!map.has(key)) {\n        map.set(key, { ...rm });\n      } else {\n        const existing = map.get(key);\n        existing.messagesCount = (existing.messagesCount || 0) + (rm.messagesCount || rm.messages?.length || 1);\n        if (rm.lastMessage) existing.lastMessage = rm.lastMessage;\n        if (rm.updatedAt && (!existing.updatedAt || new Date(rm.updatedAt) > new Date(existing.updatedAt))) {\n          existing.updatedAt = rm.updatedAt;\n        }\n      }\n    });\n    return Array.from(map.values());\n  })();`
    );
    fs.writeFileSync(adminPath, adminCode, 'utf8');
    console.log("✔ AdminDashboard.tsx এ একই ব্যক্তির একাধিক ইনবক্স মার্জ করা সম্পন্ন হয়েছে।");
  }
}

// ৪. বিল্ড যাচাই
console.log("\n==> ২. প্রোডাকশন বিল্ড যাচাই করা হচ্ছে (npm run build)...");
try {
  execSync('npm run build', { stdio: 'inherit' });
  console.log("\n✔✔✔ বিল্ড ১০০% সফল হয়েছে (BUILD SUCCESSFUL)! ✔✔✔");
} catch (err) {
  console.error("❌ বিল্ড এরর:", err.message);
  process.exit(1);
}
